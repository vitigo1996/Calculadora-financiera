// =============================================================
// Servicio de análisis: gasto por categoría para la sección
// "Análisis". Los montos se devuelven en la moneda base de la app.
// =============================================================
import { AppFinanceData } from '../models/finance';
import { toBaseCurrency, parsePurchaseDate } from './financeCalculations';
import { normalizeIconId, getIconLabel } from '../components/ui/IconPicker';

/** Total gastado en una categoría. */
export interface CategorySpend {
  id: string;
  label: string;
  total: number;
  percentage: number;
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
