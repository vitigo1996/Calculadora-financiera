// =============================================================
// Análisis de finanzas de un mes calendario (el actual, del día 1 a hoy,
// o el anterior completo), evaluado con el método elegido en Ajustes.
//
// Base: el ingreso mensual de "Yo" configurado en Ajustes (aportante
// principal). En gastos compartidos se usa solo la parte de "Yo".
//
//  - Presupuesto: cumplimiento de las metas del método. Vivienda y
//    obligaciones son necesidades (gasto fijo vital); tarjetas son gustos.
//  - Suscripciones: equivalente mensual (anuales ÷ 12) frente al ingreso base,
//    con rangos sacados de la meta de gustos del método. Solo informativo:
//    ya se pagan con las tarjetas.
//  - Ritmo de gasto: ingresos registrados en el mes frente a todos los gastos
//    registrados (compras con tarjeta por su valor total). No cuentan los
//    pagos a tarjetas (la compra ya está contada) ni las transferencias.
//  - Ahorro e inversión: todo lo que entra al portafolio (transferencias e
//    ingresos) menos lo que sale de él (transferencias y gastos).
//  - Deudas: cuántas obligaciones tienen algún pago registrado en el mes,
//    con la proyección del saldo de cada una según su cuota.
// Montos en la moneda base de la app.
// =============================================================
import { AppFinanceData, BudgetMethodId, ExpenseMovement } from '../models/finance';
import { toBaseCurrency, parsePurchaseDate, calculateAllFinances, calculateSubscriptionMonthlyCost, obligationMonthlyAmount } from './financeCalculations';
import { getCategorySpendingBetween, CategorySpend } from './analyticsService';

export type AnalysisMonth = 'actual' | 'anterior';

const MONTHS = ['Enero', 'Febrero', 'Marzo', 'Abril', 'Mayo', 'Junio', 'Julio', 'Agosto', 'Septiembre', 'Octubre', 'Noviembre', 'Diciembre'];
const MONTHS_SHORT = ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sep', 'oct', 'nov', 'dic'];

// ---------------- Métodos de análisis ----------------

export type Seccion = 'vivienda' | 'obligaciones' | 'tarjetas';

/** Grupo del presupuesto: qué secciones abarca y qué % máximo del ingreso le da el método. */
interface GrupoDef { label: string; secciones: Seccion[]; meta: number }

interface MethodConfig {
  grupos: GrupoDef[];
  ahorro: number;   // % mínimo del ingreso para ahorro
  gustos: number;   // % de gustos del método: referencia para las suscripciones
}

export const BUDGET_METHODS: { id: BudgetMethodId; label: string; desc: string }[] = [
  { id: '50/30/20', label: '50/30/20', desc: '50% necesidades · 30% gustos · 20% ahorro' },
  { id: '60/20/20', label: '60/20/20', desc: '60% necesidades · 20% gustos · 20% ahorro' },
  { id: '80/20', label: '80/20', desc: '20% ahorro primero · 80% libre' },
  { id: '30/30/30/10', label: '30/30/30/10', desc: '30% vivienda · 30% otros fijos · 30% metas · 10% gustos' },
  { id: 'custom', label: 'Personalizado', desc: 'Tú defines necesidades, gustos y ahorro' },
];

export const DEFAULT_CUSTOM_SPLIT = { necesidades: 50, deseos: 30, ahorro: 20 };

/** Metas del método configurado. */
function methodConfig(data: AppFinanceData): { id: BudgetMethodId; cfg: MethodConfig } {
  const id = data.analysisMethod || '50/30/20';
  const clasico = (necesidades: number, gustos: number, ahorro: number): MethodConfig => ({
    grupos: [
      { label: 'Necesidades', secciones: ['vivienda', 'obligaciones'], meta: necesidades },
      { label: 'Gustos', secciones: ['tarjetas'], meta: gustos },
    ],
    ahorro,
    gustos,
  });
  switch (id) {
    case '60/20/20':
      return { id, cfg: clasico(60, 20, 20) };
    case '80/20':
      // Un solo tope para todo el gasto; sin meta de gustos se toma la de 50/30/20 para las suscripciones
      return { id, cfg: { grupos: [{ label: 'Gastos', secciones: ['vivienda', 'obligaciones', 'tarjetas'], meta: 80 }], ahorro: 20, gustos: 30 } };
    case '30/30/30/10':
      return { id, cfg: {
        grupos: [
          { label: 'Vivienda', secciones: ['vivienda'], meta: 30 },
          { label: 'Otros fijos', secciones: ['obligaciones'], meta: 30 },
          { label: 'Gustos', secciones: ['tarjetas'], meta: 10 },
        ],
        ahorro: 30,
        gustos: 10,
      } };
    case 'custom': {
      const c = data.customBudgetSplit || DEFAULT_CUSTOM_SPLIT;
      return { id, cfg: clasico(c.necesidades, c.deseos, c.ahorro) };
    }
    default:
      return { id: '50/30/20', cfg: clasico(50, 30, 20) };
  }
}

