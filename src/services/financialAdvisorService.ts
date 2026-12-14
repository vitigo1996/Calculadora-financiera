// =============================================================
// Análisis de finanzas: resume los movimientos registrados del periodo.
//
// Periodo analizado:
//  - Del día 1 al 14: el mes anterior completo.
//  - Desde el día 15: el mes actual, del día 1 a hoy.
//
// Qué se cuenta:
//  - Gastos: todos los gastos de Registro (billeteras y portafolio),
//    incluidos los pagos a deudas, MÁS las compras con tarjeta de crédito.
//    Los pagos a tarjetas NO se cuentan (la compra ya está contada).
//  - Ahorro e inversión: transferencias de billeteras al portafolio,
//    menos lo retirado del portafolio. Las transferencias entre
//    billeteras no se cuentan.
//  - Ingresos: el dinero que entra (ingresos registrados).
//  - Sueldo: el sueldo bruto del usuario principal configurado en Ajustes.
// Montos en la moneda base de la app.
// =============================================================
import { AppFinanceData, ExpenseMovement } from '../models/finance';
import { toBaseCurrency, parsePurchaseDate } from './financeCalculations';
import { getCategorySpendingBetween } from './analyticsService';

export interface FinancialAnalysis {
  periodLabel: string;             // Solo el mes: 'Noviembre'
  partial: boolean;                // true si el mes analizado aún no termina
  ingresos: number;                // Dinero que entró
  gastos: number;                  // Gastos de Registro (sin pagos a tarjeta) + compras con tarjeta
  ahorrado: number;                // Neto llevado a ahorros e inversiones
  tarjetas: number;                // Parte de los gastos hecha con tarjetas de crédito
  pagosDeudas: number;             // Pagos a deudas (incluidos en gastos)
  balance: number;                 // Ingresos − gastos − ahorro neto
  sueldo: number;                  // Sueldo bruto del usuario principal (Ajustes)
  pctSueldoGastado: number | null; // Gastos sobre el sueldo (null sin sueldo)
  pctIngresosGastado: number | null; // Gastos sobre los ingresos (null sin ingresos)
  tasaAhorro: number | null;       // Ahorro neto sobre los ingresos (null sin ingresos)
  promedioDiario: number;          // Gasto promedio por día del periodo
  proyeccion: number | null;       // Gasto estimado al cierre del mes (solo periodo en curso)
  mesAnterior: { label: string; gastos: number; variacion: number | null }; // Comparación con el mes anterior (mismos días si el mes va en curso)
  topCategoria: { id: string; label: string; total: number; pct: number } | null; // Donde más se gastó
  mayorGasto: { name: string; amount: number } | null; // El gasto individual más grande
}

export const MONTHS = ['Enero', 'Febrero', 'Marzo', 'Abril', 'Mayo', 'Junio', 'Julio', 'Agosto', 'Septiembre', 'Octubre', 'Noviembre', 'Diciembre'];
const DIA_CAMBIO = 15; // Desde este día se analiza el mes en curso

