// =============================================================
// Análisis de finanzas: resume lo guardado en Registro para un mes
// calendario (el mes actual, del día 1 a hoy, o el mes anterior completo)
// y da un diagnóstico corto con recomendaciones.
//
// Qué se cuenta:
//  - Ingresos: los ingresos registrados que entran a una billetera.
//    Todos los porcentajes se calculan sobre ellos (no sobre el sueldo).
//  - Gastos: los gastos de Registro y las compras con tarjeta de crédito
//    (una compra a cuotas cuenta una vez, por su valor total). Los pagos a
//    tarjetas NO se cuentan (la compra ya está contada).
//  - Ahorro e inversión: transferencias de billeteras al portafolio,
//    menos lo retirado del portafolio. Las transferencias entre
//    billeteras no se cuentan.
//  - Deudas y obligaciones: abonos registrados a deudas por pagar y a
//    obligaciones (ya incluidos en los gastos), cuotas mensuales de las
//    obligaciones y saldo pendiente.
//  - Vivienda: gastos registrados de arriendo, hipoteca, administración,
//    servicios e internet; si no hay, el presupuesto de vivienda.
//  - Gastos variables: los gastos sin vivienda ni obligaciones (gastos fijos);
//    sobre ellos se miden el análisis de gastos y el ritmo de gasto, frente
//    a lo que queda de los ingresos después de los gastos fijos.
//  - Suscripciones: activas, separando las mensuales de las anuales.
// Referencias: gastos ≤ 70 %, ahorro ≥ 20 %, vivienda ≤ 30 %,
// cuotas de deuda ≤ 30 %, suscripciones ≤ 5 % de los ingresos;
// colchón de emergencia de 3 a 6 meses de gastos.
// Montos en la moneda base de la app.
// =============================================================
import { AppFinanceData, ExpenseMovement } from '../models/finance';
import { toBaseCurrency, parsePurchaseDate, calculateAllFinances } from './financeCalculations';
import { getCategorySpendingBetween, CategorySpend } from './analyticsService';
import { normalizeIconId } from '../components/ui/IconPicker';

export type AnalysisMonth = 'actual' | 'anterior';

export interface FinancialAnalysis {
  periodLabel: string;             // Solo el mes: 'Noviembre'
  partial: boolean;                // true si es el mes actual (aún no termina)
  diasMes: number;                 // Días del mes analizado
  diasTranscurridos: number;       // Días contados del periodo (hoy en el mes actual)
  ingresos: number;                // Ingresos registrados a billeteras
  gastos: number;                  // Gastos de Registro (sin pagos a tarjeta) + compras con tarjeta
  categorias: CategorySpend[];     // En qué se gastó, de mayor a menor
  ahorrado: number;                // Neto llevado a ahorros e inversiones
  portafolioTotal: number;         // Saldo actual de ahorros e inversiones
  pagosDeudas: number;             // Abonos a deudas y obligaciones (incluidos en gastos)
  cuotasObligaciones: number;      // Cuota mensual de las obligaciones (presupuesto)
  deudaPendiente: number;          // Saldo que aún se debe hoy (deudas por pagar + obligaciones)
  gastosVariables: number;         // Gastos sin vivienda ni obligaciones
  fijosEsperados: number;          // Vivienda + obligaciones del mes (registrado o presupuesto, el mayor)
  vivienda: number;                // Gasto de vivienda registrado en el mes
  viviendaPresupuesto: number;     // Vivienda configurada en Presupuesto
  suscripciones: { mensuales: number; costoMensual: number; anuales: number; costoAnual: number }; // Suscripciones activas
  promedioDiario: number;          // Gasto variable promedio por día del periodo
  promedioDiarioPrevio: number;    // Promedio diario variable del mes anterior al analizado
  proyeccion: number | null;       // Gasto variable estimado al cierre del mes (solo mes actual)
  mayorGasto: { name: string; amount: number; esencial: boolean } | null; // El gasto individual más grande
}

