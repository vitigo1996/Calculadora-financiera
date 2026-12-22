// =============================================================
// Textos de análisis que se muestran al pie de cada gráfico del carrusel.
// Son reglas fijas que cruzan varios datos del mes (ingresos, gastos, pagos
// fijos pendientes, saldo de las cuentas, mes anterior, portafolio y deudas)
// para decir qué pasó, si va bien o no, y qué hacer al respecto.
// Cada función devuelve frases cortas, en el orden en que se leen.
// =============================================================
import type { analyzeFinances, Seccion } from '../../../services/financialAdvisorService';

type Analisis = ReturnType<typeof analyzeFinances>;
type Money = (v: number) => string;

const pct = (v: number) => `${Math.round(v)}%`;
const meses = (n: number) => `${n} ${n === 1 ? 'mes' : 'meses'}`;
const unDecimal = (v: number) => v.toLocaleString('es-CO', { maximumFractionDigits: 1 });
const cuando = (a: Analisis) => (a.partial ? 'este mes' : `en ${a.periodLabel.toLowerCase()}`);
const Cuando = (a: Analisis) => (a.partial ? 'Este mes' : `En ${a.periodLabel.toLowerCase()}`);
const mesAnt = (a: Analisis) => a.anterior.label.toLowerCase();
const diasRestantes = (a: Analisis) => (a.partial ? Math.max(0, a.diasMes - a.diasTranscurridos) : 0);
const lista = (xs: string[]) => (xs.length <= 1 ? xs.join('') : `${xs.slice(0, -1).join(', ')} y ${xs[xs.length - 1]}`);

/** Cambio porcentual frente a un valor anterior ('subió 25%'), o null si no aplica. */
const cambio = (ahora: number, antes: number, minimo = 10): string | null => {
  if (!(antes > 0)) return null;
  const c = ((ahora - antes) / antes) * 100;
  if (Math.abs(c) < minimo) return null;
  return `${c > 0 ? 'subió' : 'bajó'} ${pct(Math.abs(c))}`;
};

const NOMBRE: Record<Seccion, string> = { fijos: 'necesidades y gastos fijos', variables: 'gastos variables', ahorro: 'ahorro' };
/** Pagos fijos que faltan este mes (solo el mes en curso) */
const pendientesTotal = (a: Analisis) => (a.partial ? a.presupuesto.pendientes.reduce((s, p) => s + p.monto, 0) : 0);

