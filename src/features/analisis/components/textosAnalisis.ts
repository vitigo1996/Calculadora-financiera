// =============================================================
// Textos de análisis que se muestran al pie de cada gráfico del carrusel.
// Son reglas fijas que cruzan varios datos del mes (ingresos, gastos, pagos
// fijos pendientes, dinero de las cuentas, mes anterior, portafolio y deudas)
// para decir qué pasó, si va bien o no, y qué hacer al respecto.
//
// Cada frase lleva un tono (se muestra con un emoji) y sus cifras van marcadas
// para colorearlas: ⟦+…⟧ buena (verde), ⟦-…⟧ mala (rojo), ⟦!…⟧ de cuidado
// (ámbar) y ⟦=…⟧ dato (resaltado). Las dibuja NotaAnalisis.
// =============================================================
import type { analyzeFinances, Seccion } from '../../../services/financialAdvisorService';

type Analisis = ReturnType<typeof analyzeFinances>;
type Money = (v: number) => string;

/** bien ✅ · alerta ⚠️ · mal 🔴 · info 📊 · consejo 💡 */
export type Tono = 'bien' | 'alerta' | 'mal' | 'info' | 'consejo';
export interface Frase { tono: Tono; texto: string }

const f = (tono: Tono, texto: string): Frase => ({ tono, texto });

// Marcas de color para las cifras
const B = (s: string) => `⟦+${s}⟧`;
const M = (s: string) => `⟦-${s}⟧`;
const A = (s: string) => `⟦!${s}⟧`;
const N = (s: string) => `⟦=${s}⟧`;

const pct = (v: number) => `${Math.round(v)}%`;
const meses = (n: number) => `${n} ${n === 1 ? 'mes' : 'meses'}`;
const unDecimal = (v: number) => v.toLocaleString('es-CO', { maximumFractionDigits: 1 });
const cuando = (a: Analisis) => (a.partial ? 'este mes' : `en ${a.periodLabel.toLowerCase()}`);
const Cuando = (a: Analisis) => (a.partial ? 'Este mes' : `En ${a.periodLabel.toLowerCase()}`);
const mesAnt = (a: Analisis) => a.anterior.label.toLowerCase();
const diasRestantes = (a: Analisis) => (a.partial ? Math.max(0, a.diasMes - a.diasTranscurridos) : 0);
const lista = (xs: string[]) => (xs.length <= 1 ? xs.join('') : `${xs.slice(0, -1).join(', ')} y ${xs[xs.length - 1]}`);

/** Cambio porcentual frente a un valor anterior, o null si es pequeño o no hay base. */
const variacion = (ahora: number, antes: number, minimo = 10): number | null => {
  if (!(antes > 0)) return null;
  const c = ((ahora - antes) / antes) * 100;
  return Math.abs(c) < minimo ? null : c;
};
/** 'subió 25%' coloreado: en gastos subir es malo; en ahorro o abonos, bueno. */
const cambioTexto = (c: number, subirEsBueno: boolean) => {
  const t = `${c > 0 ? 'subió' : 'bajó'} ${pct(Math.abs(c))}`;
  return (c > 0) === subirEsBueno ? B(t) : M(t);
};

const NOMBRE: Record<Seccion, string> = { fijos: 'necesidades y gastos fijos', variables: 'gastos variables', ahorro: 'ahorro' };

/** Pagos fijos que faltan este mes (solo el mes en curso) */
const pendientesTotal = (a: Analisis) => (a.partial ? a.presupuesto.pendientes.reduce((s, p) => s + p.monto, 0) : 0);

/** Lo que traías y lo que entró y salió de tus cuentas en el mes. */
function fraseDinero(a: Analisis, money: Money): Frase[] {
  const din = a.dinero;
  const out: Frase[] = [];
  const traias = Math.max(0, din.traias);
  out.push(f('info', `${a.partial ? 'Al empezar el mes' : `Al empezar ${a.periodLabel.toLowerCase()}`} traías ${N(money(traias))} en tus cuentas de meses anteriores. ${Cuando(a)} entraron ${B(money(din.entro))}${din.entroPortafolio > 0 ? ` (${money(din.entroPortafolio)} sacados del portafolio)` : ''} y salieron ${M(money(din.salio))} en gastos, pagos de tarjeta, abonos y ahorro.`));
  if (din.quedaMes >= 0) {
    out.push(f(din.quedaMes > 0 ? 'bien' : 'info', `De lo que entró ${cuando(a)} ${din.quedaMes > 0 ? `quedan ${B(money(din.quedaMes))}` : 'no queda nada'}${a.partial ? `; en total tienes ${N(money(a.cuentas))} en tus cuentas` : ''}.`));
  } else {
    out.push(f('mal', `Salió más de lo que entró: usaste ${M(money(-din.quedaMes))} de lo que traías de meses anteriores.`));
  }
  return out;
}

