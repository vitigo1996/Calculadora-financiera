// =============================================================
// Análisis de finanzas de un mes calendario (el actual, del día 1 a hoy,
// o el anterior completo), evaluado con el método elegido en Ajustes.
//
// Base: el ingreso mensual de "Yo" configurado en Ajustes (aportante
// principal). En gastos compartidos se usa solo la parte de "Yo".
//
//  - Presupuesto: cumplimiento de los límites del método. Vivienda y
//    obligaciones son gastos fijos; tarjetas, gastos variables (en
//    30/30/30/10: vivienda = necesidades, obligaciones = gastos fijos).
//  - Suscripciones: equivalente mensual (anuales ÷ 12) frente al ingreso base,
//    con rangos sacados del límite de gastos variables del método. Solo
//    informativo: ya se pagan con las tarjetas.
//  - Ritmo de gasto: ingresos registrados en el mes frente a todos los gastos
//    registrados (compras con tarjeta por su valor total). No cuentan los
//    pagos a tarjetas (la compra ya está contada) ni las transferencias.
//  - Ahorro e inversión: todo lo que entra al portafolio (transferencias e
//    ingresos) menos lo que sale de él (transferencias y gastos).
//  - Deudas: cuántas deudas por pagar (sección Deudas) tienen algún pago
//    registrado en el mes, con la proyección de su saldo según lo que se abona.
// Montos en la moneda base de la app.
// =============================================================
import { AppFinanceData, BudgetMethodId, ExpenseMovement } from '../models/finance';
import { toBaseCurrency, parsePurchaseDate, calculateAllFinances, calculateSubscriptionMonthlyCost } from './financeCalculations';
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
  ahorro: number;     // % mínimo del ingreso para ahorro
  variables: number;  // % de gastos variables del método: referencia para las suscripciones
}

export const BUDGET_METHODS: { id: BudgetMethodId; label: string; desc: string }[] = [
  { id: '50/30/20', label: '50/30/20', desc: '50% gastos fijos · 30% gastos variables · 20% ahorro' },
  { id: '80/20', label: '80/20', desc: '80% gastos · 20% ahorro' },
  { id: '30/30/30/10', label: '30/30/30/10', desc: '30% necesidades · 30% gastos fijos · 30% ahorro · 10% gastos variables' },
  { id: 'custom', label: 'Personalizado', desc: 'Tú defines gastos fijos, gastos variables y ahorro' },
];

export const DEFAULT_CUSTOM_SPLIT = { necesidades: 50, deseos: 30, ahorro: 20 };