// ---------- Presupuesto (método 50/30/20) ----------
export function textoPresupuesto(a: Analisis, money: Money): string[] {
  const { secciones, total, pendientes } = a.presupuesto;
  const base = a.ingresoBase;
  const out: string[] = [];

  if (base <= 0) {
    out.push(`Aún no hay ingresos registrados ${cuando(a)}, así que no se puede medir el presupuesto.`);
    out.push(total > 0 ? `Ya salieron ${money(total)}: registra lo que te entra en Movimientos para compararlo.` : 'Registra lo que te entra en Movimientos para empezar.');
  } else {
    const disponible = base - total;
    const faltaAhorro = Math.max(0, (base * secciones.ahorro.meta) / 100 - secciones.ahorro.monto);
    const pasados = (['fijos', 'variables'] as const).filter(k => secciones[k].pct > secciones[k].meta);

    // Estado general
    if (disponible < 0) out.push(`Te pasaste: ${cuando(a)} ha salido ${money(-disponible)} más de lo que ha entrado.`);
    else if (pasados.length > 0) out.push(`Te pasaste en ${lista(pasados.map(k => NOMBRE[k]))}.`);
    else if (faltaAhorro > 0) out.push('Tus gastos están bajo control, pero aún te falta ahorro para cumplir la meta.');
    else out.push('Todo bajo control: cumples las tres metas del método 50/30/20.');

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
        ahorro: `te faltan ${money(faltaAhorro)} para llegar al ${secciones.ahorro.meta}% de ahorro.`,
      }[peor];
      out.push(`Lo primero a ajustar: ${NOMBRE[peor]}, que va en ${pct(secciones[peor].pct)} (meta ${peor === 'ahorro' ? 'mínimo' : 'hasta'} ${secciones[peor].meta}%): ${consejo}`);
    }
    if (peor !== 'ahorro' && faltaAhorro > 0) out.push(`Para llegar al ${secciones.ahorro.meta}% de ahorro te faltan ${money(faltaAhorro)}.`);

    // Dinero que entró y aún no tiene destino
    if (disponible > 0) {
      const pend = pendientesTotal(a);
      if (pend > 0 && pend >= disponible) out.push(`Te quedan ${money(disponible)} sin destino, pero aún faltan pagos fijos por ${money(pend)}: resérvalos para eso.`);
      else if (pend > 0) out.push(`Te quedan ${money(disponible)} sin destino. Después de los pagos fijos que faltan (${money(pend)}), quedarían ${money(disponible - pend)}${faltaAhorro > 0 ? ': llévalos al portafolio para tu ahorro' : ''}.`);
      else out.push(`Tienes ${money(disponible)} que entraron y aún no se han gastado ni ahorrado.${faltaAhorro > 0 ? ` Llevar ${money(Math.min(disponible, faltaAhorro))} al portafolio te acerca a la meta de ahorro.` : ''}`);
    }
  }

  // Pagos fijos pendientes
  if (pendientes.length > 0) {
    if (a.partial) {
      const proximos = pendientes.filter(p => !p.vencido);
      const vencidos = pendientes.filter(p => p.vencido);
      if (proximos.length > 0) {
        const suma = proximos.reduce((s, p) => s + p.monto, 0);
        out.push(`Faltan por pagar ${money(suma)} en gastos fijos: ${lista(proximos.slice(0, 3).map(p => `${p.name}${p.dia ? ` (día ${p.dia})` : ''}`))}${proximos.length > 3 ? ' y otros' : ''}.`);
      }
      if (vencidos.length > 0) out.push(`${lista(vencidos.slice(0, 3).map(p => p.name))} ya ${vencidos.length === 1 ? 'pasó su' : 'pasaron su'} día de pago y no ${vencidos.length === 1 ? 'aparece registrado' : 'aparecen registrados'}: si ya pagaste, regístralo.`);
      const todo = pendientes.reduce((s, p) => s + p.monto, 0);
      out.push(a.cuentas >= todo
        ? `Tus cuentas tienen ${money(a.cuentas)}: alcanzan para cubrir esos pagos.`
        : `Tus cuentas tienen ${money(a.cuentas)}: te faltarían ${money(todo - a.cuentas)} para cubrir esos pagos.`);
    } else {
      out.push(`No aparece registrado el pago de ${lista(pendientes.slice(0, 3).map(p => p.name))}${pendientes.length > 3 ? ' y otros' : ''} en ${a.periodLabel.toLowerCase()}: si lo pagaste, regístralo para que el análisis sea exacto.`);
    }
  }

  // Ingresos por registrar frente al ingreso de Perfil
  if (a.ingresoPerfil > 0 && base < a.ingresoPerfil * 0.9) {
    out.push(a.partial
      ? `Has registrado ${money(base)} de ingresos y tu ingreso mensual en Perfil es ${money(a.ingresoPerfil)}: si ya recibiste el resto, regístralo; mientras tanto el análisis puede estar incompleto.`
      : `Registraste ${money(base)} de ingresos, menos que tu ingreso mensual de Perfil (${money(a.ingresoPerfil)}): puede que falte registrar alguno.`);
  }

  // Comparación con el mes anterior
  const cambios = (['fijos', 'variables'] as const)
    .map(k => ({ k, c: cambio(secciones[k].monto, a.anterior.montos[k], 15) }))
    .filter(x => x.c);
  if (!a.partial || a.diasTranscurridos >= a.diasMes * 0.8) {
    for (const x of cambios) out.push(`Frente a ${mesAnt(a)}, tus ${NOMBRE[x.k]} ${x.c}.`);
  }

  out.push(`Se calcula con el dinero que entra y sale ${a.partial ? 'en lo que va del mes' : 'durante el mes'}, según tus movimientos.`);
  return out;
}

