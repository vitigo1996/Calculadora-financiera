// =============================================================
// Textos de análisis que se muestran al pie de cada gráfico del carrusel:
// qué pasó en el mes, si va bien o no, y qué hacer al respecto.
// Cada función devuelve frases cortas, en el orden en que se leen.
// =============================================================
import type { analyzeFinances } from '../../../services/financialAdvisorService';

type Analisis = ReturnType<typeof analyzeFinances>;
type Money = (v: number) => string;

const pct = (v: number) => `${Math.round(v)}%`;
const meses = (n: number) => `${n} ${n === 1 ? 'mes' : 'meses'}`;
const unDecimal = (v: number) => v.toLocaleString('es-CO', { maximumFractionDigits: 1 });
const cuando = (a: Analisis) => (a.partial ? 'este mes' : `en ${a.periodLabel.toLowerCase()}`);
const Cuando = (a: Analisis) => (a.partial ? 'Este mes' : `En ${a.periodLabel.toLowerCase()}`);
const diasRestantes = (a: Analisis) => (a.partial ? Math.max(0, a.diasMes - a.diasTranscurridos) : 0);

// ---------- Presupuesto (método 50/30/20) ----------
export function textoPresupuesto(a: Analisis, money: Money): string[] {
  const { secciones, total } = a.presupuesto;
  const base = a.ingresoBase;
  if (base <= 0) {
    return [
      `Aún no hay ingresos registrados ${cuando(a)}, así que no se puede medir el presupuesto.`,
      total > 0 ? `Ya salieron ${money(total)}: registra lo que te entra en Movimientos para compararlo.` : 'Registra lo que te entra en Movimientos para empezar.',
    ];
  }
  const out: string[] = [];
  const disponible = base - total;
  const faltaAhorro = Math.max(0, (base * secciones.ahorro.meta) / 100 - secciones.ahorro.monto);
  const pasados = (['fijos', 'variables'] as const).filter(k => secciones[k].pct > secciones[k].meta);
  const NOMBRE = { fijos: 'necesidades y gastos fijos', variables: 'gastos variables' };

  // Estado general
  if (disponible < 0) out.push(`Te pasaste: ${cuando(a)} ha salido ${money(-disponible)} más de lo que ha entrado.`);
  else if (pasados.length > 0) out.push(`Te pasaste en ${pasados.map(k => NOMBRE[k]).join(' y ')}.`);
  else if (faltaAhorro > 0) out.push('Tus gastos están bajo control, pero aún te falta ahorro para cumplir la meta.');
  else out.push('Todo bajo control: cumples las tres metas del método 50/30/20.');

  // Grupos que pasan su meta
  if (pasados.includes('fijos')) {
    out.push(`Necesidades y gastos fijos van en ${pct(secciones.fijos.pct)} de tus ingresos (meta: hasta ${secciones.fijos.meta}%). Revisa si puedes bajar o renegociar algún gasto fijo o cuota.`);
  }
  if (pasados.includes('variables')) {
    out.push(`Gastos variables van en ${pct(secciones.variables.pct)} de tus ingresos (meta: hasta ${secciones.variables.meta}%). Reduce los gastos que no sean necesarios${a.partial ? ' lo que queda del mes' : ' el próximo mes'}.`);
  }

  // Ahorro
  out.push(faltaAhorro > 0
    ? `Para llegar al ${secciones.ahorro.meta}% de ahorro te faltan ${money(faltaAhorro)}.`
    : `Cumpliste la meta de ahorro del ${secciones.ahorro.meta}%.`);

  // Dinero que entró y aún no tiene destino
  if (disponible > 0) {
    out.push(`Tienes ${money(disponible)} que entraron y aún no se han gastado ni ahorrado.` + (faltaAhorro > 0
      ? ` Llevar ${money(Math.min(disponible, faltaAhorro))} al portafolio te acerca a la meta de ahorro.`
      : ' Puedes llevarlos al portafolio o dejarlos para los gastos que faltan.'));
  }

  out.push(`Se calcula con el dinero que entra y sale ${a.partial ? 'en lo que va del mes' : 'durante el mes'}, según tus movimientos.`);
  return out;
}

