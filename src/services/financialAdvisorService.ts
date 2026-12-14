// =============================================================
// Asesor financiero: analiza SOLO los movimientos registrados
// (ingresos, gastos, ahorros y pagos de deudas) de un periodo y
// genera observaciones concretas. No proyecta ni usa el ingreso
// configurado en Ajustes.
//
// Periodo analizado:
//  - Del día 1 al 14: el mes anterior completo.
//  - Desde el día 15: el mes actual, del día 1 a hoy.
// Montos en la moneda base de la app.
// =============================================================
import { AppFinanceData, ExpenseMovement } from '../models/finance';
import { toBaseCurrency } from './financeCalculations';
import { getCategorySpendingBetween } from './analyticsService';

/** Tono de una observación: define su color e ícono. */
export type InsightTone = 'good' | 'warn' | 'bad' | 'tip';

export interface Insight {
  id: string;
  tone: InsightTone;
  title: string;
  text: string;
}

export interface FinancialAnalysis {
  periodLabel: string;   // 'Noviembre' o 'Diciembre (1 al 20)'
  ingresos: number;      // Ingresos registrados en el periodo
  gastos: number;        // Gastos del periodo (incluye compras con tarjeta)
  ahorrado: number;      // Neto llevado de billeteras a Portafolio
  insights: Insight[];
}

const MONTHS = ['Enero', 'Febrero', 'Marzo', 'Abril', 'Mayo', 'Junio', 'Julio', 'Agosto', 'Septiembre', 'Octubre', 'Noviembre', 'Diciembre'];
const DIA_CAMBIO = 15; // Desde este día se analiza el mes en curso

const pct = (v: number) => `${Math.round(v)}%`;