// ---------- Presupuesto (método 50/30/20) ----------
export function textoPresupuesto(a: Analisis, money: Money): Frase[] {
  const { secciones, total, pendientes } = a.presupuesto;
  const base = a.ingresoBase;
  const out: Frase[] = [];

  if (base <= 0) {
    out.push(f('alerta', `Aún no hay ingresos registrados ${cuando(a)}, así que no se puede medir el presupuesto.`));
    out.push(f('consejo', total > 0 ? `Ya van ${M(money(total))} en gastos: registra lo que te entra en Movimientos para compararlo.` : 'Registra lo que te entra en Movimientos para empezar.'));
  } else {
    const exceso = total - base;
    const faltaAhorro = Math.max(0, (base * secciones.ahorro.meta) / 100 - secciones.ahorro.monto);
    const pasados = (['fijos', 'variables'] as const).filter(k => secciones[k].pct > secciones[k].meta);

    // Estado general
    if (exceso > 0) out.push(f('mal', `Te pasaste: tus gastos y ahorro del mes (incluidas compras con tarjeta) superan tus ingresos en ${M(money(exceso))}.`));
    else if (pasados.length > 0) out.push(f('mal', `Te pasaste en ${lista(pasados.map(k => NOMBRE[k]))}.`));
    else if (faltaAhorro > 0) out.push(f('alerta', 'Tus gastos están bajo control, pero aún te falta ahorro para cumplir la meta.'));
    else out.push(f('bien', 'Todo bajo control: cumples las tres metas del método 50/30/20.'));

    // Qué ajustar primero: el grupo que más se aleja de su meta
    const desvio: Record<Seccion, number> = {
      fijos: secciones.fijos.pct - secciones.fijos.meta,
      variables: secciones.variables.pct - secciones.variables.meta,
      ahorro: secciones.ahorro.meta - secciones.ahorro.pct,
    };
    const peor = (Object.keys(desvio) as Seccion[]).sort((x, y) => desvio[y] - desvio[x])[0];
    if (desvio[peor] > 0) {
      const consejo = {
        fijos: 'revisa si puedes bajar o renegociar algún gasto fijo o cuota, porque es lo que más pesa.',
        variables: `recorta los gastos que no sean necesarios${a.partial ? ' lo que queda del mes' : ' el próximo mes'}.`,
        ahorro: `te faltan ${A(money(faltaAhorro))} para llegar al ${secciones.ahorro.meta}% de ahorro.`,
      }[peor];
      out.push(f('consejo', `Lo primero a ajustar: ${NOMBRE[peor]}, que va en ${M(pct(secciones[peor].pct))} (meta ${peor === 'ahorro' ? 'mínimo' : 'hasta'} ${secciones[peor].meta}%): ${consejo}`));
    }
    if (peor !== 'ahorro' && faltaAhorro > 0) out.push(f('alerta', `Para llegar al ${secciones.ahorro.meta}% de ahorro te faltan ${A(money(faltaAhorro))}.`));
  }

  // Dinero del mes: lo que traías, lo que entró y salió, y lo que queda
  out.push(...fraseDinero(a, money));
  const queda = a.dinero.quedaMes;
  const pend = pendientesTotal(a);
  const faltaAhorro = base > 0 ? Math.max(0, (base * secciones.ahorro.meta) / 100 - secciones.ahorro.monto) : 0;
  if (queda > 0 && pend > 0) {
    out.push(queda >= pend
      ? f('consejo', `De ese dinero reserva ${A(money(pend))} para los pagos fijos que faltan; te quedarían ${B(money(queda - pend))}${faltaAhorro > 0 ? ' para llevar a tu ahorro' : ''}.`)
      : f('alerta', `Lo que queda del mes no alcanza para los pagos fijos que faltan (${A(money(pend))}): tendrás que usar ${M(money(pend - queda))} de lo que traías.`));
  } else if (queda > 0 && faltaAhorro > 0) {
    out.push(f('consejo', `Llevar ${B(money(Math.min(queda, faltaAhorro)))} de ese dinero al portafolio te acerca a la meta de ahorro.`));
  }

  // Pagos fijos pendientes
  if (pendientes.length > 0) {
    if (a.partial) {
      const proximos = pendientes.filter(p => !p.vencido);
      const vencidos = pendientes.filter(p => p.vencido);
      if (proximos.length > 0) {
        const suma = proximos.reduce((s, p) => s + p.monto, 0);
        out.push(f('info', `Faltan por pagar ${A(money(suma))} en gastos fijos: ${lista(proximos.slice(0, 3).map(p => `${p.name}${p.dia ? ` (día ${p.dia})` : ''}`))}${proximos.length > 3 ? ' y otros' : ''}.`));
      }
      if (vencidos.length > 0) out.push(f('alerta', `${lista(vencidos.slice(0, 3).map(p => p.name))} ya ${vencidos.length === 1 ? 'pasó su' : 'pasaron su'} día de pago y no ${vencidos.length === 1 ? 'aparece registrado' : 'aparecen registrados'}: si ya pagaste, regístralo en Movimientos con el mismo nombre${vencidos.some(p => p.tipo === 'obligacion') ? ' (una obligación también se asocia con el abono a una deuda del mismo nombre)' : ''}.`));
    } else {
      out.push(f('alerta', `No aparece registrado el pago de ${lista(pendientes.slice(0, 3).map(p => p.name))}${pendientes.length > 3 ? ' y otros' : ''} en ${a.periodLabel.toLowerCase()}: si lo pagaste, regístralo en Movimientos con el mismo nombre${pendientes.some(p => p.tipo === 'obligacion') ? ' (una obligación también se asocia con el abono a una deuda del mismo nombre)' : ''} para que el análisis sea exacto.`));
    }
  } else if (a.partial && a.presupuesto.fijosConfigurados > 0) {
    out.push(f('bien', 'Todos tus pagos fijos del mes aparecen registrados.'));
  }

  // Ingresos por registrar frente al ingreso de Perfil
  if (a.ingresoPerfil > 0 && base < a.ingresoPerfil * 0.9) {
    out.push(f('alerta', a.partial
      ? `Has registrado ${A(money(base))} de ingresos y tu ingreso mensual en Perfil es ${N(money(a.ingresoPerfil))}: si ya recibiste el resto, regístralo; mientras tanto el análisis puede estar incompleto.`
      : `Registraste ${A(money(base))} de ingresos, menos que tu ingreso mensual de Perfil (${N(money(a.ingresoPerfil))}): puede que falte registrar alguno.`));
  }

  // Comparación con el mes anterior (con el mes casi completo)
  if (!a.partial || a.diasTranscurridos >= a.diasMes * 0.8) {
    for (const k of ['fijos', 'variables'] as const) {
      const c = variacion(secciones[k].monto, a.anterior.montos[k], 15);
      if (c != null) out.push(f(c > 0 ? 'alerta' : 'bien', `Frente a ${mesAnt(a)}, tus ${NOMBRE[k]} ${cambioTexto(c, false)}.`));
    }
  }
  return out;
}

