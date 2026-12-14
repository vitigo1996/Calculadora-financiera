// =============================================================
// Servicio de análisis: cálculos puros para las gráficas de la
// sección "Análisis" (flujo de dinero y gastos por categoría).
// Todos los montos se devuelven en la moneda base de la app.
// =============================================================
import { AppFinanceData } from '../models/finance';
import { toBaseCurrency, parsePurchaseDate } from './financeCalculations';
import { normalizeIconId, getIconLabel } from '../components/ui/IconPicker';

const MONTH_NAMES = ['Ene', 'Feb', 'Mar', 'Abr', 'May', 'Jun', 'Jul', 'Ago', 'Sep', 'Oct', 'Nov', 'Dic'];

/** Ingresos y gastos de un mes calendario. */
export interface MonthlyFlow {
  key: string;      // 'AAAA-MM'
  label: string;    // 'Ene', 'Feb', ...
  ingresos: number;
  gastos: number;
}

/** Total gastado en una categoría. */
export interface CategorySpend {
  id: string;
  label: string;
  total: number;
  percentage: number;
}

/** Convierte una fecha a la clave 'AAAA-MM' (hora local). */
function monthKey(d: Date): string {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
}

/**
 * Ingresos y gastos de los últimos `months` meses (incluye el mes actual),
 * a partir de los movimientos de Registro. Las transferencias se excluyen
 * porque solo mueven dinero entre cuentas propias.
 */
export function getMonthlyFlow(data: AppFinanceData, now: Date = new Date(), months = 3): MonthlyFlow[] {
  // Estructura vacía de meses, del más antiguo al actual
  const result: MonthlyFlow[] = [];
  for (let i = months - 1; i >= 0; i--) {
    const d = new Date(now.getFullYear(), now.getMonth() - i, 1);
    result.push({ key: monthKey(d), label: MONTH_NAMES[d.getMonth()], ingresos: 0, gastos: 0 });
  }
  const byKey = new Map(result.map(m => [m.key, m]));

  for (const mov of data.expenseMovements || []) {
    const d = new Date(mov.date);
    if (isNaN(d.getTime())) continue;
    const bucket = byKey.get(monthKey(d));
    if (!bucket) continue;
    const amount = toBaseCurrency(mov.amount, mov.moneda, data);
    const type = mov.type || 'expense';
    if (type === 'income') bucket.ingresos += amount;
    else if (type === 'expense') bucket.gastos += amount;
  }
  return result;
}

/**
 * Gasto por categoría de los últimos `days` días (por defecto 30).
 * Incluye:
 *  - Gastos de Registro (excepto pagos a tarjeta, para no contar dos veces).
 *  - Compras con tarjeta de crédito (valor total de la compra).
 * Resultado ordenado de mayor a menor.
 */
export function getCategorySpending(data: AppFinanceData, now: Date = new Date(), days = 30): CategorySpend[] {
  return getCategorySpendingBetween(data, new Date(now.getTime() - days * 24 * 60 * 60 * 1000), now);
}

/** Gasto por categoría de lo que va del mes en curso (del día 1 a hoy). */
export function getMonthCategorySpending(data: AppFinanceData, now: Date = new Date(), includeCards = true): CategorySpend[] {
  return getCategorySpendingBetween(data, new Date(now.getFullYear(), now.getMonth(), 1), now, includeCards);
}

/**
 * Gasto por categoría entre dos fechas (incluidas).
 * @param includeCards false para excluir las compras con tarjeta (se analizan aparte).
 */
export function getCategorySpendingBetween(data: AppFinanceData, fromDate: Date, now: Date, includeCards = true): CategorySpend[] {
  const from = fromDate.getTime();
  const totals = new Map<string, number>();
  const add = (icon: string | undefined, amount: number) => {
    if (!(amount > 0)) return;
    // En gastos, la categoría de ingreso (o un ícono desconocido) se agrupa como "Otros"
    const raw = normalizeIconId(icon);
    const id = raw === 'pago' ? 'otros' : raw;
    totals.set(id, (totals.get(id) || 0) + amount);
  };
  const inRange = (d: Date | null) => !!d && d.getTime() >= from && d.getTime() <= now.getTime();

  // Gastos registrados desde las billeteras
  for (const mov of data.expenseMovements || []) {
    if ((mov.type || 'expense') !== 'expense') continue;
    if (mov.destinationType === 'card') continue; // el gasto real ya está en las compras de la tarjeta
    if (!inRange(new Date(mov.date))) continue;
    add(mov.icon, toBaseCurrency(mov.amount, mov.moneda, data));
  }

  // Compras hechas con tarjeta de crédito
  for (const card of includeCards ? data.creditCards || [] : []) {
    for (const p of card.purchases || []) {
      if (!inRange(parsePurchaseDate(p.date, p.id))) continue;
      add(p.icon, toBaseCurrency(p.amount, p.moneda || card.moneda, data));
    }
  }

  const grandTotal = Array.from(totals.values()).reduce((s, v) => s + v, 0);
  return Array.from(totals.entries())
    .map(([id, total]) => ({
      id,
      label: getIconLabel(id),
      total,
      percentage: grandTotal > 0 ? (total / grandTotal) * 100 : 0,
    }))
    .sort((a, b) => b.total - a.total);
}