/** Periodo a analizar según la fecha de hoy. */
export function getAnalysisPeriod(now: Date = new Date()): { from: Date; to: Date; label: string; partial: boolean } {
  if (now.getDate() >= DIA_CAMBIO) {
    return {
      from: new Date(now.getFullYear(), now.getMonth(), 1),
      to: now,
      label: `${MONTHS[now.getMonth()]} (1 al ${now.getDate()})`,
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

/** Totales de movimientos entre dos fechas. */
function totals(data: AppFinanceData, from: Date, to: Date) {
  let ingresos = 0, ahorrado = 0, retirado = 0, abonos = 0;
  for (const mov of data.expenseMovements || []) {
    const d = new Date(mov.date);
    if (isNaN(d.getTime()) || d < from || d > to) continue;
    const amount = toBaseCurrency(mov.amount, mov.moneda, data);
    const type = mov.type || 'expense';
    if (type === 'income') {
      ingresos += amount;
    } else if (type === 'transfer') {
      // Solo cuenta lo que pasa entre billeteras y portafolio
      const { src, dst } = kinds(data, mov);
      if (src === 'billetera' && dst === 'portfolio') ahorrado += amount;
      else if (src === 'portfolio' && dst === 'billetera') retirado += amount;
    } else if (mov.destinationType === 'card' || mov.destinationType === 'deuda' || mov.destinationType === 'obligation') {
      abonos += amount; // Pagos a tarjetas, deudas u obligaciones
    }
  }
  const categorias = getCategorySpendingBetween(data, from, to);
  const gastos = categorias.reduce((s, c) => s + c.total, 0);
  return { ingresos, gastos, ahorrado: ahorrado - retirado, abonos, categorias };
}

/**
 * Analiza los movimientos del periodo y devuelve totales y observaciones.
 * @param money Formateador de montos para los textos.
 */
export function analyzeFinances(
  data: AppFinanceData,
  money: (v: number) => string,
  now: Date = new Date()
): FinancialAnalysis {
  const period = getAnalysisPeriod(now);
  const cur = totals(data, period.from, period.to);
  const insights: Insight[] = [];

  // Periodo de comparación: el mes anterior al analizado, con los mismos días
  const prevFrom = new Date(period.from.getFullYear(), period.from.getMonth() - 1, 1);
  const prevLastDay = new Date(period.from.getFullYear(), period.from.getMonth(), 0).getDate();
  const prevTo = period.partial
    ? new Date(prevFrom.getFullYear(), prevFrom.getMonth(), Math.min(now.getDate(), prevLastDay), 23, 59, 59, 999)
    : new Date(prevFrom.getFullYear(), prevFrom.getMonth(), prevLastDay, 23, 59, 59, 999);
  const prev = totals(data, prevFrom, prevTo);

  // ---------- Ingresos vs gastos ----------
  if (cur.ingresos <= 0) {
    insights.push({
      id: 'sin-ingreso', tone: 'tip', title: 'Sin ingresos registrados',
      text: 'Registra tu salario y otros ingresos en Registro como Ingreso para comparar cuánto entra contra cuánto sale.',
    });
  } else {
    const balance = cur.ingresos - cur.gastos;
    const gastoPct = (cur.gastos / cur.ingresos) * 100;
    if (balance < 0) {
      insights.push({
        id: 'balance', tone: 'bad', title: 'Gastaste más de lo que ingresó',
        text: `Salieron ${money(cur.gastos)} y entraron ${money(cur.ingresos)}: ${money(-balance)} por encima de tus ingresos.`,
      });
    } else if (gastoPct > 80) {
      insights.push({
        id: 'balance', tone: 'warn', title: `Gastaste el ${pct(gastoPct)} de tus ingresos`,
        text: `Te quedaron ${money(balance)} de ${money(cur.ingresos)} que ingresaron.`,
      });
    } else {
      insights.push({
        id: 'balance', tone: 'good', title: `Gastaste el ${pct(gastoPct)} de tus ingresos`,
        text: `Te quedaron ${money(balance)} de ${money(cur.ingresos)} que ingresaron.`,
      });
    }
  }

  // ---------- Ahorro e inversión realizados ----------
  if (cur.ahorrado > 0) {
    const tasa = cur.ingresos > 0 ? ` (${pct((cur.ahorrado / cur.ingresos) * 100)} de tus ingresos)` : '';
    insights.push({
      id: 'ahorro', tone: 'good', title: `Llevaste ${money(cur.ahorrado)} a Portafolio`,
      text: `Es lo que pasaste de tus billeteras a ahorros e inversiones${tasa}.`,
    });
  } else if (cur.ahorrado < 0) {
    insights.push({
      id: 'ahorro', tone: 'warn', title: `Retiraste ${money(-cur.ahorrado)} de Portafolio`,
      text: 'Sacaste más de lo que llevaste a ahorros e inversiones en este periodo.',
    });
  } else if (cur.ingresos > 0) {
    insights.push({
      id: 'ahorro', tone: 'tip', title: 'No moviste dinero a Portafolio',
      text: 'En este periodo no registraste transferencias de tus billeteras a ahorros o inversiones.',
    });
  }

  // ---------- Pagos a deudas y tarjetas ----------
  if (cur.abonos > 0) {
    insights.push({
      id: 'abonos', tone: 'good', title: `Pagaste ${money(cur.abonos)} de deudas y tarjetas`,
      text: 'Suma de los pagos registrados con destino a tarjetas, deudas u obligaciones.',
    });
  }

  // ---------- Comparación con el mes anterior ----------
  if (prev.gastos > 0 && cur.gastos > 0) {
    const diff = ((cur.gastos - prev.gastos) / prev.gastos) * 100;
    const ref = period.partial ? 'a esta misma fecha del mes pasado' : 'el mes anterior';
    if (diff >= 10) {
      insights.push({
        id: 'vs-anterior', tone: 'warn', title: `Gastaste ${pct(diff)} más que el mes anterior`,
        text: `${money(cur.gastos)} contra ${money(prev.gastos)} ${ref}.`,
      });
    } else if (diff <= -10) {
      insights.push({
        id: 'vs-anterior', tone: 'good', title: `Gastaste ${pct(-diff)} menos que el mes anterior`,
        text: `${money(cur.gastos)} contra ${money(prev.gastos)} ${ref}.`,
      });
    }
  }

  // ---------- Categoría principal y cambios por categoría ----------
  const top = cur.categorias[0];
  if (top && cur.categorias.length > 1 && top.percentage >= 35) {
    insights.push({
      id: 'top-cat', tone: 'tip', title: `${top.label} concentra tu gasto`,
      text: `Fue el ${pct(top.percentage)} de tus gastos (${money(top.total)}).`,
    });
  }
  // Categoría que más creció frente al mes anterior
  const prevMap = new Map(prev.categorias.map(c => [c.id, c.total]));
  let mayorAlza: { label: string; diff: number; total: number } | null = null;
  for (const c of cur.categorias) {
    const p = prevMap.get(c.id) || 0;
    if (p <= 0) continue;
    const diff = c.total - p;
    if (diff > 0 && diff / p >= 0.3 && (!mayorAlza || diff > mayorAlza.diff)) mayorAlza = { label: c.label, diff, total: c.total };
  }
  if (mayorAlza) {
    insights.push({
      id: 'alza-cat', tone: 'warn', title: `${mayorAlza.label} subió ${money(mayorAlza.diff)}`,
      text: `Llevas ${money(mayorAlza.total)} en esta categoría, ${money(mayorAlza.diff)} más que en el mismo periodo del mes anterior.`,
    });
  }

  // Orden: primero lo urgente, luego advertencias, consejos y lo positivo
  const order: Record<InsightTone, number> = { bad: 0, warn: 1, tip: 2, good: 3 };
  insights.sort((a, b) => order[a.tone] - order[b.tone]);

  return { periodLabel: period.label, ingresos: cur.ingresos, gastos: cur.gastos, ahorrado: cur.ahorrado, insights };
}
