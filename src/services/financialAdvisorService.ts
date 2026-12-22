// =============================================================
// Análisis de finanzas de un mes calendario (el actual, del día 1 a hoy,
// o el anterior completo), solo con lo registrado en la app.
//
// Base de los porcentajes: los ingresos registrados en el mes.
//
//  - Presupuesto (método 50/30/20) frente a los ingresos del mes:
//    · Necesidades y gastos fijos (50%): lo que coincide por nombre con un gasto
//      de Vivienda o de Obligaciones, y los pagos a deudas y obligaciones.
//    · Gastos variables (30%): el resto de gastos (cuentas y compras con tarjeta).
//    · Ahorro e inversión (20%): lo que quedó en el portafolio en el mes.
//    No cuentan los pagos a tarjetas (la compra ya está contada) ni las transferencias.
//  - Ritmo de gasto: ingresos registrados en el mes frente a todos los gastos
//    registrados (compras con tarjeta por su valor total). No cuentan los
//    pagos a tarjetas ni las transferencias.
//  - Ahorro e inversión: todo lo que entra al portafolio (transferencias e
//    ingresos) menos lo que sale de él. Meta: 20% de los ingresos del mes.
//  - Deudas: cuántas deudas por pagar (sección Deudas) tienen algún pago
//    registrado en el mes, con la proyección de su saldo al ritmo del abono del mes.
//  - Portafolio: saldo por tipo de activo (ahorro, inversión, fondo de emergencia)
//    y cuántos meses del presupuesto mensual cubre el fondo de emergencia (meta: 6).
// Montos en la moneda base de la app.
// =============================================================
import { AppFinanceData, ExpenseMovement } from '../models/finance';
import { toBaseCurrency, parsePurchaseDate, calculateAllFinances } from './financeCalculations';
import { getCategorySpendingBetween, CategorySpend } from './analyticsService';

export type AnalysisMonth = 'actual' | 'anterior';

const MONTHS = ['Enero', 'Febrero', 'Marzo', 'Abril', 'Mayo', 'Junio', 'Julio', 'Agosto', 'Septiembre', 'Octubre', 'Noviembre', 'Diciembre'];
const MONTHS_SHORT = ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sep', 'oct', 'nov', 'dic'];

// ---------------- Grupos de gasto ----------------

/** fijos = necesidades y gastos fijos, variables = gastos variables, ahorro = ahorro e inversión */
export type Seccion = 'fijos' | 'variables' | 'ahorro';

/** Método 50/30/20: parte de los ingresos del mes para cada grupo */
const METAS: Record<Seccion, number> = { fijos: 50, variables: 30, ahorro: 20 };
const META_AHORRO = METAS.ahorro;

/** Meses del presupuesto mensual que debe cubrir el fondo de emergencia */
const META_EMERGENCIA = 6;

// ---------------- Resultado ----------------

export type Status = 'good' | 'warn' | 'bad' | 'info';

