// =============================================================
// Análisis de finanzas: resume lo guardado en Registro para un mes
// calendario (el mes actual, del día 1 a hoy, o el mes anterior completo).
//
// Qué se cuenta:
//  - Gastos: los gastos de Registro desde billeteras y las compras con
//    tarjeta de crédito (una compra a cuotas cuenta una vez, por su valor
//    total). Los pagos a tarjetas NO se cuentan (la compra ya está contada).
//  - Ahorro e inversión: transferencias de billeteras al portafolio,
//    menos lo retirado del portafolio. Las transferencias entre
//    billeteras no se cuentan.
//  - Pagos a deudas: gastos registrados como abono a una deuda u obligación
//    (ya incluidos en los gastos).
//  - Sueldo: el sueldo bruto del usuario principal configurado en Ajustes.
// Montos en la moneda base de la app.
// =============================================================
import { AppFinanceData, ExpenseMovement } from '../models/finance';
import { toBaseCurrency, parsePurchaseDate } from './financeCalculations';
import { getCategorySpendingBetween, CategorySpend } from './analyticsService';

export type AnalysisMonth = 'actual' | 'anterior';

export interface FinancialAnalysis {
  periodLabel: string;             // Solo el mes: 'Noviembre'
  partial: boolean;                // true si es el mes actual (aún no termina)
  gastos: number;                  // Gastos de Registro (sin pagos a tarjeta) + compras con tarjeta
  categorias: CategorySpend[];     // En qué se gastó, de mayor a menor
  ahorrado: number;                // Neto llevado a ahorros e inversiones
  pagosDeudas: number;             // Pagos a deudas y obligaciones (incluidos en gastos)
  sueldo: number;                  // Sueldo bruto del usuario principal (Ajustes)
  pctSueldoGastado: number | null; // Gastos sobre el sueldo (null sin sueldo)
  promedioDiario: number;          // Gasto promedio por día del periodo
  proyeccion: number | null;       // Gasto estimado al cierre del mes (solo mes actual)
  mayorGasto: { name: string; amount: number } | null; // El gasto individual más grande
}

export const MONTHS = ['Enero', 'Febrero', 'Marzo', 'Abril', 'Mayo', 'Junio', 'Julio', 'Agosto', 'Septiembre', 'Octubre', 'Noviembre', 'Diciembre'];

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

/** Analiza el mes indicado (actual o anterior). */
export function analyzeFinances(data: AppFinanceData, now: Date = new Date(), month: AnalysisMonth = 'actual'): FinancialAnalysis {
  const { from, to, label, partial } = getAnalysisPeriod(now, month);
  const inRange = (d: Date | null) => !!d && !isNaN(d.getTime()) && d >= from && d <= to;
  let gastos = 0, ahorrado = 0, retirado = 0, pagosDeudas = 0;
  let mayorGasto: FinancialAnalysis['mayorGasto'] = null;
  const consider = (name: string, amount: number) => {
    if (!mayorGasto || amount > mayorGasto.amount) mayorGasto = { name, amount };
  };

  // Movimientos de Registro
  for (const mov of data.expenseMovements || []) {
    if (!inRange(new Date(mov.date))) continue;
    const amount = toBaseCurrency(mov.amount, mov.moneda, data);
    const type = mov.type || 'expense';
    if (type === 'transfer') {
      // Solo cuenta lo que pasa entre billeteras y ahorros/inversiones
      const { src, dst } = kinds(data, mov);
      if (src === 'billetera' && dst === 'portfolio') ahorrado += amount;
      else if (src === 'portfolio' && dst === 'billetera') retirado += amount;
    } else if (type === 'expense' && mov.destinationType !== 'card' && amount > 0) {
      gastos += amount;
      if (mov.destinationType === 'deuda' || mov.destinationType === 'obligation') pagosDeudas += amount;
      consider(mov.name || 'Gasto', amount);
    }
  }

  // Compras con tarjeta registradas (valor total, una sola vez)
  for (const card of data.creditCards || []) {
    for (const p of card.purchases || []) {
      if (!inRange(parsePurchaseDate(p.date, p.id))) continue;
      const amount = toBaseCurrency(p.amount, p.moneda || card.moneda, data);
      if (!(amount > 0)) continue;
      gastos += amount;
      consider(p.concept || 'Compra con tarjeta', amount);
    }
  }

  // Sueldo bruto del usuario principal
  const p1 = (data.people || [])[0];
  const sueldo = p1 ? toBaseCurrency(p1.monthlyIncome || 0, p1.moneda || 'COP', data) : 0;

  // Promedio diario y proyección al cierre (solo mes actual)
  const dias = partial ? now.getDate() : to.getDate();
  const diasMes = new Date(from.getFullYear(), from.getMonth() + 1, 0).getDate();
  const promedioDiario = dias > 0 ? gastos / dias : 0;

  return {
    periodLabel: label,
    partial,
    gastos,
    categorias: getCategorySpendingBetween(data, from, to, true),
    ahorrado: ahorrado - retirado,
    pagosDeudas,
    sueldo,
    pctSueldoGastado: sueldo > 0 ? (gastos / sueldo) * 100 : null,
    promedioDiario,
    proyeccion: partial ? promedioDiario * diasMes : null,
    mayorGasto,
  };
}
