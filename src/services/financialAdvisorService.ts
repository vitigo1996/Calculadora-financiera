// =============================================================
// Análisis de finanzas de un mes calendario (el actual, del día 1 a hoy,
// o el anterior completo), evaluado con el método elegido en Ajustes.
//
// Base: el ingreso mensual de "Yo" configurado en Ajustes (aportante
// principal). En gastos compartidos se usa solo la parte de "Yo".
//
//  - Presupuesto: vivienda + obligaciones + tarjetas (pago del mes) frente al ingreso base.
//  - Suscripciones: equivalente mensual (anuales ÷ 12) frente al ingreso base.
//    Solo informativo: ya se pagan con las tarjetas.
//  - Ritmo de gasto: ingresos registrados en el mes frente a todos los gastos
//    registrados (compras con tarjeta por su valor total). No cuentan los
//    pagos a tarjetas (la compra ya está contada) ni las transferencias.
//  - Ahorro e inversión: todo lo que entra al portafolio (transferencias e
//    ingresos) menos lo que sale de él (transferencias y gastos).
//  - Deudas: pagos registrados a obligaciones frente a su cuota mensual,
//    con la proyección del saldo de cada obligación según su cuota.
// Montos en la moneda base de la app.
// =============================================================
import { AppFinanceData, BudgetMethodId, ExpenseMovement } from '../models/finance';
import { toBaseCurrency, parsePurchaseDate, calculateAllFinances, calculateCardPaymentDue, calculateSubscriptionMonthlyCost, obligationMonthlyAmount } from './financeCalculations';
import { getCategorySpendingBetween, CategorySpend } from './analyticsService';
import { normalizeIconId } from '../components/ui/IconPicker';

export type AnalysisMonth = 'actual' | 'anterior';

const MONTHS = ['Enero', 'Febrero', 'Marzo', 'Abril', 'Mayo', 'Junio', 'Julio', 'Agosto', 'Septiembre', 'Octubre', 'Noviembre', 'Diciembre'];
const MONTHS_SHORT = ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sep', 'oct', 'nov', 'dic'];

/** Categorías de vivienda: sus gastos ya están en el presupuesto (no son deseos). */
const VIVIENDA = new Set(['arriendo', 'hipoteca', 'administracion', 'servicios', 'internet']);

// ---------------- Métodos de análisis ----------------

/** Grupo de un método: qué parte del ingreso base le corresponde. */
type BucketKey = 'necesidades' | 'deseos' | 'ahorro' | 'gastos' | 'vivienda' | 'fijos' | 'metas';
interface BucketDef {
  key: BucketKey;
  label: string;
  meta: number;          // % del ingreso base
  tipo: 'max' | 'min';   // max: no superar; min: alcanzar al menos
}

export const BUDGET_METHODS: { id: BudgetMethodId; label: string; desc: string }[] = [
  { id: '50/30/20', label: '50/30/20', desc: '50% necesidades · 30% deseos · 20% ahorro' },
  { id: '60/20/20', label: '60/20/20', desc: '60% necesidades · 20% deseos · 20% ahorro' },
  { id: '80/20', label: '80/20', desc: '20% ahorro primero · 80% libre' },
  { id: '30/30/30/10', label: '30/30/30/10', desc: '30% vivienda · 30% otros fijos · 30% metas · 10% deseos' },
  { id: 'custom', label: 'Personalizado', desc: 'Tú defines necesidades, deseos y ahorro' },
];

export const DEFAULT_CUSTOM_SPLIT = { necesidades: 50, deseos: 30, ahorro: 20 };

