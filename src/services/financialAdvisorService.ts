// =============================================================
// Análisis de finanzas: resume SOLO los movimientos registrados
// para mostrar cómo se está moviendo el dinero. No da consejos
// ni proyecta; no usa el ingreso configurado en Ajustes.
//
// Periodo analizado:
//  - Del día 1 al 14: el mes anterior completo.
//  - Desde el día 15: el mes actual, del día 1 a hoy.
//
// Las compras con tarjeta se muestran aparte: una compra a cuotas
// es un registro grande que distorsionaría los gastos normales.
// Montos en la moneda base de la app.
// =============================================================
import { AppFinanceData, ExpenseMovement } from '../models/finance';
import { toBaseCurrency, parsePurchaseDate } from './financeCalculations';
import { getCategorySpendingBetween } from './analyticsService';
import { normalizeIconId, getIconLabel } from '../components/ui/IconPicker';

export interface FinancialAnalysis {
  periodLabel: string;     // Solo el mes: 'Noviembre'
  ingresos: number;        // Ingresos registrados
  gastos: number;          // Gastos normales (sin compras con tarjeta)
  ahorrado: number;        // Neto llevado a ahorros e inversiones
  tarjetas: number;        // Total comprado con tarjetas
  // Porcentajes sobre los ingresos (null si no hay ingresos)
  pctGastos: number | null;
  pctAhorro: number | null;
  pctLibre: number | null;
  sueldo: number;              // Sueldo bruto del usuario principal (Ajustes)
  pctSueldoGastado: number | null; // Gastos del periodo sobre el sueldo (null sin sueldo)
  topCategoria: { id: string; label: string; total: number } | null;    // Donde más se gastó
  frecuente: { id: string; label: string; count: number } | null;       // Donde más veces se gastó
  mayorGasto: { name: string; icon?: string; amount: number } | null;   // El gasto individual más grande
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

/** Resume los movimientos del periodo actual de análisis. */
export function analyzeFinances(data: AppFinanceData, now: Date = new Date()): FinancialAnalysis {
  const { from, to, label } = getAnalysisPeriod(now);
  let ingresos = 0, ahorrado = 0, retirado = 0, abonosTarjeta = 0;
  let mayorGasto: FinancialAnalysis['mayorGasto'] = null;
  const conteo = new Map<string, number>();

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
    } else if (mov.destinationType === 'card') {
      abonosTarjeta += amount; // Pago de tarjeta: sale de la billetera
    } else {
      if (!mayorGasto || amount > mayorGasto.amount) mayorGasto = { name: mov.name || 'Gasto', icon: mov.icon, amount };
      const cat = normalizeIconId(mov.icon);
      const id = cat === 'pago' ? 'otros' : cat;
      conteo.set(id, (conteo.get(id) || 0) + 1);
    }
  }

  // Total comprado con tarjetas en el periodo
  let tarjetas = 0;
  for (const card of data.creditCards || []) {
    for (const p of card.purchases || []) {
      const d = parsePurchaseDate(p.date, p.id);
      if (d && d >= from && d <= to) tarjetas += toBaseCurrency(p.amount, p.moneda || card.moneda, data);
    }
  }

  // Gastos normales por categoría (sin compras con tarjeta)
  const categorias = getCategorySpendingBetween(data, from, to, false);
  const gastos = categorias.reduce((s, c) => s + c.total, 0);
  const neto = ahorrado - retirado;

  // Porcentajes sobre los ingresos: gastos incluye lo que salió a pagar tarjetas
  const salidas = gastos + abonosTarjeta;
  const pctGastos = ingresos > 0 ? (salidas / ingresos) * 100 : null;
  const pctAhorro = ingresos > 0 ? (Math.max(0, neto) / ingresos) * 100 : null;
  const pctLibre = ingresos > 0 ? Math.max(0, 100 - (pctGastos || 0) - (pctAhorro || 0)) : null;

  // Gastos del periodo comparados con el sueldo bruto del usuario principal
  const p1 = (data.people || [])[0];
  const sueldo = p1 ? toBaseCurrency(p1.monthlyIncome || 0, p1.moneda || 'COP', data) : 0;
  const pctSueldoGastado = sueldo > 0 ? (salidas / sueldo) * 100 : null;

  const top = categorias[0];
  const frec = [...conteo.entries()].sort((a, b) => b[1] - a[1])[0];

  return {
    periodLabel: label,
    ingresos,
    gastos: salidas,
    ahorrado: neto,
    tarjetas,
    pctGastos, pctAhorro, pctLibre,
    sueldo, pctSueldoGastado,
    topCategoria: top ? { id: top.id, label: top.label, total: top.total } : null,
    frecuente: frec ? { id: frec[0], label: getIconLabel(frec[0]), count: frec[1] } : null,
    mayorGasto,
  };
}