// ---------------- Resultado ----------------

export type Status = 'good' | 'warn' | 'bad' | 'info';

interface FinancialAnalysis {
  periodLabel: string;           // Solo el mes: 'Noviembre'
  partial: boolean;              // true si es el mes actual (aún no termina)
  diasMes: number;
  diasTranscurridos: number;
  ingresoBase: number;           // Ingreso mensual de "Yo" (Ajustes)
  categorias: CategorySpend[];   // Gasto por categoría (diapositiva "Gastos del mes")
  metodo: { id: BudgetMethodId; label: string };
  presupuesto: {
    secciones: Record<Seccion, { monto: number; pct: number }>;
    grupos: { label: string; secciones: Seccion[]; pct: number; meta: number; status: Status }[];
    total: number;
    libre: number;
    pct: number;                 // total / ingreso base
    meta: number;                // Suma de las metas de los grupos
    status: Status;              // El peor estado de los grupos
  };
  suscripciones: {
    mensual: number;             // Equivalente mensual (anuales ÷ 12)
    pct: number;
    sano: number;                // % hasta el que es sano
    moderado: number;            // % hasta el que es moderado; más arriba es alto
    status: Status;
    items: { name: string; mensual: number; anual: boolean }[];
  };
  ritmo: {
    ingresos: number;            // Ingresos registrados en el mes
    gastos: number;              // Gastos registrados en el mes (tarjetas por valor total)
    pct: number;                 // gastos / ingresos
    promedioDiario: number;
    proyeccion: number | null;   // Gasto estimado al cierre (solo mes actual)
    ingresosAcum: number[];      // Acumulado por día
    gastosAcum: number[];
    status: Status;
  };
  ahorro: {
    neto: number;
    pct: number;                 // neto / ingreso base
    meta: number;                // % mínimo según el método
    status: Status;
    cuentas: { name: string; neto: number }[];
  };
  deudas: {
    pagadas: number;             // Obligaciones con algún pago registrado en el mes
    total: number;
    pct: number;                 // pagadas / total
    status: Status;
    obligaciones: {
      name: string;
      pagada: boolean;
      saldo: number;             // Saldo pendiente hoy
      cuotasRestantes: number | null;
      fin: string | null;        // Mes estimado en que termina: 'may 2028'
    }[];
  };
}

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

/** Id sin prefijo de deuda/obligación ('o-123' → '123'). */
const rawId = (id?: string) => (id && /^[do]-/.test(id) ? id.slice(2) : id || '');

/** Estado de un valor que no debe superar la meta. */
const statusMax = (pct: number, meta: number): Status => (pct <= meta ? 'good' : pct <= meta * 1.15 ? 'warn' : 'bad');
/** Estado de un valor que debe alcanzar la meta. */
const statusMin = (pct: number, meta: number): Status => (pct >= meta ? 'good' : pct >= meta / 2 ? 'warn' : 'bad');
const PEOR: Status[] = ['bad', 'warn', 'good', 'info'];