/** Metas del método configurado. */
function methodConfig(data: AppFinanceData): { id: BudgetMethodId; cfg: MethodConfig } {
  const id = data.analysisMethod || '50/30/20';
  const clasico = (fijos: number, variables: number, ahorro: number): MethodConfig => ({
    grupos: [
      { label: 'Gastos fijos', secciones: ['vivienda', 'obligaciones'], meta: fijos },
      { label: 'Gastos variables', secciones: ['tarjetas'], meta: variables },
    ],
    ahorro,
    variables,
  });
  switch (id) {
    case '80/20':
      // Un solo tope para todo el gasto; sin límite de variables se toma el de 50/30/20 para las suscripciones
      return { id, cfg: { grupos: [{ label: 'Gastos', secciones: ['vivienda', 'obligaciones', 'tarjetas'], meta: 80 }], ahorro: 20, variables: 30 } };
    case '30/30/30/10':
      return { id, cfg: {
        grupos: [
          { label: 'Necesidades', secciones: ['vivienda'], meta: 30 },
          { label: 'Gastos fijos', secciones: ['obligaciones'], meta: 30 },
          { label: 'Gastos variables', secciones: ['tarjetas'], meta: 10 },
        ],
        ahorro: 30,
        variables: 10,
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
  metodo: { id: BudgetMethodId; label: string; variables: number };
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
    sano: number;                // % hasta el que es sano (1/6 del límite de gastos variables)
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
    pagadas: number;             // Deudas con algún pago registrado en el mes
    total: number;
    pct: number;                 // pagadas / total
    items: {
      name: string;
      pagada: boolean;
      saldo: number;             // Saldo pendiente hoy
      pagadoMes: number;         // Abonado en el mes analizado
      abono: number;             // Último mes con abonos: lo que se abonó
      cuotasRestantes: number | null; // Meses que faltan a ese ritmo (null sin abonos)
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
  // Presupuesto real: vivienda si coincide por nombre o categoría con un gasto de Vivienda,
  // obligaciones si es un pago a deudas/obligaciones y el resto va a gastos variables.
  const norm = (t?: string) => (t || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').trim().toLowerCase();
  const viviendaNombres = new Set((data.housingExpenses || []).map(h => norm(h.name)).filter(Boolean));
  const viviendaIconos = new Set((data.housingExpenses || []).map(h => h.icon).filter((i): i is string => !!i && i !== 'otros'));
  const esVivienda = (nombre?: string, icon?: string) => viviendaNombres.has(norm(nombre)) || (!!icon && viviendaIconos.has(icon));
  const montos: Record<Seccion, number> = { vivienda: 0, obligaciones: 0, tarjetas: 0 };
  const ingresosDia = new Array<number>(dias).fill(0);
  const gastosDia = new Array<number>(dias).fill(0);
  let neto = 0;
  const porCuenta = new Map<string, number>();
  const deudasPagadas = new Set<string>();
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
      if (mov.destinationType === 'deuda') deudasPagadas.add(rawId(mov.destinationId));
      const seccion: Seccion = esVivienda(mov.name, mov.icon) ? 'vivienda'
        : mov.destinationType === 'deuda' || mov.destinationType === 'obligation' ? 'obligaciones' : 'tarjetas';
      montos[seccion] += amount;
    }
  }

  // Compras con tarjeta (valor total, una sola vez)
  for (const card of data.creditCards || []) {
    for (const p of card.purchases || []) {
      const d = parsePurchaseDate(p.date, p.id);
      if (!d || !inRange(d)) continue;
      const amount = toBase(p.amount, p.moneda || card.moneda);
      if (!(amount > 0)) continue;
      gastosDia[dayIdx(d)] += amount;
      montos[esVivienda(p.concept, p.icon) ? 'vivienda' : 'tarjetas'] += amount;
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
  const totalPres = montos.vivienda + montos.obligaciones + montos.tarjetas;
  const secciones = (Object.keys(montos) as Seccion[]).reduce(
    (out, k) => ({ ...out, [k]: { monto: montos[k], pct: pctOf(montos[k]) } }),
    {} as Record<Seccion, { monto: number; pct: number }>
  );
  const grupos = cfg.grupos.map(g => {
    const pct = g.secciones.reduce((s, k) => s + secciones[k].pct, 0);
    return { ...g, pct, status: (base > 0 ? statusMax(pct, g.meta) : 'info') as Status };
  });
  const metaPres = cfg.grupos.reduce((s, g) => s + g.meta, 0);

  // ---------- Suscripciones: sanas hasta 1/6 del límite de variables, moderadas hasta 1/3 ----------
  const subItems = (data.subscriptions || []).map(s => {
    const costo = toBase(calculateSubscriptionMonthlyCost(s), s.moneda);
    return { name: s.name, mensual: s.billing === 'yearly' ? costo / 12 : costo, anual: s.billing === 'yearly' };
  });
  const pctSubs = pctOf(summary.suscripciones.totalMonthly);
  const sano = cfg.variables / 6;
  const moderado = cfg.variables / 3;

  // ---------- Deudas por pagar: pagadas si tienen algún abono registrado en el mes ----------
  const mesActual = now.getFullYear() * 12 + now.getMonth();
  // Abonos por deuda y mes (hasta hoy): la proyección parte de hoy, sin importar el mes que se mire
  const abonos = new Map<string, Map<number, number>>();
  for (const mov of data.expenseMovements || []) {
    const d = new Date(mov.date);
    if (mov.destinationType !== 'deuda' || (mov.type || 'expense') !== 'expense' || isNaN(d.getTime()) || d > now) continue;
    const id = rawId(mov.destinationId);
    const m = d.getFullYear() * 12 + d.getMonth();
    const porMes = abonos.get(id) || new Map<number, number>();
    porMes.set(m, (porMes.get(m) || 0) + toBase(mov.amount, mov.moneda));
    abonos.set(id, porMes);
  }
  const items = (data.deudaItems || []).filter(d => d.tipo === 'por_pagar').map(d => {
    const saldo = toBase(d.monto || 0, d.moneda);
    const porMes = abonos.get(d.id);
    const ultimoMes = porMes ? Math.max(...porMes.keys()) : null;
    const abono = ultimoMes != null ? porMes!.get(ultimoMes) || 0 : 0;
    // Al ritmo del último mes con abonos; si este mes ya se abonó, el siguiente es el del mes que viene
    const cuotasRestantes = saldo <= 0 ? 0 : abono > 0 ? Math.ceil(saldo / abono) : null;
    let fin: string | null = null;
    if (cuotasRestantes) {
      const ultimo = mesActual + (ultimoMes === mesActual ? 1 : 0) + cuotasRestantes - 1;
      fin = `${MONTHS_SHORT[ultimo % 12]} ${Math.floor(ultimo / 12)}`;
    }
    const pagadoMes = porMes?.get(from.getFullYear() * 12 + from.getMonth()) || 0;
    return { name: d.nombre, pagada: deudasPagadas.has(d.id), saldo, pagadoMes, abono, cuotasRestantes, fin };
  });
  const pagadas = items.filter(i => i.pagada).length;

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
    metodo: { id: methodId, label: BUDGET_METHODS.find(m => m.id === methodId)?.label || methodId, variables: cfg.variables },
    presupuesto: {
      secciones,
      grupos,
      total: totalPres,
      libre: base - totalPres,
      pct: pctOf(totalPres),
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
      total: items.length,
      pct: items.length > 0 ? (pagadas / items.length) * 100 : 0,
      items,
    },
  };
}