// ---------- Ritmo de gasto ----------
export function textoRitmo(a: Analisis, money: Money): string[] {
  const r = a.ritmo;
  if (r.ingresos <= 0 && r.gastos <= 0) return [`Aún no hay ingresos ni gastos registrados ${cuando(a)}.`];
  const quedan = diasRestantes(a);
  const out: string[] = [];

  if (r.ingresos <= 0) {
    out.push(`Gastas en promedio ${money(r.promedioDiario)} al día, pero aún no hay ingresos registrados ${cuando(a)}. Regístralos en Movimientos para saber si vas gastando mucho o poco.`);
  } else if (a.partial && r.proyeccion != null) {
    const ratio = (r.proyeccion / r.ingresos) * 100;
    out.push(`Gastas en promedio ${money(r.promedioDiario)} al día. A este ritmo, al cierre del mes habrás gastado ${money(r.proyeccion)}, el ${pct(ratio)} de lo que te ha entrado.`);
    if (ratio > 100) {
      const libre = r.ingresos - r.gastos;
      out.push(libre > 0 && quedan > 0
        ? `Estás gastando mucho: saldría más de lo que entra. Para no pasarte, gasta máximo ${money(libre / quedan)} al día en los ${quedan} días que quedan.`
        : 'Estás gastando mucho: ya salió más de lo que entró. Frena los gastos variables hasta tu próximo ingreso.');
    } else if (ratio > 80) {
      const paraAhorrar = r.ingresos * 0.8 - r.gastos;
      out.push(paraAhorrar > 0 && quedan > 0
        ? `Vas a un ritmo normal, pero justo: quedaría poco para ahorrar. Si bajas a ${money(paraAhorrar / quedan)} al día, te quedaría el 20% para ahorro.`
        : 'Vas a un ritmo normal, pero justo: quedaría poco para ahorrar. Evita gastos que no sean necesarios.');
    } else {
      out.push(`Vas gastando poco: te quedarían cerca de ${money(r.ingresos - r.proyeccion)}. Llévalos al portafolio para tu ahorro.`);
    }
  } else {
    const balance = r.ingresos - r.gastos;
    out.push(`Gastaste en promedio ${money(r.promedioDiario)} al día: el ${pct(r.pct)} de lo que te entró. El mes cerró con un balance de ${money(balance)}.`);
    const diario = (factor: number) => money((r.ingresos * factor) / a.diasMes);
    if (r.pct > 100) out.push(`Gastaste mucho: salió más de lo que entró. El próximo mes intenta no pasar de ${diario(1)} al día.`);
    else if (r.pct > 80) out.push(`Fue un ritmo normal, pero justo: quedó poco para ahorrar. El próximo mes intenta no pasar de ${diario(0.8)} al día para ahorrar el 20%.`);
    else out.push(`Gastaste poco: te sobraron ${money(balance)}. Si aún no lo has hecho, llévalos al portafolio.`);
  }

  // Gasto concentrado en un día o a saltos
  if (r.diaMayor && r.gastos > 0 && r.diasConGasto >= 3 && r.diaMayor.monto >= r.gastos * 0.4) {
    const sinEse = (r.gastos - r.diaMayor.monto) / a.diasTranscurridos;
    out.push(`El día ${r.diaMayor.dia} concentró ${money(r.diaMayor.monto)} (${pct((r.diaMayor.monto / r.gastos) * 100)} del gasto): sin ese día tu promedio sería ${money(sinEse)}. Si fue un gasto grande, planéalo y ahorra para él antes.`);
  } else if (r.diasConGasto > 0 && a.diasTranscurridos >= 10 && r.diasConGasto / a.diasTranscurridos < 0.3) {
    out.push('Gastas a saltos: pocos días concentran casi todo el gasto. Anticipa esas compras para que no te tomen por sorpresa.');
  }

  // Comparación con el mes anterior
  if (a.partial) {
    const c = cambio(r.gastos, a.anterior.gastosAlDia);
    if (c) out.push(`A esta altura de ${mesAnt(a)} llevabas ${money(a.anterior.gastosAlDia)}: tu gasto ${c}.`);
    else if (a.anterior.gastosAlDia > 0) out.push(`Vas gastando parecido a ${mesAnt(a)} a esta misma altura.`);
  } else {
    const c = cambio(r.gastos, a.anterior.gastos);
    if (c) out.push(`Frente a ${mesAnt(a)}, tu gasto ${c}.`);
  }

  // Lo que queda del mes frente al dinero en las cuentas
  if (a.partial && quedan > 0) {
    const pend = pendientesTotal(a);
    const necesitas = r.promedioVariable * quedan + pend;
    if (necesitas > 0) {
      out.push(a.cuentas >= necesitas
        ? `Para lo que queda del mes necesitarías cerca de ${money(necesitas)}${pend > 0 ? ' (gastos variables y pagos fijos pendientes)' : ''}; tus cuentas tienen ${money(a.cuentas)}: alcanza.`
        : `Para lo que queda del mes necesitarías cerca de ${money(necesitas)}${pend > 0 ? ' (gastos variables y pagos fijos pendientes)' : ''} y tus cuentas tienen ${money(a.cuentas)}: te faltarían ${money(necesitas - a.cuentas)} si no entra más dinero.`);
    }
  }
  return out;
}