/** Analiza el mes indicado (actual o anterior) con el método configurado. */
export function analyzeFinances(data: AppFinanceData, now: Date = new Date(), month: AnalysisMonth = 'actual'): FinancialAnalysis {
  const { from, to, label, partial } = getAnalysisPeriod(now, month);
  const summary = calculateAllFinances(data);
  const base = summary.ingresos.principal;
  const pctOf = (v: number) => (base > 0 ? (v / base) * 100 : 0);
  const toBase = (v: number, m?: 'COP' | 'USD') => toBaseCurrency(v, m, data);

  const diasMes = new Date(from.getFullYear(), from.getMonth() + 1, 0).getDate();
  const dias = partial ? now.getDate() : diasMes;
  const inRange = (d: Date | null) => !!d && !isNaN(d.getTime()) && d >= from && d <= to;
  const dayIdx = (d: Date) => Math.min(dias, Math.max(1, d.getDate())) - 1;

  // ---------- Registro del mes ----------
  const ingresosDia = new Array<number>(dias).fill(0);
  const gastosDia = new Array<number>(dias).fill(0);
  let neto = 0;
  const porCuenta = new Map<string, number>();
  const obligacionesPagadas = new Set<string>();
  const addCuenta = (id: string, v: number) => { neto += v; porCuenta.set(id, (porCuenta.get(id) || 0) + v); };

  for (const mov of data.expenseMovements || []) {
    const d = new Date(mov.date);
    if (!inRange(d)) continue;
    const amount = toBase(mov.amount, mov.moneda);
    if (!(amount > 0)) continue;
    const type = mov.type || 'expense';
    const { src, dst } = kinds(data, mov);

    if (type === 'income') {
      ingresosDia[dayIdx(d)] += amount;
      if (src === 'portfolio') addCuenta(mov.sourceAccountId, amount);
    } else if (type === 'transfer') {
      // Solo cuenta lo que entra o sale del portafolio
      if (src === 'billetera' && dst === 'portfolio') addCuenta(mov.destinationId || '', amount);
      else if (src === 'portfolio' && dst === 'billetera') addCuenta(mov.sourceAccountId, -amount);
    } else {
      if (src === 'portfolio') addCuenta(mov.sourceAccountId, -amount);
      if (mov.destinationType === 'card') continue; // la compra ya está contada
      gastosDia[dayIdx(d)] += amount;
      if (mov.destinationType === 'obligation') obligacionesPagadas.add(rawId(mov.destinationId));
    }
  }

  // Compras con tarjeta (valor total, una sola vez)
  for (const card of data.creditCards || []) {
    for (const p of card.purchases || []) {
      const d = parsePurchaseDate(p.date, p.id);
      if (!d || !inRange(d)) continue;
      const amount = toBase(p.amount, p.moneda || card.moneda);
      if (amount > 0) gastosDia[dayIdx(d)] += amount;
    }
  }

  const acumular = (arr: number[]) => arr.reduce<number[]>((out, v, i) => { out.push((out[i - 1] || 0) + v); return out; }, []);
  const ingresosAcum = acumular(ingresosDia);
  const gastosAcum = acumular(gastosDia);
  const ingresos = ingresosAcum[dias - 1] || 0;
  const gastos = gastosAcum[dias - 1] || 0;
  const promedioDiario = dias > 0 ? gastos / dias : 0;

  // ---------- Presupuesto: cumplimiento de las metas del método ----------
  const { id: methodId, cfg } = methodConfig(data);
  const pres = summary.presupuesto;
  const montos: Record<Seccion, number> = { vivienda: pres.m4_vivienda, obligaciones: pres.m6_obligaciones, tarjetas: pres.m5_tarjetas };
  const secciones = (Object.keys(montos) as Seccion[]).reduce(
    (out, k) => ({ ...out, [k]: { monto: montos[k], pct: pctOf(montos[k]) } }),
    {} as Record<Seccion, { monto: number; pct: number }>
  );
  const grupos = cfg.grupos.map(g => {
    const pct = g.secciones.reduce((s, k) => s + secciones[k].pct, 0);
    return { ...g, pct, status: (base > 0 ? statusMax(pct, g.meta) : 'info') as Status };
  });
  const metaPres = cfg.grupos.reduce((s, g) => s + g.meta, 0);

  // ---------- Suscripciones: sanas hasta 1/6 de la meta de gustos, moderadas hasta 1/3 ----------
  const subItems = (data.subscriptions || []).map(s => {
    const costo = toBase(calculateSubscriptionMonthlyCost(s), s.moneda);
    return { name: s.name, mensual: s.billing === 'yearly' ? costo / 12 : costo, anual: s.billing === 'yearly' };
  });
  const pctSubs = pctOf(summary.suscripciones.totalMonthly);
  const sano = cfg.gustos / 6;
  const moderado = cfg.gustos / 3;

  // ---------- Deudas: obligaciones con algún pago registrado ----------
  const mesActual = now.getFullYear() * 12 + now.getMonth();
  // Obligaciones pagadas en el mes en curso (la proyección parte de hoy, sin importar el mes que se mire)
  const pagadasHoy = new Set<string>();
  for (const mov of data.expenseMovements || []) {
    const d = new Date(mov.date);
    if (mov.destinationType !== 'obligation' || (mov.type || 'expense') !== 'expense') continue;
    if (d.getFullYear() * 12 + d.getMonth() === mesActual && d <= now) pagadasHoy.add(rawId(mov.destinationId));
  }
  const obligaciones = (data.obligations || []).map(o => {
    const cuotaTotal = toBase(obligationMonthlyAmount(o), o.moneda);
    const saldo = toBase(o.totalDebtBalance || 0, o.moneda);
    // El saldo baja con la cuota completa de la obligación
    const cuotasRestantes = saldo > 0 ? (cuotaTotal > 0 ? Math.ceil(saldo / cuotaTotal) : null) : 0;
    let fin: string | null = null;
    if (cuotasRestantes) {
      // Si la cuota de este mes ya se pagó, la siguiente es la del mes que viene
      const ultimo = mesActual + (pagadasHoy.has(o.id) ? 1 : 0) + cuotasRestantes - 1;
      fin = `${MONTHS_SHORT[ultimo % 12]} ${Math.floor(ultimo / 12)}`;
    }
    return { name: o.name, pagada: obligacionesPagadas.has(o.id), saldo, cuotasRestantes, fin };
  });
  const pagadas = obligaciones.filter(o => o.pagada).length;
  const pctDeuda = obligaciones.length > 0 ? (pagadas / obligaciones.length) * 100 : 0;

  const pctRitmo = ingresos > 0 ? (gastos / ingresos) * 100 : 0;
  const pctAhorro = pctOf(neto);
  const nombreCuenta = (id: string) => (data.portfolioItems || []).find(p => p.id === id)?.nombre || 'Portafolio';

  return {
    periodLabel: label,
    partial,
    diasMes,
    diasTranscurridos: dias,
    ingresoBase: base,
    categorias: getCategorySpendingBetween(data, from, to, true),
    metodo: { id: methodId, label: BUDGET_METHODS.find(m => m.id === methodId)?.label || methodId },
    presupuesto: {
      secciones,
      grupos,
      total: pres.m7_totalGastos,
      libre: base - pres.m7_totalGastos,
      pct: pctOf(pres.m7_totalGastos),
      meta: metaPres,
      status: base > 0 ? PEOR.find(s => grupos.some(g => g.status === s)) || 'good' : 'info',
    },
    suscripciones: {
      mensual: summary.suscripciones.totalMonthly,
      pct: pctSubs,
      sano,
      moderado,
      status: base > 0 ? (pctSubs <= sano ? 'good' : pctSubs <= moderado ? 'warn' : 'bad') : 'info',
      items: subItems.sort((a, b) => b.mensual - a.mensual),
    },
    ritmo: {
      ingresos,
      gastos,
      pct: pctRitmo,
      promedioDiario,
      proyeccion: partial ? promedioDiario * diasMes : null,
      ingresosAcum,
      gastosAcum,
      status: ingresos > 0 ? (pctRitmo <= 80 ? 'good' : pctRitmo <= 100 ? 'warn' : 'bad') : gastos > 0 ? 'bad' : 'info',
    },
    ahorro: {
      neto,
      pct: pctAhorro,
      meta: cfg.ahorro,
      status: base > 0 ? statusMin(pctAhorro, cfg.ahorro) : 'info',
      cuentas: Array.from(porCuenta.entries()).map(([id, v]) => ({ name: nombreCuenta(id), neto: v })).sort((a, b) => b.neto - a.neto),
    },
    deudas: {
      pagadas,
      total: obligaciones.length,
      pct: pctDeuda,
      // En el mes en curso una obligación pendiente aún puede pagarse
      status: obligaciones.length === 0 ? 'info' : pctDeuda >= 100 ? 'good' : partial || pctDeuda >= 50 ? 'warn' : 'bad',
      obligaciones,
    },
  };
}