export const MONTHS = ['Enero', 'Febrero', 'Marzo', 'Abril', 'Mayo', 'Junio', 'Julio', 'Agosto', 'Septiembre', 'Octubre', 'Noviembre', 'Diciembre'];

/** Categorías de vivienda que se miden en el análisis. */
const VIVIENDA = new Set(['arriendo', 'hipoteca', 'administracion', 'servicios', 'internet']);

/** Categorías esenciales. El resto se considera gusto. */
const NECESIDADES = new Set([
  'mercado',
  'arriendo', 'hipoteca', 'administracion', 'servicios', 'internet', 'celular', 'aseo', 'reparaciones',
  'gasolina', 'publico', 'apps', 'parqueadero', 'peajes', 'mantenimiento', 'seguro_vehiculo',
  'salud', 'farmacia', 'odontologia', 'optica', 'terapia',
  'cuidado_personal',
  'educacion', 'cursos', 'utiles',
  'hijos', 'familia', 'mascota',
  'trabajo', 'negocio', 'software', 'envios',
  'credito', 'tarjeta', 'impuestos', 'seguros', 'comisiones',
]);

/** Rango del mes calendario: el actual (del día 1 a hoy) o el anterior completo. */
export function getAnalysisPeriod(now: Date = new Date(), month: AnalysisMonth = 'actual'): { from: Date; to: Date; label: string; partial: boolean } {
  if (month === 'actual') {
    return { from: new Date(now.getFullYear(), now.getMonth(), 1), to: now, label: MONTHS[now.getMonth()], partial: true };
  }
  const from = new Date(now.getFullYear(), now.getMonth() - 1, 1);
  return {
    from,
    to: new Date(now.getFullYear(), now.getMonth(), 0, 23, 59, 59, 999),
    label: MONTHS[from.getMonth()],
    partial: false,
  };
}

/** Indica si el origen/destino de un movimiento es una billetera o el portafolio. */
function kinds(data: AppFinanceData, mov: ExpenseMovement): { src: 'billetera' | 'portfolio'; dst: 'billetera' | 'portfolio' | null } {
  const walletIds = new Set((data.billeteraItems || []).map(b => b.id));
  const src = mov.sourceKind || (walletIds.has(mov.sourceAccountId) ? 'billetera' : 'portfolio');
  let dst: 'billetera' | 'portfolio' | null = null;
  if (mov.destKind) dst = mov.destKind;
  else if (mov.destinationType === 'portfolio') dst = 'portfolio';
  else if (mov.destinationType === 'account') dst = 'billetera';
  return { src, dst };
}