// ---------- Ritmo de gasto ----------
export function textoRitmo(a: Analisis, money: Money): string[] {
  const r = a.ritmo;
  if (r.ingresos <= 0 && r.gastos <= 0) return [`Aún no hay ingresos ni gastos registrados ${cuando(a)}.`];
  if (r.ingresos <= 0) {
    return [
      `Gastas en promedio ${money(r.promedioDiario)} al día, pero aún no hay ingresos registrados ${cuando(a)}.`,
      'Registra lo que te entra en Movimientos para saber si vas gastando mucho o poco.',
    ];
  }
  const quedan = diasRestantes(a);
  const out: string[] = [];

  if (a.partial && r.proyeccion != null) {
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
    out.push('Si aún te falta recibir ingresos este mes, la comparación mejora al registrarlos.');
  } else {
    const balance = r.ingresos - r.gastos;
    out.push(`Gastaste en promedio ${money(r.promedioDiario)} al día: el ${pct(r.pct)} de lo que te entró. El mes cerró con un balance de ${money(balance)}.`);
    const diario = (factor: number) => money((r.ingresos * factor) / a.diasMes);
    if (r.pct > 100) out.push(`Gastaste mucho: salió más de lo que entró. El próximo mes intenta no pasar de ${diario(1)} al día.`);
    else if (r.pct > 80) out.push(`Fue un ritmo normal, pero justo: quedó poco para ahorrar. El próximo mes intenta no pasar de ${diario(0.8)} al día para ahorrar el 20%.`);
    else out.push(`Gastaste poco: te sobraron ${money(balance)}. Si aún no lo has hecho, llévalos al portafolio.`);
  }
  return out;
}

// ---------- Ahorro e inversión ----------
export function textoAhorro(a: Analisis, money: Money): string[] {
  const h = a.ahorro;
  if (h.entradas <= 0 && h.salidas <= 0 && h.rendimientos <= 0 && h.gastos <= 0) {
    return [`${Cuando(a)} no se movió dinero en tu portafolio.`, 'Para ahorrar, haz una transferencia desde una cuenta hacia un activo del portafolio.'];
  }
  const out: string[] = [];
  if (h.entradas > 0 && h.salidas > 0) out.push(`Llevaste ${money(h.entradas)} desde tus cuentas y sacaste ${money(h.salidas)} hacia ellas.`);
  else if (h.entradas > 0) out.push(`Llevaste ${money(h.entradas)} desde tus cuentas al portafolio.`);
  else if (h.salidas > 0) out.push(`Sacaste ${money(h.salidas)} del portafolio hacia tus cuentas.`);
  if (h.rendimientos > 0) out.push(`Tus activos generaron ${money(h.rendimientos)} en rendimientos.`);
  if (h.gastos > 0) out.push(`Pagaste ${money(h.gastos)} con dinero del portafolio: es una pérdida para tu ahorro.`);

  out.push(h.neto >= 0
    ? `En total, tu ahorro creció ${money(h.neto)}${a.ingresoBase > 0 ? `, el ${pct(h.pct)} de tus ingresos` : ''}.`
    : `En total, tu ahorro bajó ${money(-h.neto)}: salió más de lo que entró.`);

  if (a.ingresoBase > 0) {
    const falta = (a.ingresoBase * h.meta) / 100 - Math.max(0, h.neto);
    out.push(falta > 0 ? `Te faltan ${money(falta)} para la meta del ${h.meta}%.` : `Cumpliste la meta del ${h.meta}%.`);
  }
  if (h.salidas + h.gastos > h.entradas + h.rendimientos) out.push('Sacar dinero del ahorro frena tus metas: procura reponerlo pronto.');
  return out;
}

// ---------- Deudas ----------
export function textoDeudas(a: Analisis, money: Money): string[] {
  const items = a.deudas.items.filter(i => i.saldo > 0);
  if (items.length === 0) return [];
  const out: string[] = [];
  const total = items.reduce((s, i) => s + i.saldo, 0);
  const abonado = items.reduce((s, i) => s + i.pagadoMes, 0);
  const conAbono = items.filter(i => i.cuotasRestantes);
  const sinAbono = items.length - conAbono.length;

  out.push(`Debes ${money(total)} en ${items.length === 1 ? 'una deuda' : `${items.length} deudas`}. ${Cuando(a)} abonaste ${money(abonado)}${items.length > 1 ? ` a ${conAbono.length} de ellas` : ''}.`);

  if (conAbono.length > 0) {
    const orden = [...conAbono].sort((x, y) => (x.cuotasRestantes || 0) - (y.cuotasRestantes || 0));
    const ultima = orden[orden.length - 1];
    if (sinAbono === 0) out.push(`A este ritmo quedarías libre de deudas en ${ultima.fin} (${meses(ultima.cuotasRestantes || 0)}).`);
    if (orden.length > 1) {
      out.push(`La primera en terminar sería ${orden[0].name}, en ${orden[0].fin}. Cuando la termines, suma ese abono a ${orden[1].name} para terminarla antes.`);
    }
    // La deuda más larga: cuánto se acorta si el abono sube un 25%
    const larga = ultima.cuotasRestantes || 0;
    if (larga > 3) {
      const nuevoAbono = ultima.pagadoMes * 1.25;
      const nuevas = Math.ceil(ultima.saldo / nuevoAbono);
      if (nuevas < larga) out.push(`Si subes el abono de ${ultima.name} a ${money(nuevoAbono)} al mes, la terminarías en ${meses(nuevas)} en vez de ${larga}.`);
    }
  }
  if (sinAbono > 0) {
    out.push(sinAbono === 1 && items.length === 1
      ? `Sin abono ${cuando(a)} no se puede proyectar cuándo terminarías: abónale algo cada mes para avanzar.`
      : `${sinAbono === 1 ? 'Una deuda no tiene' : `${sinAbono} deudas no tienen`} abono ${cuando(a)}, así que no se puede proyectar cuándo terminarías: abónales algo cada mes.`);
  }
  out.push('La proyección usa el abono del mes y no incluye intereses: si la deuda los cobra, tomará algo más.');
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
  { ids: ['credito', 'tarjeta', 'intereses'], texto: 'Es el costo del dinero prestado: abona más a las deudas con interés alto y evita las cuotas en la tarjeta.' },
  { ids: ['comisiones'], texto: 'Revisa qué te cobra el banco y considera una cuenta sin cuota de manejo.' },
  { ids: ['seguros', 'seguridad_social', 'pension_voluntaria', 'impuestos', 'tramites'], texto: 'Son pagos de protección u obligatorios: inclúyelos en Obligaciones para planearlos cada mes.' },
  { ids: ['ahorro', 'inversion', 'transferencia'], texto: 'Si es dinero que guardas, regístralo como transferencia al portafolio para que cuente como ahorro.' },
  { ids: ['imprevistos'], texto: 'Para los imprevistos sirve el fondo de emergencia: así no afectan tus gastos del mes.' },
];
const CONSEJO_OTROS = 'Revisa estos gastos y dales una categoría más clara para entender en qué se va el dinero.';
const consejoDe = (id: string) => CONSEJOS.find(c => c.ids.includes(id))?.texto || CONSEJO_OTROS;