// ---------- Ritmo de gasto ----------
export function textoRitmo(a: Analisis, money: Money): Frase[] {
  const r = a.ritmo;
  if (r.ingresos <= 0 && r.gastos <= 0) return [f('info', `Aún no hay ingresos ni gastos registrados ${cuando(a)}.`)];
  const quedan = diasRestantes(a);
  const out: Frase[] = [];

  if (r.ingresos <= 0) {
    out.push(f('alerta', `Gastas en promedio ${N(money(r.promedioDiario))} al día, pero aún no hay ingresos registrados ${cuando(a)}. Regístralos en Movimientos para saber si vas gastando mucho o poco.`));
  } else if (a.partial && r.proyeccion != null) {
    const ratio = (r.proyeccion / r.ingresos) * 100;
    const tono: Tono = ratio > 100 ? 'mal' : ratio > 80 ? 'alerta' : 'bien';
    const color = ratio > 100 ? M : ratio > 80 ? A : B;
    out.push(f('info', `Gastas en promedio ${N(money(r.promedioDiario))} al día. A este ritmo, al cierre del mes habrás gastado ${color(money(r.proyeccion))}, el ${color(pct(ratio))} de lo que te ha entrado.`));
    if (ratio > 100) {
      const libre = r.ingresos - r.gastos;
      out.push(f(tono, libre > 0 && quedan > 0
        ? `Estás gastando mucho: saldría más de lo que entra. Para no pasarte, gasta máximo ${A(money(libre / quedan))} al día en los ${quedan} días que quedan.`
        : 'Estás gastando mucho: ya salió más de lo que entró. Frena los gastos variables hasta tu próximo ingreso.'));
    } else if (ratio > 80) {
      const paraAhorrar = r.ingresos * 0.8 - r.gastos;
      out.push(f(tono, paraAhorrar > 0 && quedan > 0
        ? `Vas a un ritmo normal, pero justo: quedaría poco para ahorrar. Si bajas a ${A(money(paraAhorrar / quedan))} al día, te quedaría el 20% para ahorro.`
        : 'Vas a un ritmo normal, pero justo: quedaría poco para ahorrar. Evita gastos que no sean necesarios.'));
    } else {
      out.push(f(tono, `Vas gastando poco: te quedarían cerca de ${B(money(r.ingresos - r.proyeccion))}. Llévalos al portafolio para tu ahorro.`));
    }
  } else {
    const balance = r.ingresos - r.gastos;
    out.push(f('info', `Gastaste en promedio ${N(money(r.promedioDiario))} al día: el ${(r.pct > 100 ? M : r.pct > 80 ? A : B)(pct(r.pct))} de lo que te entró. El mes cerró con un balance de ${(balance >= 0 ? B : M)(money(balance))}.`));
    const diario = (factor: number) => money((r.ingresos * factor) / a.diasMes);
    if (r.pct > 100) out.push(f('mal', `Gastaste mucho: salió más de lo que entró. El próximo mes intenta no pasar de ${A(diario(1))} al día.`));
    else if (r.pct > 80) out.push(f('alerta', `Fue un ritmo normal, pero justo: quedó poco para ahorrar. El próximo mes intenta no pasar de ${A(diario(0.8))} al día para ahorrar el 20%.`));
    else out.push(f('bien', `Gastaste poco: te sobraron ${B(money(balance))}. Si aún no lo has hecho, llévalos al portafolio.`));
  }

  // Gasto concentrado en un día o a saltos
  if (r.diaMayor && r.gastos > 0 && r.diasConGasto >= 3 && r.diaMayor.monto >= r.gastos * 0.4) {
    const sinEse = (r.gastos - r.diaMayor.monto) / a.diasTranscurridos;
    out.push(f('consejo', `El día ${r.diaMayor.dia} concentró ${A(money(r.diaMayor.monto))} (${pct((r.diaMayor.monto / r.gastos) * 100)} del gasto): sin ese día tu promedio sería ${N(money(sinEse))}. Si fue un gasto grande, planéalo y ahorra para él antes.`));
  } else if (r.diasConGasto > 0 && a.diasTranscurridos >= 10 && r.diasConGasto / a.diasTranscurridos < 0.3) {
    out.push(f('consejo', 'Gastas a saltos: pocos días concentran casi todo el gasto. Anticipa esas compras para que no te tomen por sorpresa.'));
  }

  // Comparación con el mes anterior
  if (a.partial) {
    const c = variacion(r.gastos, a.anterior.gastosAlDia);
    if (c != null) out.push(f(c > 0 ? 'alerta' : 'bien', `A esta altura de ${mesAnt(a)} llevabas ${N(money(a.anterior.gastosAlDia))}: tu gasto ${cambioTexto(c, false)}.`));
    else if (a.anterior.gastosAlDia > 0) out.push(f('info', `Vas gastando parecido a ${mesAnt(a)} a esta misma altura.`));
  } else {
    const c = variacion(r.gastos, a.anterior.gastos);
    if (c != null) out.push(f(c > 0 ? 'alerta' : 'bien', `Frente a ${mesAnt(a)}, tu gasto ${cambioTexto(c, false)}.`));
  }

  // Lo que queda del mes frente al dinero de este mes (y lo que traías como respaldo)
  if (a.partial && quedan > 0) {
    const pend = pendientesTotal(a);
    const necesitas = r.promedioVariable * quedan + pend;
    const queda = Math.max(0, a.dinero.quedaMes);
    const cuentas = Math.max(0, a.cuentas);
    if (necesitas > 0) {
      const que = `Para lo que queda del mes necesitarías cerca de ${N(money(necesitas))}${pend > 0 ? ' (gastos variables y pagos fijos pendientes)' : ''}`;
      if (queda >= necesitas) out.push(f('bien', `${que}: alcanza con lo que queda de este mes (${B(money(queda))}).`));
      else if (cuentas >= necesitas) out.push(f('alerta', `${que}: ${queda > 0 ? `lo que queda de este mes (${A(money(queda))}) no alcanza` : 'de este mes ya no queda dinero'} y tendrías que usar ${A(money(necesitas - queda))} de lo que traías de meses anteriores.`));
      else out.push(f('mal', `${que}: ni con todo lo de tus cuentas (${M(money(cuentas))}) alcanza; te faltarían ${M(money(necesitas - cuentas))} si no entra más dinero.`));
    }
  }
  return out;
}