/** Totales de Registro en un rango de fechas. */
function resumenRango(data: AppFinanceData, from: Date, to: Date) {
  const inRange = (d: Date | null) => !!d && !isNaN(d.getTime()) && d >= from && d <= to;
  const deudasPorCobrar = new Set((data.deudaItems || []).filter(d => d.tipo === 'por_cobrar').map(d => d.id));
  let ingresos = 0, gastos = 0, ahorrado = 0, retirado = 0, pagosDeudas = 0, vivienda = 0, obligaciones = 0;
  let mayorGasto: FinancialAnalysis['mayorGasto'] = null;
  const addGasto = (name: string, amount: number, icon: string | undefined, esDeuda: boolean, esObligacion = false) => {
    gastos += amount;
    const cat = normalizeIconId(icon);
    if (esObligacion) obligaciones += amount;
    else if (VIVIENDA.has(cat)) vivienda += amount;
    const esencial = esDeuda || NECESIDADES.has(cat);
    if (!mayorGasto || amount > mayorGasto.amount) mayorGasto = { name, amount, esencial };
  };

  // Movimientos de Registro
  for (const mov of data.expenseMovements || []) {
    if (!inRange(new Date(mov.date))) continue;
    const amount = toBaseCurrency(mov.amount, mov.moneda, data);
    if (!(amount > 0)) continue;
    const type = mov.type || 'expense';
    const { src, dst } = kinds(data, mov);
    if (type === 'income') {
      if (src === 'billetera') ingresos += amount;
    } else if (type === 'transfer') {
      // Solo cuenta lo que pasa entre billeteras y ahorros/inversiones
      if (src === 'billetera' && dst === 'portfolio') ahorrado += amount;
      else if (src === 'portfolio' && dst === 'billetera') retirado += amount;
    } else if (mov.destinationType !== 'card') {
      const esDeuda = mov.destinationType === 'obligation' ||
        (mov.destinationType === 'deuda' && !deudasPorCobrar.has(mov.destinationId || ''));
      if (esDeuda) pagosDeudas += amount;
      addGasto(mov.name || 'Gasto', amount, mov.icon, esDeuda, mov.destinationType === 'obligation');
    }
  }

  // Compras con tarjeta registradas (valor total, una sola vez)
  for (const card of data.creditCards || []) {
    for (const p of card.purchases || []) {
      if (!inRange(parsePurchaseDate(p.date, p.id))) continue;
      const amount = toBaseCurrency(p.amount, p.moneda || card.moneda, data);
      if (amount > 0) addGasto(p.concept || 'Compra con tarjeta', amount, p.icon, false);
    }
  }

  return {
    ingresos, gastos, ahorrado: ahorrado - retirado, pagosDeudas, vivienda, obligaciones,
    variables: gastos - vivienda - obligaciones,
    mayorGasto: mayorGasto as FinancialAnalysis['mayorGasto'],
  };
}

/** Analiza el mes indicado (actual o anterior). */
export function analyzeFinances(data: AppFinanceData, now: Date = new Date(), month: AnalysisMonth = 'actual'): FinancialAnalysis {
  const { from, to, label, partial } = getAnalysisPeriod(now, month);
  const r = resumenRango(data, from, to);
  const summary = calculateAllFinances(data);

  // Mes anterior al analizado (para comparar el ritmo de gasto)
  const prevFrom = new Date(from.getFullYear(), from.getMonth() - 1, 1);
  const prevTo = new Date(from.getFullYear(), from.getMonth(), 0, 23, 59, 59, 999);
  const prev = resumenRango(data, prevFrom, prevTo);

  // Lo que aún se debe hoy
  const deudaPendiente =
    (data.deudaItems || []).filter(d => d.tipo === 'por_pagar').reduce((s, d) => s + toBaseCurrency(d.monto || 0, d.moneda, data), 0) +
    (data.obligations || []).reduce((s, o) => s + toBaseCurrency(o.totalDebtBalance || 0, o.moneda || 'COP', data), 0);

  // Promedio diario y proyección al cierre (solo mes actual)
  const dias = partial ? now.getDate() : to.getDate();
  const diasMes = new Date(from.getFullYear(), from.getMonth() + 1, 0).getDate();
  const promedioDiario = dias > 0 ? r.variables / dias : 0;

  // Gastos fijos del mes: lo registrado o lo presupuestado, el mayor (en el mes en curso
  // puede que aún no se hayan pagado)
  const fijosEsperados =
    Math.max(r.vivienda, summary.presupuesto.m4_vivienda) + Math.max(r.obligaciones, summary.presupuesto.m6_obligaciones);

  // Suscripciones activas: mensuales y anuales por separado (parte de cada uno si es compartida)
  let mensuales = 0, costoMensual = 0, anuales = 0, costoAnual = 0;
  for (const sub of data.subscriptions || []) {
    if (sub.active === false) continue;
    const costo = toBaseCurrency((sub.totalPrice || 0) / Math.max(1, sub.members || 1), sub.moneda || 'COP', data);
    if (sub.billing === 'yearly') { anuales++; costoAnual += costo; }
    else { mensuales++; costoMensual += costo; }
  }

  return {
    periodLabel: label,
    partial,
    diasMes,
    diasTranscurridos: dias,
    ingresos: r.ingresos,
    gastos: r.gastos,
    gastosVariables: r.variables,
    fijosEsperados,
    categorias: getCategorySpendingBetween(data, from, to, true),
    ahorrado: r.ahorrado,
    portafolioTotal: summary.portafolio.totalPortafolio,
    pagosDeudas: r.pagosDeudas,
    cuotasObligaciones: summary.presupuesto.m6_obligaciones,
    deudaPendiente,
    vivienda: r.vivienda,
    viviendaPresupuesto: summary.presupuesto.m4_vivienda,
    suscripciones: { mensuales, costoMensual, anuales, costoAnual },
    promedioDiario,
    promedioDiarioPrevio: prev.variables / prevTo.getDate(),
    proyeccion: partial ? promedioDiario * diasMes : null,
    mayorGasto: r.mayorGasto,
  };
}