/** Grupos del método configurado. */
function methodBuckets(data: AppFinanceData): { id: BudgetMethodId; buckets: BucketDef[] } {
  const id = data.analysisMethod || '50/30/20';
  switch (id) {
    case '60/20/20':
      return { id, buckets: [
        { key: 'necesidades', label: 'Necesidades', meta: 60, tipo: 'max' },
        { key: 'deseos', label: 'Deseos', meta: 20, tipo: 'max' },
        { key: 'ahorro', label: 'Ahorro', meta: 20, tipo: 'min' },
      ] };
    case '80/20':
      return { id, buckets: [
        { key: 'gastos', label: 'Gastos', meta: 80, tipo: 'max' },
        { key: 'ahorro', label: 'Ahorro', meta: 20, tipo: 'min' },
      ] };
    case '30/30/30/10':
      return { id, buckets: [
        { key: 'vivienda', label: 'Vivienda', meta: 30, tipo: 'max' },
        { key: 'fijos', label: 'Otros fijos', meta: 30, tipo: 'max' },
        { key: 'metas', label: 'Metas', meta: 30, tipo: 'min' },
        { key: 'deseos', label: 'Deseos', meta: 10, tipo: 'max' },
      ] };
    case 'custom': {
      const c = data.customBudgetSplit || DEFAULT_CUSTOM_SPLIT;
      return { id, buckets: [
        { key: 'necesidades', label: 'Necesidades', meta: c.necesidades, tipo: 'max' },
        { key: 'deseos', label: 'Deseos', meta: c.deseos, tipo: 'max' },
        { key: 'ahorro', label: 'Ahorro', meta: c.ahorro, tipo: 'min' },
      ] };
    }
    default:
      return { id: '50/30/20', buckets: [
        { key: 'necesidades', label: 'Necesidades', meta: 50, tipo: 'max' },
        { key: 'deseos', label: 'Deseos', meta: 30, tipo: 'max' },
        { key: 'ahorro', label: 'Ahorro', meta: 20, tipo: 'min' },
      ] };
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
  metodo: {
    id: BudgetMethodId;
    label: string;
    grupos: { key: BucketKey; label: string; meta: number; tipo: 'max' | 'min'; valor: number; pct: number; status: Status }[];
  };
  presupuesto: {
    vivienda: number;
    obligaciones: number;
    tarjetas: number;
    total: number;
    libre: number;
    pct: number;                 // total / ingreso base
    meta: number;                // % máximo según el método
    status: Status;
    items: { seccion: 'vivienda' | 'obligaciones' | 'tarjetas'; name: string; amount: number }[];
  };
  suscripciones: {
    mensual: number;             // Equivalente mensual (anuales ÷ 12)
    pct: number;
    mensuales: number;
    anuales: number;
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
    aportes: number;
    retiros: number;
    neto: number;
    pct: number;                 // neto / ingreso base
    meta: number;                // % mínimo según el método
    status: Status;
    cuentas: { name: string; neto: number }[];
  };
  deudas: {
    pagado: number;              // Pagos registrados a obligaciones en el mes
    cuota: number;               // Cuota mensual (parte de "Yo")
    pct: number;
    status: Status;
    obligaciones: {
      name: string;
      pagado: number;
      cuota: number;             // Parte de "Yo"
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

/** Analiza el mes indicado (actual o anterior) con el método configurado. */
export function analyzeFinances(data: AppFinanceData, now: Date = new Date(), month: AnalysisMonth = 'actual'): FinancialAnalysis {
  const { from, to, label, partial } = getAnalysisPeriod(now, month);
  const summary = calculateAllFinances(data);
  const base = summary.ingresos.principal;
  const pctOf = (v: number) => (base > 0 ? (v / base) * 100 : 0);
  const toBase = (v: number, m?: 'COP' | 'USD') => toBaseCurrency(v, m, data);
  const myShare = (amount: number, shared?: boolean) =>
    shared !== false && summary.ingresos.isShared ? amount * summary.ingresos.ratioYo : amount;

  const diasMes = new Date(from.getFullYear(), from.getMonth() + 1, 0).getDate();
  const dias = partial ? now.getDate() : diasMes;
  const inRange = (d: Date | null) => !!d && !isNaN(d.getTime()) && d >= from && d <= to;
  const dayIdx = (d: Date) => Math.min(dias, Math.max(1, d.getDate())) - 1;

  // ---------- Registro del mes ----------
  const ingresosDia = new Array<number>(dias).fill(0);
  const gastosDia = new Array<number>(dias).fill(0);
  let aportes = 0, retiros = 0, deseos = 0, abonosDeudas = 0;
  const porCuenta = new Map<string, number>();
  const pagosObligacion = new Map<string, number>();
  const deudasPorPagar = new Set((data.deudaItems || []).filter(d => d.tipo === 'por_pagar').map(d => d.id));
  const addCuenta = (id: string, v: number) => porCuenta.set(id, (porCuenta.get(id) || 0) + v);

  for (const mov of data.expenseMovements || []) {
    const d = new Date(mov.date);
    if (!inRange(d)) continue;
    const amount = toBase(mov.amount, mov.moneda);
    if (!(amount > 0)) continue;
    const type = mov.type || 'expense';
    const { src, dst } = kinds(data, mov);

    if (type === 'income') {
      ingresosDia[dayIdx(d)] += amount;
      if (src === 'portfolio') { aportes += amount; addCuenta(mov.sourceAccountId, amount); }
    } else if (type === 'transfer') {
      // Solo cuenta lo que entra o sale del portafolio
      if (src === 'billetera' && dst === 'portfolio') { aportes += amount; addCuenta(mov.destinationId || '', amount); }
      else if (src === 'portfolio' && dst === 'billetera') { retiros += amount; addCuenta(mov.sourceAccountId, -amount); }
    } else {
      if (src === 'portfolio') { retiros += amount; addCuenta(mov.sourceAccountId, -amount); }
      if (mov.destinationType === 'card') continue; // la compra ya está contada
      gastosDia[dayIdx(d)] += amount;
      if (mov.destinationType === 'obligation') {
        const id = rawId(mov.destinationId);
        pagosObligacion.set(id, (pagosObligacion.get(id) || 0) + amount);
      } else if (mov.destinationType === 'deuda') {
        if (deudasPorPagar.has(rawId(mov.destinationId))) abonosDeudas += amount;
      } else if (src === 'billetera' && !VIVIENDA.has(normalizeIconId(mov.icon))) {
        deseos += amount; // gasto variable: no está en el presupuesto
      }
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

  // ---------- Presupuesto ----------
  const pres = summary.presupuesto;
  const items: FinancialAnalysis['presupuesto']['items'] = [
    ...(data.housingExpenses || []).map(h => ({ seccion: 'vivienda' as const, name: h.name, amount: myShare(toBase(h.totalAmount || 0, h.moneda), h.isShared) })),
    ...(data.obligations || []).map(o => ({ seccion: 'obligaciones' as const, name: o.name, amount: myShare(toBase(obligationMonthlyAmount(o), o.moneda), o.isShared) })),
    ...(data.creditCards || []).map(c => ({ seccion: 'tarjetas' as const, name: c.name, amount: toBase(calculateCardPaymentDue(c) || 0, c.moneda) })),
  ].filter(i => i.amount > 0);

  // ---------- Método ----------
  const neto = aportes - retiros;
  const valores: Record<BucketKey, number> = {
    necesidades: pres.m7_totalGastos,
    deseos,
    ahorro: neto,
    gastos: pres.m7_totalGastos + deseos,
    vivienda: pres.m4_vivienda,
    fijos: pres.m6_obligaciones + pres.m5_tarjetas,
    metas: neto + abonosDeudas,
  };
  const { id: methodId, buckets } = methodBuckets(data);
  const grupos = buckets.map(b => {
    const pct = pctOf(valores[b.key]);
    const status: Status = base > 0 ? (b.tipo === 'max' ? statusMax(pct, b.meta) : statusMin(pct, b.meta)) : 'info';
    return { ...b, valor: valores[b.key], pct, status };
  });
  // Tope del presupuesto según el método (en 30/30/30/10: vivienda + otros fijos)
  const metaGasto = methodId === '30/30/30/10' ? 60 : buckets.find(b => b.key === 'necesidades' || b.key === 'gastos')?.meta ?? 50;
  const metaAhorro = buckets.find(b => b.key === 'ahorro' || b.key === 'metas')?.meta ?? 20;

  // ---------- Suscripciones (equivalente mensual de la parte de cada uno) ----------
  const subItems = (data.subscriptions || []).map(s => {
    const costo = toBase(calculateSubscriptionMonthlyCost(s), s.moneda);
    return { name: s.name, mensual: s.billing === 'yearly' ? costo / 12 : costo, anual: s.billing === 'yearly' };
  });

  // ---------- Deudas: obligaciones ----------
  const mesActual = now.getFullYear() * 12 + now.getMonth();
  // Pagos a obligaciones del mes en curso (la proyección parte de hoy, sin importar el mes que se mire)
  const pagosHoy = new Map<string, number>();
  for (const mov of data.expenseMovements || []) {
    const d = new Date(mov.date);
    if (mov.destinationType !== 'obligation' || (mov.type || 'expense') !== 'expense') continue;
    if (d.getFullYear() * 12 + d.getMonth() !== mesActual || d > now) continue;
    const id = rawId(mov.destinationId);
    pagosHoy.set(id, (pagosHoy.get(id) || 0) + toBase(mov.amount, mov.moneda));
  }
  const obligaciones = (data.obligations || []).map(o => {
    const cuotaTotal = toBase(obligationMonthlyAmount(o), o.moneda);
    const cuota = myShare(cuotaTotal, o.isShared);
    const pagado = pagosObligacion.get(o.id) || 0;
    const saldo = toBase(o.totalDebtBalance || 0, o.moneda);
    // El saldo baja con la cuota completa de la obligación
    const cuotasRestantes = saldo > 0 ? (cuotaTotal > 0 ? Math.ceil(saldo / cuotaTotal) : null) : 0;
    let fin: string | null = null;
    if (cuotasRestantes) {
      // Si la cuota de este mes ya se pagó, la siguiente es la del mes que viene
      const yaPagoEsteMes = cuota > 0 && (pagosHoy.get(o.id) || 0) >= cuota;
      const ultimo = mesActual + (yaPagoEsteMes ? 1 : 0) + cuotasRestantes - 1;
      fin = `${MONTHS_SHORT[ultimo % 12]} ${Math.floor(ultimo / 12)}`;
    }
    return { name: o.name, pagado, cuota, saldo, cuotasRestantes, fin };
  });
  const pagado = obligaciones.reduce((s, o) => s + o.pagado, 0);
  const cuota = obligaciones.reduce((s, o) => s + o.cuota, 0);
  const pctDeuda = cuota > 0 ? (pagado / cuota) * 100 : 0;

  const pctRitmo = ingresos > 0 ? (gastos / ingresos) * 100 : 0;
  const pctPres = pctOf(pres.m7_totalGastos);
  const pctAhorro = pctOf(neto);
  const nombreCuenta = (id: string) => (data.portfolioItems || []).find(p => p.id === id)?.nombre || 'Portafolio';

  return {
    periodLabel: label,
    partial,
    diasMes,
    diasTranscurridos: dias,
    ingresoBase: base,
    categorias: getCategorySpendingBetween(data, from, to, true),
    metodo: { id: methodId, label: BUDGET_METHODS.find(m => m.id === methodId)?.label || methodId, grupos },
    presupuesto: {
      vivienda: pres.m4_vivienda,
      obligaciones: pres.m6_obligaciones,
      tarjetas: pres.m5_tarjetas,
      total: pres.m7_totalGastos,
      libre: base - pres.m7_totalGastos,
      pct: pctPres,
      meta: metaGasto,
      status: base > 0 ? statusMax(pctPres, metaGasto) : 'info',
      items,
    },
    suscripciones: {
      mensual: summary.suscripciones.totalMonthly,
      pct: pctOf(summary.suscripciones.totalMonthly),
      mensuales: subItems.filter(s => !s.anual).length,
      anuales: subItems.filter(s => s.anual).length,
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
      aportes,
      retiros,
      neto,
      pct: pctAhorro,
      meta: metaAhorro,
      status: base > 0 ? statusMin(pctAhorro, metaAhorro) : 'info',
      cuentas: Array.from(porCuenta.entries()).map(([id, v]) => ({ name: nombreCuenta(id), neto: v })).sort((a, b) => b.neto - a.neto),
    },
    deudas: {
      pagado,
      cuota,
      pct: pctDeuda,
      // En el mes en curso una cuota pendiente aún puede pagarse
      status: cuota <= 0 ? 'info' : pctDeuda >= 100 ? 'good' : partial || pctDeuda >= 50 ? 'warn' : 'bad',
      obligaciones,
    },
  };
}