// ---------- Ahorro e inversión ----------
export function textoAhorro(a: Analisis, money: Money): Frase[] {
  const h = a.ahorro;
  const out: Frase[] = [];
  const movio = h.entradas > 0 || h.perdidas > 0 || h.rendimientos > 0;

  if (!movio) {
    out.push(f('alerta', `${Cuando(a)} no se movió dinero en tu portafolio.`));
  } else {
    if (h.entradas > 0) out.push(f('bien', `Aportaste ${B(money(h.entradas))} desde tus cuentas.`));
    if (h.rendimientos > 0) out.push(f('bien', `Tus activos generaron ${B(money(h.rendimientos))} en rendimientos.`));
    if (h.perdidas > 0) {
      const t = h.perdidasPorTipo;
      const partes = [
        t.ahorro > 0 ? `${money(t.ahorro)} de ahorro` : '',
        t.emergencia > 0 ? `${money(t.emergencia)} del fondo de emergencia` : '',
        t.inversion > 0 ? `${money(t.inversion)} de inversiones` : '',
      ].filter(Boolean);
      out.push(f('mal', `Pérdidas: sacaste ${M(money(h.perdidas))} de tus activos${partes.length > 1 ? ` (${lista(partes)})` : ''}.`));
      if (t.inversion > 0) out.push(f('mal', 'Sacar de las inversiones rompe tu plan a largo plazo: deberían ser intocables. Repón ese dinero apenas puedas.'));
      if (t.emergencia > 0) out.push(f('alerta', 'Usaste el fondo de emergencia: está bien como último recurso, pero repónlo para volver a la meta.'));
    }
    out.push(h.neto >= 0
      ? f('bien', `En total, tu ahorro creció ${B(money(h.neto))}${a.ingresoBase > 0 ? `, el ${(h.status === 'good' ? B : A)(pct(h.pct))} de tus ingresos` : ''}.`)
      : f('mal', `En total, tu ahorro bajó ${M(money(-h.neto))}: salió más de lo que entró.`));
    if (h.neto > 0 && h.entradas <= 0 && h.rendimientos > 0) out.push(f('alerta', 'Tu ahorro creció solo por rendimientos: no aportaste dinero nuevo.'));
  }

  // Meta del 20%
  if (a.ingresoBase > 0) {
    const falta = (a.ingresoBase * h.meta) / 100 - Math.max(0, h.neto);
    out.push(falta > 0 ? f('alerta', `Te faltan ${A(money(falta))} para la meta del ${h.meta}%.`) : f('bien', `Cumpliste la meta del ${h.meta}%.`));
  }

  // Comparación y constancia
  const c = variacion(Math.max(0, h.neto), Math.max(0, a.anterior.ahorroNeto), 15);
  if (h.racha >= 2) out.push(f('bien', `Llevas ${B(String(h.racha))} meses seguidos ahorrando: mantén la constancia.`));
  else if (h.neto <= 0 && a.anterior.ahorroNeto <= 0) out.push(f('alerta', `Tampoco ahorraste en ${mesAnt(a)}: empieza con un monto pequeño pero fijo cada mes.`));
  else if (c != null) out.push(f(c > 0 ? 'bien' : 'alerta', `Frente a ${mesAnt(a)}, tu ahorro ${cambioTexto(c, true)}.`));

  // Págate primero: el aporte llega tarde o no llega
  const tarde = h.primerIngresoDia != null && (h.primerAporteDia == null || h.primerAporteDia - h.primerIngresoDia >= 7);
  if (h.status !== 'good' && tarde && a.ingresoBase > 0) {
    out.push(f('consejo', 'Págate primero: apenas recibas tu ingreso, transfiere tu ahorro al portafolio antes de empezar a gastar.'));
  }
  return out;
}