/** Un punto del diagnóstico: dato principal, recomendación corta y nivel de alerta. */
export interface Insight {
  key: 'gastos' | 'ritmo' | 'ahorro' | 'deudas' | 'vivienda' | 'suscripciones' | 'mayor';
  title: string;
  value: string;
  text: string;
  /** 0 = excelente … 1 = crítico; null = informativo (sin datos para evaluar). */
  score: number | null;
  tone: 'good' | 'warn' | 'bad' | 'info';
}

/** Nivel 0…1 lineal entre un valor ideal y uno crítico. */
const nivel = (v: number, ideal: number, critico: number) =>
  Math.max(0, Math.min(1, (v - ideal) / (critico - ideal)));
const tono = (score: number | null): Insight['tone'] =>
  score == null ? 'info' : score < 0.34 ? 'good' : score < 0.67 ? 'warn' : 'bad';

/** Diagnóstico del mes como lo haría un asesor financiero. `fmt` da formato a los montos. */
export function buildInsights(a: FinancialAnalysis, fmt: (v: number) => string): Insight[] {
  const pct = (v: number) => `${Math.round(v)}%`;
  const out: Insight[] = [];
  const push = (i: Omit<Insight, 'tone'>) => out.push({ ...i, tone: tono(i.score) });
  const I = a.ingresos;
  const diasRestantes = Math.max(0, a.diasMes - a.diasTranscurridos);

  // 1. Gastos variables (sin vivienda ni obligaciones) frente a lo que queda tras los gastos fijos
  const V = a.gastosVariables;
  const D = I - a.fijosEsperados; // disponible después de los gastos fijos
  if (I <= 0) {
    push({
      key: 'gastos', title: 'Gastos', value: fmt(V), score: null,
      text: V > 0
        ? 'Sin contar vivienda ni obligaciones. Registra lo que entra a tus billeteras para saber si estos gastos son sostenibles.'
        : 'Aún no hay ingresos ni gastos registrados en este mes.',
    });
  } else if (D <= 0) {
    push({
      key: 'gastos', title: 'Gastos', value: fmt(V), score: 1,
      text: `Vivienda y obligaciones (${fmt(a.fijosEsperados)}) ya consumen todo lo que entró; los otros ${fmt(V)} en gastos salen de ahorros o deuda.`,
    });
  } else {
    const p = (V / D) * 100;
    push({
      key: 'gastos', title: 'Gastos', value: pct(p), score: nivel(p, 60, 100),
      text: `Sin vivienda ni obligaciones gastaste ${fmt(V)}, el ${pct(p)} de los ${fmt(D)} que te quedan tras esos gastos fijos. ` + (p <= 60
        ? 'Buen margen para ahorrar.'
        : p <= 85
          ? 'Margen estrecho: cuida los gastos que no sean necesarios.'
          : p <= 100
            ? 'Casi no te queda margen: revisa qué puedes recortar.'
            : `Te pasaste en ${fmt(V - D)}: estás usando ahorros o deuda.`),
    });
  }

  // 2. Ritmo de gasto variable: promedio diario, comparación y margen por día
  if (V > 0) {
    const cambio = a.promedioDiarioPrevio > 0 ? ((a.promedioDiario - a.promedioDiarioPrevio) / a.promedioDiarioPrevio) * 100 : null;
    const comp = cambio == null ? '' : ` (${cambio >= 0 ? '+' : ''}${pct(cambio)} frente al mes previo)`;
    if (a.partial && a.proyeccion != null) {
      const sobre = I > 0 && D > 0 ? (a.proyeccion / D) * 100 : null;
      let text = `Sin gastos fijos, gastas ${fmt(a.promedioDiario)} al día${comp}; cerrarías el mes en ${fmt(a.proyeccion)}.`;
      if (I > 0 && diasRestantes > 0) {
        text += D > V
          ? ` Te quedan ${fmt(D - V)} para ${diasRestantes} días: máximo ${fmt((D - V) / diasRestantes)} al día.`
          : ' Ya usaste lo que quedaba tras los gastos fijos: limita el resto del mes a lo esencial.';
      }
      push({ key: 'ritmo', title: 'Ritmo de gasto', value: `${fmt(a.promedioDiario)}/día`, score: sobre == null ? (I > 0 ? 1 : null) : nivel(sobre, 70, 110), text });
    } else {
      push({
        key: 'ritmo', title: 'Ritmo de gasto', value: `${fmt(a.promedioDiario)}/día`,
        score: cambio == null ? null : nivel(cambio, -10, 25),
        text: `Ese fue tu gasto diario sin vivienda ni obligaciones${comp}. ` + (cambio != null && cambio > 10
          ? 'Viene subiendo: fija ese promedio como tope para el mes siguiente.'
          : 'Úsalo como tope diario para mantener o mejorar el resultado.'),
      });
    }
  }

  // 3. Ahorro e inversión: tasa del mes y colchón de emergencia
  const gastoMensual = a.fijosEsperados + (a.proyeccion ?? V);
  const colchon = gastoMensual > 0 ? a.portafolioTotal / gastoMensual : null;
  const colchonTxt = colchon == null ? ''
    : a.portafolioTotal <= 0 ? ' Aún no tienes un colchón de emergencia (ideal: 3 a 6 meses de gastos).'
    : ` Tus ahorros cubren ${colchon.toFixed(1).replace('.', ',')} meses de gastos (ideal: 3 a 6).`;
  if (I > 0) {
    const tasa = (a.ahorrado / I) * 100;
    const meta = I * 0.2;
    const falta = meta - Math.max(0, a.ahorrado);
    push({
      key: 'ahorro', title: 'Ahorro e inversión', value: pct(Math.max(0, tasa)), score: nivel(-tasa, -20, 0),
      text: `Ahorraste ${fmt(a.ahorrado)} (meta: 20% = ${fmt(meta)}). ` + (tasa >= 20
        ? 'Cumples la meta.'
        : a.partial
          ? `Aparta ${fmt(falta)} más antes de fin de mes.`
          : `Te faltaron ${fmt(falta)}; programa el ahorro apenas recibas tus ingresos.`) + colchonTxt,
    });
  } else if (a.ahorrado !== 0 || a.portafolioTotal > 0) {
    push({
      key: 'ahorro', title: 'Ahorro e inversión', value: fmt(a.ahorrado), score: colchon == null ? null : nivel(-colchon, -6, 0),
      text: `Registra tus ingresos para medir qué parte ahorras.${colchonTxt}`,
    });
  }

  // 4. Deudas y obligaciones
  if (a.deudaPendiente > 0 || a.pagosDeudas > 0 || a.cuotasObligaciones > 0) {
    const carga = I > 0 ? (Math.max(a.cuotasObligaciones, a.pagosDeudas) / I) * 100 : null;
    let text: string;
    let score: number | null;
    if (a.deudaPendiente <= 0) {
      text = `Abonaste ${fmt(a.pagosDeudas)} y no tienes saldos pendientes. Destina ese dinero al ahorro.`;
      score = 0;
    } else if (a.pagosDeudas > 0) {
      const meses = Math.ceil(a.deudaPendiente / a.pagosDeudas);
      text = `Abonaste ${fmt(a.pagosDeudas)} y aún debes ${fmt(a.deudaPendiente)}: terminarías en unos ${meses} ${meses === 1 ? 'mes' : 'meses'} a este ritmo.`;
      score = nivel(meses, 6, 36);
    } else {
      text = `No registraste abonos y debes ${fmt(a.deudaPendiente)}. Prioriza la de mayor interés.`;
      score = 1;
    }
    if (carga != null) {
      text += ` Tus cuotas son el ${pct(carga)} de tus ingresos (sano: hasta 30%).`;
      score = Math.max(score ?? 0, nivel(carga, 20, 40));
    }
    push({ key: 'deudas', title: 'Deudas y obligaciones', value: fmt(a.pagosDeudas), score, text });
  }

  // 5. Vivienda
  const viv = a.vivienda > 0 ? a.vivienda : a.viviendaPresupuesto;
  if (viv > 0) {
    const pv = I > 0 ? (viv / I) * 100 : null;
    const fuente = a.vivienda > 0 ? 'Registraste' : 'Tu presupuesto de vivienda es de';
    push({
      key: 'vivienda', title: 'Vivienda', value: pv == null ? fmt(viv) : pct(pv), score: pv == null ? null : nivel(pv, 25, 45),
      text: `${fuente} ${fmt(viv)}` + (pv == null
        ? '.'
        : `, el ${pct(pv)} de tus ingresos (recomendado: hasta 30%). ` + (pv <= 30
          ? 'Está en un rango sano.'
          : 'Pesa mucho: revisa servicios y administración, o considera un cambio a mediano plazo.')),
    });
  }

  // 6. Suscripciones: las anuales se reparten en 12 meses
  const su = a.suscripciones;
  if (su.mensuales + su.anuales > 0) {
    const equivMes = su.costoMensual + su.costoAnual / 12;
    const ps = I > 0 ? (equivMes / I) * 100 : null;
    const partes = [
      su.mensuales > 0 ? `${su.mensuales} ${su.mensuales === 1 ? 'mensual' : 'mensuales'} (${fmt(su.costoMensual)}/mes)` : '',
      su.anuales > 0 ? `${su.anuales} ${su.anuales === 1 ? 'anual' : 'anuales'} (${fmt(su.costoAnual)}/año)` : '',
    ].filter(Boolean).join(' y ');
    push({
      key: 'suscripciones', title: 'Suscripciones', value: `${fmt(equivMes)}/mes`, score: ps == null ? null : nivel(ps, 2, 8),
      text: `${partes}: equivalen a ${fmt(equivMes)} al mes` + (ps == null ? '' : `, el ${pct(ps)} de tus ingresos`) +
        ` (${fmt(equivMes * 12)} al año). ` + (ps != null && ps > 5
          ? 'Cancela las que no uses cada semana.'
          : su.anuales > 0 ? 'Aparta cada mes la parte de las anuales para que su cobro no te sorprenda.' : 'Revisa cada trimestre que sigas usándolas.'),
    });
  }

  // 7. Peso del gasto más grande (solo si no es esencial: arriendo o mercado son fijos)
  if (a.mayorGasto && !a.mayorGasto.esencial && a.gastos > 0) {
    const pm = (a.mayorGasto.amount / a.gastos) * 100;
    if (pm >= 30) {
      push({
        key: 'mayor', title: 'Gasto concentrado', value: pct(pm), score: nivel(pm, 25, 60),
        text: `"${a.mayorGasto.name}" es el ${pct(pm)} de tus gastos y no es esencial. Antes de una compra así, procura tenerla ahorrada.`,
      });
    }
  }

  return out;
}