/** Total gastado en una categoría y cuántos registros lo componen. */
export interface CategorySpendCount extends CategorySpend {
  count: number;
}

/**
 * Gastos del mes en curso (del día 1 a hoy) registrados en billetera, por categoría.
 * Incluye todos los gastos (también los pagos a tarjetas); excluye ingresos,
 * transferencias y compras hechas con tarjeta de crédito.
 * Resultado ordenado de mayor a menor valor.
 */
export function getMonthWalletSpending(data: AppFinanceData, now: Date = new Date()): CategorySpendCount[] {
  const from = new Date(now.getFullYear(), now.getMonth(), 1).getTime();
  const totals = new Map<string, { total: number; count: number }>();

  for (const mov of data.expenseMovements || []) {
    if ((mov.type || 'expense') !== 'expense') continue;
    const t = new Date(mov.date).getTime();
    if (isNaN(t) || t < from || t > now.getTime()) continue;
    const amount = toBaseCurrency(mov.amount, mov.moneda, data);
    if (!(amount > 0)) continue;
    // La categoría de ingreso (o un ícono desconocido) se agrupa como "Otros"
    const raw = normalizeIconId(mov.icon);
    const id = raw === 'pago' ? 'otros' : raw;
    const cur = totals.get(id) || { total: 0, count: 0 };
    cur.total += amount;
    cur.count += 1;
    totals.set(id, cur);
  }

  const grandTotal = Array.from(totals.values()).reduce((s, v) => s + v.total, 0);
  return Array.from(totals.entries())
    .map(([id, v]) => ({
      id,
      label: getIconLabel(id),
      total: v.total,
      count: v.count,
      percentage: grandTotal > 0 ? (v.total / grandTotal) * 100 : 0,
    }))
    .sort((a, b) => b.total - a.total);
}

/** Punto diario de la línea de tendencia del saldo en billeteras. */
export interface BalancePoint {
  key: string;      // 'AAAA-MM-DD'
  label: string;    // '5 Mar'
  saldo: number;    // Saldo total en billeteras al cierre del día
  entradas: number; // Dinero que entró a billeteras ese día
  salidas: number;  // Dinero que salió de billeteras ese día
}

/** Clave 'AAAA-MM-DD' en hora local. */
function dayKey(d: Date): string {
  return `${monthKey(d)}-${String(d.getDate()).padStart(2, '0')}`;
}

/**
 * Efecto neto de un movimiento sobre el total de billeteras (moneda base).
 * Ingreso a billetera: +; gasto desde billetera: −;
 * transferencia: solo cuenta si cruza entre billetera y portafolio.
 */
function walletEffect(data: AppFinanceData, mov: NonNullable<AppFinanceData['expenseMovements']>[number]): number {
  const walletIds = new Set((data.billeteraItems || []).map(b => b.id));
  const srcIsWallet = mov.sourceKind ? mov.sourceKind === 'billetera' : walletIds.has(mov.sourceAccountId);
  const amount = toBaseCurrency(mov.amount, mov.moneda, data);
  const type = mov.type || 'expense';
  if (type === 'income') return srcIsWallet ? amount : 0;
  if (type === 'expense') return srcIsWallet ? -amount : 0;
  // Transferencia
  const dstIsWallet = mov.destKind ? mov.destKind === 'billetera' : mov.destinationType === 'account';
  if (srcIsWallet === dstIsWallet) return 0; // entre cuentas del mismo tipo: no cambia el total
  return srcIsWallet ? -amount : amount;
}

/**
 * Saldo diario de las billeteras de los últimos `days` días.
 * Se reconstruye hacia atrás desde el saldo actual (`currentTotal`)
 * restando el efecto de los movimientos posteriores a cada día.
 */
export function getBalanceTrend(
  data: AppFinanceData,
  currentTotal: number,
  now: Date = new Date(),
  days = 90
): BalancePoint[] {
  // Días vacíos, del más antiguo a hoy
  const points: BalancePoint[] = [];
  for (let i = days - 1; i >= 0; i--) {
    const d = new Date(now.getFullYear(), now.getMonth(), now.getDate() - i);
    points.push({ key: dayKey(d), label: `${d.getDate()} ${MONTH_NAMES[d.getMonth()]}`, saldo: 0, entradas: 0, salidas: 0 });
  }
  const byKey = new Map(points.map(p => [p.key, p]));
  const netByDay = new Map<string, number>();

  for (const mov of data.expenseMovements || []) {
    const d = new Date(mov.date);
    if (isNaN(d.getTime()) || d.getTime() > now.getTime()) continue;
    const key = dayKey(d);
    const p = byKey.get(key);
    if (!p) continue; // anterior al rango: ya está incluido en el saldo inicial
    const eff = walletEffect(data, mov);
    if (eff > 0) p.entradas += eff;
    else p.salidas += -eff;
    netByDay.set(key, (netByDay.get(key) || 0) + eff);
  }

  // Recorre de hoy hacia atrás: saldo del día anterior = saldo del día − neto del día
  let saldo = currentTotal;
  for (let i = points.length - 1; i >= 0; i--) {
    points[i].saldo = saldo;
    saldo -= netByDay.get(points[i].key) || 0;
  }
  return points;
}