// ---------- Deudas ----------
export function textoDeudas(a: Analisis, money: Money): Frase[] {
  const d = a.deudas;
  const items = d.items.filter(i => i.saldo > 0);
  const out: Frase[] = [];
  const ingreso = a.ingresoBase > 0 ? a.ingresoBase : a.ingresoPerfil;

  if (items.length > 0) {
    const total = items.reduce((s, i) => s + i.saldo, 0);
    const conAbono = items.filter(i => i.cuotasRestantes);
    const sinAbono = items.filter(i => !i.cuotasRestantes);

    out.push(f(d.abonado > 0 ? 'info' : 'alerta', `Debes ${M(money(total))} en ${items.length === 1 ? 'una deuda' : `${items.length} deudas`}. ${Cuando(a)} abonaste ${(d.abonado > 0 ? B : A)(money(d.abonado))}${items.length > 1 ? ` a ${conAbono.length} de ellas` : ''}.`));

    // Peso de las deudas frente a los ingresos
    if (ingreso > 0) {
      const peso = (d.abonado / ingreso) * 100;
      if (peso > 40) out.push(f('mal', `Los abonos se llevaron el ${M(pct(peso))} de tus ingresos: es un peso alto. Evita nuevas deudas hasta bajarlo.`));
      else if (peso > 30) out.push(f('alerta', `Los abonos se llevaron el ${A(pct(peso))} de tus ingresos: es un peso considerable, no tomes deudas nuevas.`));
      const mesesIngreso = total / ingreso;
      if (mesesIngreso >= 1) out.push(f(mesesIngreso > 6 ? 'alerta' : 'info', `Tu deuda total equivale a ${(mesesIngreso > 6 ? A : N)(unDecimal(mesesIngreso))} meses de tus ingresos.`));
    }

    // Proyección
    if (conAbono.length > 0) {
      const orden = [...conAbono].sort((x, y) => (x.cuotasRestantes || 0) - (y.cuotasRestantes || 0));
      const ultima = orden[orden.length - 1];
      if (sinAbono.length === 0) out.push(f('info', `A este ritmo quedarías libre de deudas en ${N(ultima.fin || '')} (${meses(ultima.cuotasRestantes || 0)}).`));
      // Deudas por terminar: dinero que queda libre
      for (const it of orden.filter(i => (i.cuotasRestantes || 0) <= 2)) {
        out.push(f('bien', `${it.name} terminaría en ${B(it.fin || '')}: desde ahí te quedan ${B(money(it.pagadoMes))} libres al mes. Llévalos a otra deuda o a tu ahorro.`));
      }
    }

    // Método bola de nieve: varias deudas con saldos muy distintos
    const porSaldo = [...items].sort((x, y) => x.saldo - y.saldo);
    const usaBola = porSaldo.length >= 2 && porSaldo[porSaldo.length - 1].saldo >= porSaldo[0].saldo * 2;
    if (usaBola) {
      out.push(f('consejo', `Te conviene el método bola de nieve: abona lo mínimo a todas y pon todo el extra en ${porSaldo[0].name}, la más pequeña (${N(money(porSaldo[0].saldo))}). Al terminarla, suma ese abono a ${porSaldo[1].name}, y así sucesivamente.`));
    } else if (conAbono.length > 0) {
      const larga = [...conAbono].sort((x, y) => (y.cuotasRestantes || 0) - (x.cuotasRestantes || 0))[0];
      const n = larga.cuotasRestantes || 0;
      if (n > 3) {
        const nuevoAbono = larga.pagadoMes * 1.25;
        const nuevas = Math.ceil(larga.saldo / nuevoAbono);
        if (nuevas < n) out.push(f('consejo', `Si subes el abono de ${larga.name} a ${N(money(nuevoAbono))} al mes, la terminarías en ${B(meses(nuevas))} en vez de ${n}.`));
      }
    }

    // Deudas olvidadas o sin abono
    const olvidadas = sinAbono.filter(i => i.mesesSinAbono != null && i.mesesSinAbono >= 2);
    const nunca = sinAbono.filter(i => i.mesesSinAbono == null);
    for (const it of olvidadas) out.push(f('alerta', `${it.name} lleva ${A(meses(it.mesesSinAbono || 0))} sin abonos: retómala para que no se quede estancada.`));
    if (nunca.length > 0) out.push(f('alerta', `${lista(nunca.map(i => i.name))} no ${nunca.length === 1 ? 'tiene' : 'tienen'} abonos registrados, así que no se puede proyectar cuándo terminarías.`));
    const recientes = sinAbono.length - olvidadas.length - nunca.length;
    if (recientes > 0) out.push(f('alerta', `${recientes === 1 ? 'Una deuda no tiene' : `${recientes} deudas no tienen`} abono ${cuando(a)}: abónales algo para no perder el ritmo.`));

    // Abono frente al mes anterior
    const c = variacion(d.abonado, a.anterior.abonado);
    if (c != null) out.push(f(c > 0 ? 'bien' : 'alerta', `Frente a ${mesAnt(a)}, tu abono a deudas ${cambioTexto(c, true)}.`));

    out.push(f('info', 'La proyección usa el abono del mes y no incluye intereses: si la deuda los cobra, tomará algo más.'));
  }

  // Me deben
  if (d.porCobrar.cantidad > 0) {
    out.push(f('consejo', `Te deben ${B(money(d.porCobrar.total))}${d.porCobrar.cantidad > 1 ? ` entre ${d.porCobrar.cantidad} personas o cuentas` : ''}: cobrarlo te da más dinero disponible${items.length > 0 ? ' para abonar a tus deudas' : ''}.`));
  }
  return out;
}