// ---------- Ahorro e inversión ----------
export function textoAhorro(a: Analisis, money: Money): string[] {
  const h = a.ahorro;
  const out: string[] = [];
  const movio = h.entradas > 0 || h.perdidas > 0 || h.rendimientos > 0;

  if (!movio) {
    out.push(`${Cuando(a)} no se movió dinero en tu portafolio.`);
  } else {
    if (h.entradas > 0) out.push(`Aportaste ${money(h.entradas)} desde tus cuentas.`);
    if (h.rendimientos > 0) out.push(`Tus activos generaron ${money(h.rendimientos)} en rendimientos.`);
    if (h.perdidas > 0) {
      const t = h.perdidasPorTipo;
      const partes = [
        t.ahorro > 0 ? `${money(t.ahorro)} de ahorro` : '',
        t.emergencia > 0 ? `${money(t.emergencia)} del fondo de emergencia` : '',
        t.inversion > 0 ? `${money(t.inversion)} de inversiones` : '',
      ].filter(Boolean);
      out.push(`Pérdidas: sacaste ${money(h.perdidas)} de tus activos${partes.length > 1 ? ` (${lista(partes)})` : ''}.`);
      if (t.inversion > 0) out.push('Sacar de las inversiones rompe tu plan a largo plazo: deberían ser intocables. Repón ese dinero apenas puedas.');
      if (t.emergencia > 0) out.push('Usaste el fondo de emergencia: está bien como último recurso, pero repónlo para volver a la meta.');
    }
    out.push(h.neto >= 0
      ? `En total, tu ahorro creció ${money(h.neto)}${a.ingresoBase > 0 ? `, el ${pct(h.pct)} de tus ingresos` : ''}.`
      : `En total, tu ahorro bajó ${money(-h.neto)}: salió más de lo que entró.`);
    if (h.neto > 0 && h.entradas <= 0 && h.rendimientos > 0) out.push('Tu ahorro creció solo por rendimientos: no aportaste dinero nuevo.');
  }

  // Meta del 20%
  if (a.ingresoBase > 0) {
    const falta = (a.ingresoBase * h.meta) / 100 - Math.max(0, h.neto);
    out.push(falta > 0 ? `Te faltan ${money(falta)} para la meta del ${h.meta}%.` : `Cumpliste la meta del ${h.meta}%.`);
  }

  // Comparación y constancia
  const c = cambio(Math.max(0, h.neto), Math.max(0, a.anterior.ahorroNeto), 15);
  if (h.racha >= 2) out.push(`Llevas ${h.racha} meses seguidos ahorrando: mantén la constancia.`);
  else if (h.neto <= 0 && a.anterior.ahorroNeto <= 0) out.push(`Tampoco ahorraste en ${mesAnt(a)}: empieza con un monto pequeño pero fijo cada mes.`);
  else if (c) out.push(`Frente a ${mesAnt(a)}, tu ahorro ${c}.`);

  // Págate primero: el aporte llega tarde o no llega
  const tarde = h.primerIngresoDia != null && (h.primerAporteDia == null || h.primerAporteDia - h.primerIngresoDia >= 7);
  if (h.status !== 'good' && tarde && (a.ingresoBase > 0)) {
    out.push('Consejo: págate primero. Apenas recibas tu ingreso, transfiere tu ahorro al portafolio antes de empezar a gastar.');
  }
  return out;
}