/** Periodo a analizar según la fecha de hoy. */
export function getAnalysisPeriod(now: Date = new Date()): { from: Date; to: Date; label: string; partial: boolean } {
  if (now.getDate() >= DIA_CAMBIO) {
    return {
      from: new Date(now.getFullYear(), now.getMonth(), 1),
      to: now,
      label: MONTHS[now.getMonth()],
      partial: true,
    };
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

/** Gastos del rango: Registro (sin pagos a tarjeta) + compras con tarjeta. */
function gastosEntre(data: AppFinanceData, from: Date, to: Date) {
  let total = 0, tarjetas = 0, pagosDeudas = 0;
  let mayor: FinancialAnalysis['mayorGasto'] = null;
  const consider = (name: string, amount: number) => {
    if (!mayor || amount > mayor.amount) mayor = { name, amount };
  };
  for (const mov of data.expenseMovements || []) {
    if ((mov.type || 'expense') !== 'expense' || mov.destinationType === 'card') continue;
    const d = new Date(mov.date);
    if (isNaN(d.getTime()) || d < from || d > to) continue;
    const amount = toBaseCurrency(mov.amount, mov.moneda, data);
    if (!(amount > 0)) continue;
    total += amount;
    if (mov.destinationType === 'deuda') pagosDeudas += amount;
    consider(mov.name || 'Gasto', amount);
  }
  for (const card of data.creditCards || []) {
    for (const p of card.purchases || []) {
      const d = parsePurchaseDate(p.date, p.id);
      if (!d || d < from || d > to) continue;
      const amount = toBaseCurrency(p.amount, p.moneda || card.moneda, data);
      if (!(amount > 0)) continue;
      total += amount;
      tarjetas += amount;
      consider(p.concept || 'Compra con tarjeta', amount);
    }
  }
  return { total, tarjetas, pagosDeudas, mayor: mayor as FinancialAnalysis['mayorGasto'] };
}

/** Resume los movimientos del periodo actual de análisis. */
export function analyzeFinances(data: AppFinanceData, now: Date = new Date()): FinancialAnalysis {
  const { from, to, label, partial } = getAnalysisPeriod(now);
  let ingresos = 0, ahorrado = 0, retirado = 0;

  for (const mov of data.expenseMovements || []) {
    const d = new Date(mov.date);
    if (isNaN(d.getTime()) || d < from || d > to) continue;
    const amount = toBaseCurrency(mov.amount, mov.moneda, data);
    const type = mov.type || 'expense';
    if (type === 'income') {
      ingresos += amount;
    } else if (type === 'transfer') {
      // Solo cuenta lo que pasa entre billeteras y ahorros/inversiones
      const { src, dst } = kinds(data, mov);
      if (src === 'billetera' && dst === 'portfolio') ahorrado += amount;
      else if (src === 'portfolio' && dst === 'billetera') retirado += amount;
    }
  }

  const g = gastosEntre(data, from, to);
  const gastos = g.total;
  const neto = ahorrado - retirado;

  // Sueldo bruto del usuario principal
  const p1 = (data.people || [])[0];
  const sueldo = p1 ? toBaseCurrency(p1.monthlyIncome || 0, p1.moneda || 'COP', data) : 0;

  // Promedio diario y proyección al cierre del mes
  const dias = partial ? now.getDate() : to.getDate();
  const diasMes = new Date(from.getFullYear(), from.getMonth() + 1, 0).getDate();
  const promedioDiario = dias > 0 ? gastos / dias : 0;

  // Mes anterior: completo, o los mismos días si el mes analizado va en curso
  const prevFrom = new Date(from.getFullYear(), from.getMonth() - 1, 1);
  const prevDias = new Date(from.getFullYear(), from.getMonth(), 0).getDate();
  const prevTo = new Date(from.getFullYear(), from.getMonth() - 1, partial ? Math.min(now.getDate(), prevDias) : prevDias, 23, 59, 59, 999);
  const prevGastos = gastosEntre(data, prevFrom, prevTo).total;

  // Categoría con más gasto (incluye compras con tarjeta, sin pagos a tarjeta)
  const top = getCategorySpendingBetween(data, from, to, true)[0];

  return {
    periodLabel: label,
    partial,
    ingresos,
    gastos,
    ahorrado: neto,
    tarjetas: g.tarjetas,
    pagosDeudas: g.pagosDeudas,
    balance: ingresos - gastos - neto,
    sueldo,
    pctSueldoGastado: sueldo > 0 ? (gastos / sueldo) * 100 : null,
    pctIngresosGastado: ingresos > 0 ? (gastos / ingresos) * 100 : null,
    tasaAhorro: ingresos > 0 ? (neto / ingresos) * 100 : null,
    promedioDiario,
    proyeccion: partial ? promedioDiario * diasMes : null,
    mesAnterior: {
      label: MONTHS[prevFrom.getMonth()],
      gastos: prevGastos,
      variacion: prevGastos > 0 ? ((gastos - prevGastos) / prevGastos) * 100 : null,
    },
    topCategoria: top && gastos > 0 ? { id: top.id, label: top.label, total: top.total, pct: (top.total / gastos) * 100 } : null,
    mayorGasto: g.mayor,
  };
}