// ---------- Gastos del mes por categoría ----------
const CONSEJOS: { ids: string[]; texto: string }[] = [
  { ids: ['mercado'], texto: 'Haz una lista antes de ir, compara precios y evita comprar con hambre.' },
  { ids: ['restaurante', 'comida_rapida', 'domicilio', 'bebidas', 'panaderia', 'snacks'], texto: 'Fija un tope semanal para comer fuera y cocina más en casa: los domicilios y antojos pequeños suman mucho al mes.' },
  { ids: ['arriendo', 'hipoteca', 'administracion'], texto: 'Es un gasto fijo: procura que la vivienda no pase de un tercio de tus ingresos.' },
  { ids: ['energia', 'agua', 'gas', 'servicios', 'internet', 'celular'], texto: 'Revisa tu consumo y compara planes de internet y celular; apaga y desconecta lo que no uses.' },
  { ids: ['servicio_domestico', 'aseo', 'muebles', 'electrodomesticos', 'reparaciones', 'seguridad'], texto: 'Planea las compras grandes del hogar y ahorra para ellas antes de comprarlas.' },
  { ids: ['gasolina', 'publico', 'apps', 'parqueadero', 'peajes', 'mantenimiento', 'lavado_vehiculo', 'seguro_vehiculo', 'impuesto_vehiculo', 'multas'], texto: 'Combina medios de transporte, comparte viajes y usa menos taxi y apps.' },
  { ids: ['salud', 'prepagada', 'examenes', 'hospital', 'farmacia', 'odontologia', 'optica', 'terapia'], texto: 'Es un gasto importante: compara precios en farmacias y ten un fondo de emergencia para los imprevistos de salud.' },
  { ids: ['gimnasio', 'implementos_deportivos', 'peluqueria', 'belleza', 'cuidado_personal', 'cosmeticos'], texto: 'Fija un monto al mes y revisa que uses lo que pagas, como el gimnasio.' },
  { ids: ['ropa', 'calzado', 'tecnologia', 'accesorios', 'regalos', 'online', 'compras'], texto: 'Espera unos días antes de comprar lo que no necesitas y evita diferir compras pequeñas a cuotas.' },
  { ids: ['suscripciones', 'cine', 'eventos', 'salidas', 'juegos', 'hobbies', 'licores'], texto: 'Fija un presupuesto para el ocio y cancela las suscripciones que no uses.' },
  { ids: ['apuestas', 'tabaco'], texto: 'Es un gasto que conviene reducir: ponle un límite bajo y lleva la diferencia a tu ahorro.' },
  { ids: ['tiquetes', 'hospedaje', 'paseos', 'tours', 'alquiler_vehiculo', 'documentos_viaje'], texto: 'Ahorra para tus viajes con anticipación en lugar de pagarlos a cuotas con la tarjeta.' },
  { ids: ['educacion', 'universidad', 'idiomas', 'cursos', 'utiles', 'transporte_escolar'], texto: 'Es una inversión: planea los pagos del año y aprovecha los descuentos por pago anticipado.' },
  { ids: ['hijos', 'guarderia', 'mesada_hijos', 'apoyo_padres', 'familia', 'celebraciones', 'donaciones'], texto: 'Define un monto fijo al mes para estos apoyos y celebraciones, así no afectan tu ahorro.' },
  { ids: ['mascota', 'veterinario'], texto: 'Compra el alimento en presentaciones grandes y aparta un monto al mes para el veterinario.' },
  { ids: ['trabajo', 'negocio', 'insumos', 'publicidad', 'pago_empleados', 'oficina', 'software', 'envios'], texto: 'Separa los gastos del negocio de los personales y revisa que cada uno deje ganancia.' },
  { ids: ['credito', 'tarjeta', 'intereses'], texto: 'Es el costo del dinero prestado: abona más a las deudas y evita las cuotas en la tarjeta.' },
  { ids: ['comisiones'], texto: 'Revisa qué te cobra el banco y considera una cuenta sin cuota de manejo.' },
  { ids: ['seguros', 'seguridad_social', 'pension_voluntaria', 'impuestos', 'tramites'], texto: 'Son pagos de protección u obligatorios: inclúyelos en Obligaciones para planearlos cada mes.' },
  { ids: ['ahorro', 'inversion', 'transferencia'], texto: 'Si es dinero que guardas, regístralo como transferencia al portafolio para que cuente como ahorro.' },
  { ids: ['imprevistos'], texto: 'Para los imprevistos sirve el fondo de emergencia: así no afectan tus gastos del mes.' },
];
const CONSEJO_OTROS = 'Revisa estos gastos y dales una categoría más clara para entender en qué se va el dinero.';
const consejoDe = (id: string) => CONSEJOS.find(c => c.ids.includes(id))?.texto || CONSEJO_OTROS;