export function textoCategorias(a: Analisis, money: Money): string[] {
  const cats = a.categorias;
  if (cats.length === 0) return [];
  const total = cats.reduce((s, c) => s + c.total, 0);
  const top = cats.slice(0, 3);
  const partTop = total > 0 ? (top.reduce((s, c) => s + c.total, 0) / total) * 100 : 0;
  const out = [
    cats.length > top.length
      ? `${Cuando(a)} gastaste ${money(total)}. Tus ${top.length} categorías principales suman el ${pct(partTop)}.`
      : `${Cuando(a)} gastaste ${money(total)}.`,
  ];
  for (const c of top) out.push(`${c.label} (${pct(total > 0 ? (c.total / total) * 100 : 0)}): ${consejoDe(c.id)}`);
  return out;
}

// ---------- Portafolio: objetivos financieros básicos ----------
export function textoPortafolio(a: Analisis, money: Money): string[] {
  const p = a.portafolio;
  if (p.total <= 0 && p.porTipo.emergencia <= 0) return [];
  const out: string[] = [];
  const { ahorro, inversion, emergencia } = p.porTipo;
  const meta = p.presupuestoMensual * p.metaEmergencia;
  const fondoCompleto = p.mesesCubiertos != null && p.mesesCubiertos >= p.metaEmergencia;

  // Fondo de emergencia: 6 meses del total mensual de Presupuesto
  if (p.mesesCubiertos == null) {
    out.push('Agrega tus gastos en Presupuesto para medir tu fondo de emergencia.');
  } else if (emergencia <= 0) {
    out.push(`No tienes fondo de emergencia. La meta es cubrir ${p.metaEmergencia} meses de tu presupuesto: ${money(meta)}. Crea un activo de tipo Fondo de emergencia o marca uno que ya tengas.`);
  } else if (!fondoCompleto) {
    out.push(`Tu fondo de emergencia cubre ${unDecimal(p.mesesCubiertos)} meses de tu presupuesto; la meta es ${p.metaEmergencia} (${money(meta)}). Te faltan ${money(meta - emergencia)}.`);
  } else {
    out.push(`Tu fondo de emergencia cubre ${unDecimal(p.mesesCubiertos)} meses de tu presupuesto: meta de ${p.metaEmergencia} meses cumplida.`);
  }

  // Dinero disponible fácilmente
  const disponible = ahorro + emergencia;
  if (p.total > 0) out.push(`Tienes ${money(disponible)} disponibles para usar fácilmente (ahorro y fondo de emergencia), el ${pct((disponible / p.total) * 100)} del portafolio.`);

  // Inversiones
  if (inversion <= 0) {
    out.push(fondoCompleto
      ? 'No tienes inversiones: con el fondo de emergencia completo, invierte parte de tu ahorro para que crezca.'
      : 'No tienes inversiones: primero completa el fondo de emergencia y después invierte para que tu dinero crezca.');
  } else {
    out.push(`Tienes ${money(inversion)} en inversiones, el ${pct((inversion / p.total) * 100)} del portafolio.` + (fondoCompleto ? '' : ' Antes de invertir más, completa tu fondo de emergencia.'));
  }
  return out;
}