// ---------- Deudas ----------
export function textoDeudas(a: Analisis, money: Money): string[] {
  const d = a.deudas;
  const items = d.items.filter(i => i.saldo > 0);
  const out: string[] = [];
  const ingreso = a.ingresoBase > 0 ? a.ingresoBase : a.ingresoPerfil;

  if (items.length > 0) {
    const total = items.reduce((s, i) => s + i.saldo, 0);
    const conAbono = items.filter(i => i.cuotasRestantes);
    const sinAbono = items.filter(i => !i.cuotasRestantes);

    out.push(`Debes ${money(total)} en ${items.length === 1 ? 'una deuda' : `${items.length} deudas`}. ${Cuando(a)} abonaste ${money(d.abonado)}${items.length > 1 ? ` a ${conAbono.length} de ellas` : ''}.`);

    // Peso de las deudas frente a los ingresos
    if (ingreso > 0) {
      const peso = (d.abonado / ingreso) * 100;
      if (peso > 40) out.push(`Los abonos se llevaron el ${pct(peso)} de tus ingresos: es un peso alto. Evita nuevas deudas hasta bajarlo.`);
      else if (peso > 30) out.push(`Los abonos se llevaron el ${pct(peso)} de tus ingresos: es un peso considerable, no tomes deudas nuevas.`);
      const mesesIngreso = total / ingreso;
      if (mesesIngreso >= 1) out.push(`Tu deuda total equivale a ${unDecimal(mesesIngreso)} meses de tus ingresos.`);
    }

    // Proyección
    if (conAbono.length > 0) {
      const orden = [...conAbono].sort((x, y) => (x.cuotasRestantes || 0) - (y.cuotasRestantes || 0));
      const ultima = orden[orden.length - 1];
      if (sinAbono.length === 0) out.push(`A este ritmo quedarías libre de deudas en ${ultima.fin} (${meses(ultima.cuotasRestantes || 0)}).`);
      // Deudas por terminar: dinero que queda libre
      for (const it of orden.filter(i => (i.cuotasRestantes || 0) <= 2)) {
        out.push(`${it.name} terminaría en ${it.fin}: desde ahí te quedan ${money(it.pagadoMes)} libres al mes. Llévalos a otra deuda o a tu ahorro.`);
      }
    }

    // Método bola de nieve: varias deudas con saldos muy distintos
    const porSaldo = [...items].sort((x, y) => x.saldo - y.saldo);
    const usaBola = porSaldo.length >= 2 && porSaldo[porSaldo.length - 1].saldo >= porSaldo[0].saldo * 2;
    if (usaBola) {
      out.push(`Te conviene el método bola de nieve: abona lo mínimo a todas y pon todo el extra en ${porSaldo[0].name}, la más pequeña (${money(porSaldo[0].saldo)}). Al terminarla, suma ese abono a ${porSaldo[1].name}, y así sucesivamente.`);
    } else if (conAbono.length > 0) {
      const larga = [...conAbono].sort((x, y) => (y.cuotasRestantes || 0) - (x.cuotasRestantes || 0))[0];
      const n = larga.cuotasRestantes || 0;
      if (n > 3) {
        const nuevoAbono = larga.pagadoMes * 1.25;
        const nuevas = Math.ceil(larga.saldo / nuevoAbono);
        if (nuevas < n) out.push(`Si subes el abono de ${larga.name} a ${money(nuevoAbono)} al mes, la terminarías en ${meses(nuevas)} en vez de ${n}.`);
      }
    }

    // Deudas olvidadas o sin abono
    const olvidadas = sinAbono.filter(i => i.mesesSinAbono != null && i.mesesSinAbono >= 2);
    const nunca = sinAbono.filter(i => i.mesesSinAbono == null);
    for (const it of olvidadas) out.push(`${it.name} lleva ${meses(it.mesesSinAbono || 0)} sin abonos: retómala para que no se quede estancada.`);
    if (nunca.length > 0) out.push(`${lista(nunca.map(i => i.name))} no ${nunca.length === 1 ? 'tiene' : 'tienen'} abonos registrados, así que no se puede proyectar cuándo terminarías.`);
    const recientes = sinAbono.length - olvidadas.length - nunca.length;
    if (recientes > 0) out.push(`${recientes === 1 ? 'Una deuda no tiene' : `${recientes} deudas no tienen`} abono ${cuando(a)}: abónales algo para no perder el ritmo.`);

    // Abono frente al mes anterior
    const c = cambio(d.abonado, a.anterior.abonado);
    if (c) out.push(`Frente a ${mesAnt(a)}, tu abono a deudas ${c}.`);

    out.push('La proyección usa el abono del mes y no incluye intereses: si la deuda los cobra, tomará algo más.');
  }

  // Me deben
  if (d.porCobrar.cantidad > 0) {
    out.push(`Te deben ${money(d.porCobrar.total)}${d.porCobrar.cantidad > 1 ? ` entre ${d.porCobrar.cantidad} personas o cuentas` : ''}: cobrarlo te da más dinero disponible${items.length > 0 ? ' para abonar a tus deudas' : ''}.`);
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

export function textoCategorias(a: Analisis, money: Money): string[] {
  const cats = a.categorias;
  if (cats.length === 0) return [];
  const total = cats.reduce((s, c) => s + c.total, 0);
  const top = cats.slice(0, 3);
  const partTop = total > 0 ? (top.reduce((s, c) => s + c.total, 0) / total) * 100 : 0;
  const hayAnterior = Object.keys(a.anterior.categorias).length > 0;
  const out = [
    cats.length > top.length
      ? `${Cuando(a)} gastaste ${money(total)}. Tus ${top.length} categorías principales suman el ${pct(partTop)}.`
      : `${Cuando(a)} gastaste ${money(total)}.`,
  ];

  // Cada categoría principal: su parte, cómo cambió frente al mes anterior y un consejo
  for (const c of top) {
    const antes = a.anterior.categorias[c.id] || 0;
    let comp = '';
    if (hayAnterior && !a.partial) {
      const ch = cambio(c.total, antes, 15);
      comp = antes <= 0 ? `; no aparecía en ${mesAnt(a)}` : ch ? `; ${ch} frente a ${mesAnt(a)}` : '';
    } else if (hayAnterior && a.partial && antes > 0 && c.total > antes) {
      comp = `; ya supera todo ${mesAnt(a)} (${money(antes)})`;
    } else if (hayAnterior && antes <= 0) {
      comp = `; no aparecía en ${mesAnt(a)}`;
    }
    out.push(`${c.label} (${pct(total > 0 ? (c.total / total) * 100 : 0)}${comp}): ${consejoDe(c.id)}`);
  }

  // Gastos hormiga
  const h = a.gastosDetalle.hormiga;
  if (h) out.push(`Gastos hormiga: hiciste ${h.cantidad} compras pequeñas en ${h.label} (promedio ${money(h.promedio)}) que suman ${money(h.total)}. Por separado parecen poco, pero juntas pesan.`);

  // Necesario frente a opcional
  const nec = cats.filter(c => NECESARIAS.has(c.id)).reduce((s, c) => s + c.total, 0);
  const opc = cats.filter(c => !NECESARIAS.has(c.id) && !SIN_CLASIFICAR.has(c.id)).reduce((s, c) => s + c.total, 0);
  if (nec > 0 && opc > 0) {
    const pOpc = (opc / (nec + opc)) * 100;
    out.push(`El ${pct(100 - pOpc)} fue gasto necesario y el ${pct(pOpc)} opcional (comida fuera, ocio, compras y similares)${pOpc > 40 ? ': ahí tienes el mayor margen para recortar' : ''}.`);
  }

  // Compras a cuotas
  const { tarjeta, enCuotas } = a.gastosDetalle;
  if (enCuotas > 0 && tarjeta > 0) {
    out.push(`De tus compras con tarjeta, ${money(enCuotas)} (${pct((enCuotas / tarjeta) * 100)}) quedaron a cuotas: eso compromete tus próximos meses. Usa cuotas solo para compras grandes.`);
  }
  return out;
}

// ---------- Portafolio: objetivos financieros básicos (siempre con el mes actual) ----------
export function textoPortafolio(a: Analisis, money: Money): string[] {
  const p = a.portafolio;
  const out: string[] = [];
  const { ahorro, inversion, emergencia } = p.porTipo;
  const pres = p.presupuestoMensual;
  const meta = pres * p.metaEmergencia;
  const fondoCompleto = p.mesesCubiertos != null && p.mesesCubiertos >= p.metaEmergencia;

  // Dinero disponible: el de las cuentas
  if (pres > 0) {
    const cubre = a.cuentas / pres;
    out.push(`Tu dinero disponible es el de tus cuentas: ${money(a.cuentas)}, que cubre ${unDecimal(Math.max(0, cubre))} ${cubre === 1 ? 'mes' : 'meses'} de tu presupuesto.`);
    if (cubre < 1) out.push(`Es poco margen: un imprevisto podría obligarte a usar tu ahorro${emergencia > 0 ? ' o tu fondo de emergencia' : ''}, que deberían ser el último recurso.`);
  } else {
    out.push(`Tu dinero disponible es el de tus cuentas: ${money(a.cuentas)}. Agrega tus gastos en Presupuesto para saber cuántos meses te cubre.`);
  }

  // Fondo de emergencia: 6 meses del total mensual de Presupuesto
  if (pres > 0) {
    if (emergencia <= 0) {
      out.push(`No tienes fondo de emergencia. La meta es cubrir ${p.metaEmergencia} meses de tu presupuesto: ${money(meta)}. Crea un activo de tipo Fondo de emergencia o marca uno que ya tengas.`);
    } else if (!fondoCompleto) {
      out.push(`Tu fondo de emergencia cubre ${unDecimal(p.mesesCubiertos || 0)} meses de tu presupuesto; la meta es ${p.metaEmergencia} (${money(meta)}). Te faltan ${money(meta - emergencia)}.`);
    } else {
      out.push(`Tu fondo de emergencia cubre ${unDecimal(p.mesesCubiertos || 0)} meses de tu presupuesto: meta de ${p.metaEmergencia} meses cumplida.`);
    }
  }

  // Ahorro como respaldo
  if (ahorro > 0) out.push(`Tienes ${money(ahorro)} en ahorro: tu respaldo después de las cuentas. Úsalo solo si es necesario.`);

  // Inversiones: intocables
  if (inversion <= 0) {
    out.push(fondoCompleto
      ? 'No tienes inversiones: con el fondo de emergencia completo, invierte parte de tu ahorro para que crezca.'
      : 'No tienes inversiones: primero completa el fondo de emergencia y después invierte para que tu dinero crezca.');
  } else if (!fondoCompleto && pres > 0) {
    out.push(`Tienes ${money(inversion)} invertidos, pero el fondo de emergencia está incompleto: dirige tus nuevos aportes al fondo, sin tocar la inversión.`);
  } else {
    out.push(`Tienes ${money(inversion)} invertidos. Son intocables: déjalos crecer.`);
  }

  // Salidas de este mes del fondo o de inversiones
  const t = a.ahorro.perdidasPorTipo;
  if (t.inversion > 0) out.push(`Este mes sacaste ${money(t.inversion)} de inversiones: repónlos para no frenar su crecimiento.`);
  if (t.emergencia > 0) out.push(`Este mes usaste ${money(t.emergencia)} del fondo de emergencia: repónlo cuanto antes.`);
  return out;
}