/** Categorías de gasto necesario; las de ahorro, imprevistos y otros no se clasifican; el resto es opcional. */
const NECESARIAS = new Set([
  'mercado', 'arriendo', 'hipoteca', 'administracion', 'energia', 'agua', 'gas', 'servicios', 'internet', 'celular',
  'servicio_domestico', 'aseo', 'reparaciones', 'seguridad', 'gasolina', 'publico', 'parqueadero', 'peajes', 'mantenimiento',
  'seguro_vehiculo', 'impuesto_vehiculo', 'multas', 'salud', 'prepagada', 'examenes', 'hospital', 'farmacia', 'odontologia',
  'optica', 'terapia', 'cuidado_personal', 'educacion', 'universidad', 'utiles', 'transporte_escolar', 'hijos', 'guarderia',
  'apoyo_padres', 'mascota', 'veterinario', 'trabajo', 'negocio', 'insumos', 'pago_empleados', 'oficina', 'software', 'envios',
  'credito', 'tarjeta', 'intereses', 'comisiones', 'seguros', 'seguridad_social', 'impuestos', 'tramites',
]);
const SIN_CLASIFICAR = new Set(['ahorro', 'inversion', 'transferencia', 'imprevistos', 'otros', 'pension_voluntaria']);

export function textoCategorias(a: Analisis, money: Money): Frase[] {
  const cats = a.categorias;
  if (cats.length === 0) return [];
  const total = cats.reduce((s, c) => s + c.total, 0);
  const top = cats.slice(0, 3);
  const partTop = total > 0 ? (top.reduce((s, c) => s + c.total, 0) / total) * 100 : 0;
  const hayAnterior = Object.keys(a.anterior.categorias).length > 0;
  const out: Frase[] = [
    f('info', cats.length > top.length
      ? `${Cuando(a)} gastaste ${N(money(total))}. Tus ${top.length} categorías principales suman el ${N(pct(partTop))}.`
      : `${Cuando(a)} gastaste ${N(money(total))}.`),
  ];

  // Cada categoría principal: su parte, cómo cambió frente al mes anterior y un consejo
  for (const c of top) {
    const antes = a.anterior.categorias[c.id] || 0;
    let comp = '';
    let tono: Tono = 'consejo';
    if (hayAnterior && antes <= 0) comp = `; no aparecía en ${mesAnt(a)}`;
    else if (hayAnterior && !a.partial) {
      const ch = variacion(c.total, antes, 15);
      if (ch != null) { comp = `; ${cambioTexto(ch, false)} frente a ${mesAnt(a)}`; if (ch > 0) tono = 'alerta'; }
    } else if (hayAnterior && a.partial && c.total > antes) {
      comp = `; ya supera todo ${mesAnt(a)} (${money(antes)})`;
      tono = 'alerta';
    }
    out.push(f(tono, `${c.label} (${N(pct(total > 0 ? (c.total / total) * 100 : 0))}${comp}): ${consejoDe(c.id)}`));
  }

  // Gastos hormiga
  const h = a.gastosDetalle.hormiga;
  if (h) out.push(f('alerta', `Gastos hormiga: hiciste ${A(String(h.cantidad))} compras pequeñas en ${h.label} (promedio ${N(money(h.promedio))}) que suman ${A(money(h.total))}. Por separado parecen poco, pero juntas pesan.`));

  // Necesario frente a opcional
  const nec = cats.filter(c => NECESARIAS.has(c.id)).reduce((s, c) => s + c.total, 0);
  const opc = cats.filter(c => !NECESARIAS.has(c.id) && !SIN_CLASIFICAR.has(c.id)).reduce((s, c) => s + c.total, 0);
  if (nec > 0 && opc > 0) {
    const pOpc = (opc / (nec + opc)) * 100;
    out.push(f(pOpc > 40 ? 'alerta' : 'info', `El ${N(pct(100 - pOpc))} fue gasto necesario y el ${(pOpc > 40 ? A : N)(pct(pOpc))} opcional (comida fuera, ocio, compras y similares)${pOpc > 40 ? ': ahí tienes el mayor margen para recortar' : ''}.`));
  }

  // Compras a cuotas
  const { tarjeta, enCuotas } = a.gastosDetalle;
  if (enCuotas > 0 && tarjeta > 0) {
    out.push(f('alerta', `De tus compras con tarjeta, ${A(money(enCuotas))} (${pct((enCuotas / tarjeta) * 100)}) quedaron a cuotas: eso compromete tus próximos meses. Usa cuotas solo para compras grandes.`));
  }
  return out;
}