interface FinancialAnalysis {
  periodLabel: string;           // Solo el mes: 'Noviembre'
  partial: boolean;              // true si es el mes actual (aún no termina)
  diasMes: number;
  diasTranscurridos: number;
  ingresoBase: number;           // Ingresos registrados en el mes (base de los porcentajes)
  categorias: CategorySpend[];   // Gasto por categoría (diapositiva "Gastos del mes")
  presupuesto: {
    secciones: Record<Seccion, { monto: number; pct: number; meta: number; status: Status }>; // pct: parte de los ingresos del mes
    total: number;               // Suma de los tres grupos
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
    meta: number;                // Meta fija de referencia (% del ingreso)
    status: Status;
    cuentas: { name: string; neto: number }[];
    entradas: number;            // Transferido desde las cuentas al portafolio
    salidas: number;             // Transferido del portafolio a las cuentas
    rendimientos: number;        // Ingresos con destino a un activo
    gastos: number;              // Gastos pagados desde un activo
  };
  portafolio: {
    total: number;
    porTipo: Record<'ahorro' | 'inversion' | 'emergencia', number>;
    presupuestoMensual: number;  // Total mensual de Presupuesto (Vivienda + Obligaciones + tarjetas)
    metaEmergencia: number;      // Meses que debe cubrir el fondo de emergencia
    mesesCubiertos: number | null; // Meses que cubre el fondo (null sin presupuesto)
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
      cuotasRestantes: number | null; // Meses que faltan al ritmo del abono del mes (null sin abono)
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

/** Estado de un valor que debe alcanzar la meta. */
const statusMin = (pct: number, meta: number): Status => (pct >= meta ? 'good' : pct >= meta / 2 ? 'warn' : 'bad');

/** Analiza el mes indicado (actual o anterior) con lo registrado. */
export function analyzeFinances(data: AppFinanceData, now: Date = new Date(), month: AnalysisMonth = 'actual'): FinancialAnalysis {
  const { from, to, label, partial } = getAnalysisPeriod(now, month);
  const toBase = (v: number, m?: 'COP' | 'USD') => toBaseCurrency(v, m, data);

  const diasMes = new Date(from.getFullYear(), from.getMonth() + 1, 0).getDate();
  const dias = partial ? now.getDate() : diasMes;
  const inRange = (d: Date | null) => !!d && !isNaN(d.getTime()) && d >= from && d <= to;
  const dayIdx = (d: Date) => Math.min(dias, Math.max(1, d.getDate())) - 1;

  // ---------- Registro del mes ----------
  // Necesidades y gastos fijos: coincide por nombre con un gasto de Vivienda u Obligaciones,
  // o es un pago a deudas/obligaciones; el resto va a gastos variables.
  const norm = (t?: string) => (t || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').trim().toLowerCase();
  const fijosNombres = new Set([...(data.housingExpenses || []), ...(data.obligations || [])].map(h => norm(h.name)).filter(Boolean));
  const esFijo = (nombre?: string) => fijosNombres.has(norm(nombre));
  const montos: Record<Seccion, number> = { fijos: 0, variables: 0, ahorro: 0 };
  const ingresosDia = new Array<number>(dias).fill(0);
  const gastosDia = new Array<number>(dias).fill(0);
  let neto = 0;
  const porCuenta = new Map<string, number>();
  const deudasPagadas = new Set<string>();
  const addCuenta = (id: string, v: number) => { neto += v; porCuenta.set(id, (porCuenta.get(id) || 0) + v); };
  const mov = { entradas: 0, salidas: 0, rendimientos: 0, gastos: 0 };

  for (const m of data.expenseMovements || []) {
    const d = new Date(m.date);
    if (!inRange(d)) continue;
    const amount = toBase(m.amount, m.moneda);
    if (!(amount > 0)) continue;
    const type = m.type || 'expense';
    const { src, dst } = kinds(data, m);

    if (type === 'income') {
      ingresosDia[dayIdx(d)] += amount;
      if (src === 'portfolio') { addCuenta(m.sourceAccountId, amount); mov.rendimientos += amount; }
    } else if (type === 'transfer') {
      // Solo cuenta lo que entra o sale del portafolio
      if (src === 'billetera' && dst === 'portfolio') { addCuenta(m.destinationId || '', amount); mov.entradas += amount; }
      else if (src === 'portfolio' && dst === 'billetera') { addCuenta(m.sourceAccountId, -amount); mov.salidas += amount; }
    } else {
      if (src === 'portfolio') { addCuenta(m.sourceAccountId, -amount); mov.gastos += amount; }
      if (m.destinationType === 'card') continue; // la compra ya está contada
      gastosDia[dayIdx(d)] += amount;
      if (m.destinationType === 'deuda') deudasPagadas.add(rawId(m.destinationId));
      const fijo = esFijo(m.name) || m.destinationType === 'deuda' || m.destinationType === 'obligation';
      montos[fijo ? 'fijos' : 'variables'] += amount;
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
      montos[esFijo(p.concept) ? 'fijos' : 'variables'] += amount;
    }
  }

  const acumular = (arr: number[]) => arr.reduce<number[]>((out, v, i) => { out.push((out[i - 1] || 0) + v); return out; }, []);
  const ingresosAcum = acumular(ingresosDia);
  const gastosAcum = acumular(gastosDia);
  const ingresos = ingresosAcum[dias - 1] || 0;
  const gastos = gastosAcum[dias - 1] || 0;
  const promedioDiario = dias > 0 ? gastos / dias : 0;
  const base = ingresos;
  const pctOf = (v: number) => (base > 0 ? (v / base) * 100 : 0);

  // ---------- Presupuesto 50/30/20: parte de los ingresos del mes en cada grupo ----------
  montos.ahorro = Math.max(0, neto);
  const totalPres = montos.fijos + montos.variables + montos.ahorro;
  const secciones = (Object.keys(montos) as Seccion[]).reduce((out, k) => {
    const pct = pctOf(montos[k]);
    // Gastos: bien si no pasan su parte; ahorro: bien si llega a su parte
    const status: Status = base <= 0 ? (k === 'ahorro' || montos[k] <= 0 ? 'info' : 'bad')
      : k === 'ahorro' ? statusMin(pct, METAS[k])
      : pct <= METAS[k] ? 'good' : pct <= METAS[k] * 1.2 ? 'warn' : 'bad';
    return { ...out, [k]: { monto: montos[k], pct, meta: METAS[k], status } };
  }, {} as Record<Seccion, { monto: number; pct: number; meta: number; status: Status }>);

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
    const pagadoMes = porMes?.get(from.getFullYear() * 12 + from.getMonth()) || 0;
    // Al ritmo del abono del mes analizado; si este mes ya se abonó, el siguiente es el del mes que viene
    const cuotasRestantes = saldo <= 0 ? 0 : pagadoMes > 0 ? Math.ceil(saldo / pagadoMes) : null;
    let fin: string | null = null;
    if (cuotasRestantes) {
      const ultimo = mesActual + (porMes?.get(mesActual) ? 1 : 0) + cuotasRestantes - 1;
      fin = `${MONTHS_SHORT[ultimo % 12]} ${Math.floor(ultimo / 12)}`;
    }
    return { name: d.nombre, pagada: deudasPagadas.has(d.id), saldo, pagadoMes, cuotasRestantes, fin };
  });
  const pagadas = items.filter(i => i.pagada).length;

  const pctRitmo = ingresos > 0 ? (gastos / ingresos) * 100 : 0;
  const pctAhorro = pctOf(neto);
  // ---------- Portafolio por tipo de activo (sin tipo = ahorro) ----------
  const porTipo = { ahorro: 0, inversion: 0, emergencia: 0 };
  for (const it of data.portfolioItems || []) porTipo[it.tipo && it.tipo in porTipo ? it.tipo : 'ahorro'] += toBase(it.saldo, it.moneda);
  const presupuestoMensual = calculateAllFinances(data).presupuesto.m7_totalGastos;

  const nombreCuenta = (id: string) => (data.portfolioItems || []).find(p => p.id === id)?.nombre || 'Portafolio';

  return {
    periodLabel: label,
    partial,
    diasMes,
    diasTranscurridos: dias,
    ingresoBase: base,
    categorias: getCategorySpendingBetween(data, from, to, true),
    presupuesto: { secciones, total: totalPres },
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
      meta: META_AHORRO,
      status: base > 0 ? statusMin(pctAhorro, META_AHORRO) : 'info',
      cuentas: Array.from(porCuenta.entries()).map(([id, v]) => ({ name: nombreCuenta(id), neto: v })).sort((a, b) => b.neto - a.neto),
      ...mov,
    },
    portafolio: {
      total: porTipo.ahorro + porTipo.inversion + porTipo.emergencia,
      porTipo,
      presupuestoMensual,
      metaEmergencia: META_EMERGENCIA,
      mesesCubiertos: presupuestoMensual > 0 ? porTipo.emergencia / presupuestoMensual : null,
    },
    deudas: {
      pagadas,
      total: items.length,
      pct: items.length > 0 ? (pagadas / items.length) * 100 : 0,
      items,
    },
  };
}