// ---------- Portafolio: objetivos financieros básicos (siempre con el mes actual) ----------
export function textoPortafolio(a: Analisis, money: Money): Frase[] {
  const p = a.portafolio;
  const out: Frase[] = [];
  const { ahorro, inversion, emergencia } = p.porTipo;
  const pres = p.presupuestoMensual;
  const meta = pres * p.metaEmergencia;
  const fondoCompleto = p.mesesCubiertos != null && p.mesesCubiertos >= p.metaEmergencia;

  // Dinero disponible: el de las cuentas (lo que traías + lo que queda de este mes)
  const traias = Math.max(0, a.dinero.traias);
  const delMes = a.cuentas - traias;
  const detalle = delMes >= 0
    ? `${money(traias)} que traías de meses anteriores y ${money(delMes)} que quedan de este mes`
    : `lo que queda de los ${money(traias)} que traías de meses anteriores: este mes usaste ${money(-delMes)} de ellos`;
  if (pres > 0) {
    const cubre = a.cuentas / pres;
    out.push(f(cubre >= 1 ? 'bien' : 'alerta', `Tu dinero disponible es el de tus cuentas: ${(cubre >= 1 ? B : A)(money(a.cuentas))} (${detalle}), que cubre ${N(unDecimal(Math.max(0, cubre)))} ${cubre === 1 ? 'mes' : 'meses'} de tu presupuesto.`));
    if (cubre < 1) out.push(f('alerta', `Es poco margen: un imprevisto podría obligarte a usar tu ahorro${emergencia > 0 ? ' o tu fondo de emergencia' : ''}, que deberían ser el último recurso.`));
  } else {
    out.push(f('info', `Tu dinero disponible es el de tus cuentas: ${N(money(a.cuentas))} (${detalle}). Agrega tus gastos en Presupuesto para saber cuántos meses te cubre.`));
  }

  // Fondo de emergencia: 6 meses del total mensual de Presupuesto
  if (pres > 0) {
    if (emergencia <= 0) {
      out.push(f('mal', `No tienes fondo de emergencia. La meta es cubrir ${p.metaEmergencia} meses de tu presupuesto: ${N(money(meta))}. Crea un activo de tipo Fondo de emergencia o marca uno que ya tengas.`));
    } else if (!fondoCompleto) {
      out.push(f('alerta', `Tu fondo de emergencia cubre ${A(unDecimal(p.mesesCubiertos || 0))} meses de tu presupuesto; la meta es ${p.metaEmergencia} (${N(money(meta))}). Te faltan ${A(money(meta - emergencia))}.`));
    } else {
      out.push(f('bien', `Tu fondo de emergencia cubre ${B(unDecimal(p.mesesCubiertos || 0))} meses de tu presupuesto: meta de ${p.metaEmergencia} meses cumplida.`));
    }
  }

  // Ahorro como respaldo
  if (ahorro > 0) out.push(f('info', `Tienes ${N(money(ahorro))} en ahorro: tu respaldo después de las cuentas. Úsalo solo si es necesario.`));

  // Inversiones: intocables
  if (inversion <= 0) {
    out.push(f('consejo', fondoCompleto
      ? 'No tienes inversiones: con el fondo de emergencia completo, invierte parte de tu ahorro para que crezca.'
      : 'No tienes inversiones: primero completa el fondo de emergencia y después invierte para que tu dinero crezca.'));
  } else if (!fondoCompleto && pres > 0) {
    out.push(f('consejo', `Tienes ${N(money(inversion))} invertidos, pero el fondo de emergencia está incompleto: dirige tus nuevos aportes al fondo, sin tocar la inversión.`));
  } else {
    out.push(f('bien', `Tienes ${B(money(inversion))} invertidos. Son intocables: déjalos crecer.`));
  }

  // Salidas de este mes del fondo o de inversiones
  const t = a.ahorro.perdidasPorTipo;
  if (t.inversion > 0) out.push(f('mal', `Este mes sacaste ${M(money(t.inversion))} de inversiones: repónlos para no frenar su crecimiento.`));
  if (t.emergencia > 0) out.push(f('alerta', `Este mes usaste ${A(money(t.emergencia))} del fondo de emergencia: repónlo cuanto antes.`));
  return out;
}
