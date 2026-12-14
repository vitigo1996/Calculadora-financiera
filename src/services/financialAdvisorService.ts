// =============================================================
// Asesor financiero: analiza SOLO los movimientos registrados
// (ingresos, gastos, ahorros e inversiones, pagos de deudas y
// compras con tarjeta) de un periodo y genera observaciones.
// No proyecta ni usa el ingreso configurado en Ajustes.
//
// Periodo analizado:
//  - Del día 1 al 14: el mes anterior completo.
//  - Desde el día 15: el mes actual, del día 1 a hoy.
//
// Las compras con tarjeta se analizan aparte: una compra a cuotas
// es un registro grande que distorsionaría los gastos normales.
// Montos en la moneda base de la app.
// =============================================================
import { AppFinanceData, ExpenseMovement } from '../models/finance';
import { toBaseCurrency, parsePurchaseDate } from './financeCalculations';
import { getCategorySpendingBetween, CategorySpend } from './analyticsService';
import { normalizeIconId, getIconLabel } from '../components/ui/IconPicker';

/** Tono de una observación: define su color e ícono. */
export type InsightTone = 'good' | 'warn' | 'bad' | 'tip';

/** Sección a la que pertenece una observación. */
export type InsightSection = 'Ingresos' | 'Gastos' | 'Tarjetas' | 'Ahorros e inversiones';
export const INSIGHT_SECTIONS: InsightSection[] = ['Ingresos', 'Gastos', 'Tarjetas', 'Ahorros e inversiones'];

export interface Insight {
  id: string;
  section: InsightSection;
  tone: InsightTone;
  title: string;
  text: string;
}

/** Distribución del periodo según la regla 50/30/20 (porcentajes del ingreso). */
export interface Rule503020 {
  necesidades: number;
  gustos: number;
  ahorro: number;
  resumen: string;
  tone: InsightTone;
}

export interface FinancialAnalysis {
  periodLabel: string;           // 'Noviembre' o 'Diciembre (1 al 20)'
  ingresos: number;              // Ingresos registrados
  gastos: number;                // Gastos normales (sin compras con tarjeta)
  tarjetas: number;              // Compras con tarjeta del periodo
  ahorrado: number;              // Neto llevado a Ahorros e inversiones
  insights: Insight[];
  regla: Rule503020 | null;      // null si no hay ingresos registrados
}

/** Tipos de presupuesto disponibles para el análisis. */
export type BudgetRule = 'ninguno' | '50-30-20';

// Categorías de gustos o gastos opcionales (el 30% de la regla 50/30/20)
const GUSTOS = new Set([
  'restaurante', 'comida_rapida', 'domicilio', 'bebidas', 'licores', 'panaderia', 'snacks',
  'suscripciones', 'cine', 'eventos', 'salidas', 'juegos', 'hobbies', 'tiquetes', 'hospedaje',
  'paseos', 'tours', 'ropa', 'calzado', 'tecnologia', 'accesorios', 'regalos', 'online', 'compras',
  'belleza', 'peluqueria', 'gimnasio', 'celebraciones', 'apps'
]);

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

interface PeriodTotals {
  ingresos: number;
  ingresosCount: number;
  ingresoPrincipal: { name: string; total: number } | null;
  gastos: number;
  gastosCount: number;
  mayorGasto: { name: string; amount: number } | null;
  frecuente: { label: string; count: number } | null;
  ahorrado: number;
  abonosTarjeta: number;
  abonosDeuda: number;
  tarjetas: number;
  tarjetasCount: number;
  porTarjeta: { name: string; total: number }[];
  categorias: CategorySpend[];
}

/** Totales de movimientos entre dos fechas (incluidas). */
function totals(data: AppFinanceData, from: Date, to: Date): PeriodTotals {
  let ingresos = 0, ingresosCount = 0, gastosCount = 0, ahorrado = 0, retirado = 0, abonosTarjeta = 0, abonosDeuda = 0;
  let mayorGasto: PeriodTotals['mayorGasto'] = null;
  const fuentes = new Map<string, number>();
  const conteoCat = new Map<string, number>();

  for (const mov of data.expenseMovements || []) {
    const d = new Date(mov.date);
    if (isNaN(d.getTime()) || d < from || d > to) continue;
    const amount = toBaseCurrency(mov.amount, mov.moneda, data);
    const type = mov.type || 'expense';
    if (type === 'income') {
      ingresos += amount;
      ingresosCount++;
      const name = (mov.name || 'Ingreso').trim();
      fuentes.set(name, (fuentes.get(name) || 0) + amount);
    } else if (type === 'transfer') {
      // Solo cuenta lo que pasa entre billeteras y ahorros/inversiones
      const { src, dst } = kinds(data, mov);
      if (src === 'billetera' && dst === 'portfolio') ahorrado += amount;
      else if (src === 'portfolio' && dst === 'billetera') retirado += amount;
    } else if (mov.destinationType === 'card') {
      abonosTarjeta += amount; // Pago de tarjeta: no es un gasto nuevo
    } else {
      if (mov.destinationType === 'deuda' || mov.destinationType === 'obligation') abonosDeuda += amount;
      gastosCount++;
      if (!mayorGasto || amount > mayorGasto.amount) mayorGasto = { name: mov.name || 'Gasto', amount };
      const cat = normalizeIconId(mov.icon);
      const id = cat === 'pago' ? 'otros' : cat;
      conteoCat.set(id, (conteoCat.get(id) || 0) + 1);
    }
  }

  // Compras con tarjeta (aparte)
  let tarjetas = 0, tarjetasCount = 0;
  const porTarjeta: { name: string; total: number }[] = [];
  for (const card of data.creditCards || []) {
    let t = 0;
    for (const p of card.purchases || []) {
      const d = parsePurchaseDate(p.date, p.id);
      if (!d || d < from || d > to) continue;
      t += toBaseCurrency(p.amount, p.moneda || card.moneda, data);
      tarjetasCount++;
    }
    if (t > 0) porTarjeta.push({ name: card.name, total: t });
    tarjetas += t;
  }
  porTarjeta.sort((a, b) => b.total - a.total);

  const categorias = getCategorySpendingBetween(data, from, to, false);
  const gastos = categorias.reduce((s, c) => s + c.total, 0);
  const principal = [...fuentes.entries()].sort((a, b) => b[1] - a[1])[0];
  const frec = [...conteoCat.entries()].sort((a, b) => b[1] - a[1])[0];

  return {
    ingresos, ingresosCount,
    ingresoPrincipal: principal ? { name: principal[0], total: principal[1] } : null,
    gastos, gastosCount, mayorGasto,
    frecuente: frec ? { label: getIconLabel(frec[0]), count: frec[1] } : null,
    ahorrado: ahorrado - retirado, abonosTarjeta, abonosDeuda,
    tarjetas, tarjetasCount, porTarjeta, categorias,
  };
}

/** Distribución 50/30/20 del periodo con un resumen breve. */
function rule503020(t: PeriodTotals): Rule503020 | null {
  if (t.ingresos <= 0) return null;
  const gustosAbs = t.categorias.filter(c => GUSTOS.has(c.id)).reduce((s, c) => s + c.total, 0);
  // Necesidades: gastos que no son gustos + pagos de tarjetas
  const necesidadesAbs = t.gastos - gustosAbs + t.abonosTarjeta;
  const ahorroAbs = Math.max(0, t.ahorrado);
  const necesidades = (necesidadesAbs / t.ingresos) * 100;
  const gustos = (gustosAbs / t.ingresos) * 100;
  const ahorro = (ahorroAbs / t.ingresos) * 100;

  // Resumen: lo que más se aleja de la meta
  const fuera: string[] = [];
  if (necesidades > 55) fuera.push(`necesidades (${pct(necesidades)} de 50%)`);
  if (gustos > 33) fuera.push(`gustos (${pct(gustos)} de 30%)`);
  if (ahorro < 17) fuera.push(`ahorro (${pct(ahorro)} de 20%)`);
  const resumen = fuera.length === 0
    ? 'Cumples la regla: tus gastos y tu ahorro están dentro de las metas.'
    : `Fuera de la meta: ${fuera.join(', ')}.`;
  const tone: InsightTone = fuera.length === 0 ? 'good' : fuera.length === 1 ? 'warn' : 'bad';
  return { necesidades, gustos, ahorro, resumen, tone };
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
  const ref = period.partial ? 'a esta misma fecha del mes pasado' : 'el mes anterior';
  const dias = Math.max(1, Math.round((period.to.getTime() - period.from.getTime()) / 86400000));

  // ================= Ingresos =================
  if (cur.ingresos <= 0) {
    insights.push({
      id: 'sin-ingreso', section: 'Ingresos', tone: 'tip', title: 'Sin ingresos registrados',
      text: 'Registra tu salario y otros ingresos en Registro como Ingreso para comparar cuánto entra contra cuánto sale.',
    });
  } else {
    const fuente = cur.ingresoPrincipal && cur.ingresosCount > 1
      ? ` La principal fue "${cur.ingresoPrincipal.name}" (${pct((cur.ingresoPrincipal.total / cur.ingresos) * 100)}).`
      : '';
    insights.push({
      id: 'ingresos', section: 'Ingresos', tone: 'tip', title: `Ingresaron ${money(cur.ingresos)}`,
      text: `En ${cur.ingresosCount} ${cur.ingresosCount === 1 ? 'registro' : 'registros'}.${fuente}`,
    });
    if (prev.ingresos > 0) {
      const diff = ((cur.ingresos - prev.ingresos) / prev.ingresos) * 100;
      if (Math.abs(diff) >= 10) {
        insights.push({
          id: 'ingresos-vs', section: 'Ingresos', tone: diff > 0 ? 'good' : 'warn',
          title: `Tus ingresos ${diff > 0 ? 'subieron' : 'bajaron'} ${pct(Math.abs(diff))}`,
          text: `${money(cur.ingresos)} contra ${money(prev.ingresos)} ${ref}.`,
        });
      }
    }

    // Balance: ingresos contra gastos normales y pagos de tarjeta
    const salidas = cur.gastos + cur.abonosTarjeta;
    const balance = cur.ingresos - salidas;
    const gastoPct = (salidas / cur.ingresos) * 100;
    insights.push({
      id: 'balance', section: 'Ingresos',
      tone: balance < 0 ? 'bad' : gastoPct > 80 ? 'warn' : 'good',
      title: balance < 0 ? 'Gastaste más de lo que ingresó' : `Gastaste el ${pct(gastoPct)} de tus ingresos`,
      text: balance < 0
        ? `Salieron ${money(salidas)} entre gastos y pagos de tarjeta: ${money(-balance)} por encima de tus ingresos.`
        : `Entre gastos y pagos de tarjeta salieron ${money(salidas)}; te quedaron ${money(balance)}.`,
    });
  }

  // ================= Gastos (sin compras con tarjeta) =================
  if (cur.gastos > 0) {
    insights.push({
      id: 'gastos', section: 'Gastos', tone: 'tip', title: `Gastaste ${money(cur.gastos)} sin contar tarjetas`,
      text: `En ${cur.gastosCount} registros; un promedio de ${money(cur.gastos / dias)} por día.`,
    });
    if (cur.mayorGasto) {
      insights.push({
        id: 'mayor-gasto', section: 'Gastos', tone: 'tip', title: `Tu gasto más grande: ${money(cur.mayorGasto.amount)}`,
        text: `"${cur.mayorGasto.name}", el ${pct((cur.mayorGasto.amount / cur.gastos) * 100)} de tus gastos del periodo.`,
      });
    }
    if (cur.frecuente && cur.frecuente.count >= 3) {
      insights.push({
        id: 'frecuente', section: 'Gastos', tone: 'tip', title: `${cur.frecuente.label} es tu gasto más frecuente`,
        text: `Lo registraste ${cur.frecuente.count} veces. Los gastos pequeños y repetidos suman rápido.`,
      });
    }
  }
  if (prev.gastos > 0 && cur.gastos > 0) {
    const diff = ((cur.gastos - prev.gastos) / prev.gastos) * 100;
    if (Math.abs(diff) >= 10) {
      insights.push({
        id: 'vs-anterior', section: 'Gastos', tone: diff > 0 ? 'warn' : 'good',
        title: `Gastaste ${pct(Math.abs(diff))} ${diff > 0 ? 'más' : 'menos'} que el mes anterior`,
        text: `${money(cur.gastos)} contra ${money(prev.gastos)} ${ref} (sin tarjetas).`,
      });
    }
  }
  const top = cur.categorias[0];
  if (top && cur.categorias.length > 1 && top.percentage >= 35) {
    insights.push({
      id: 'top-cat', section: 'Gastos', tone: 'tip', title: `${top.label} concentra tu gasto`,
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
      id: 'alza-cat', section: 'Gastos', tone: 'warn', title: `${mayorAlza.label} subió ${money(mayorAlza.diff)}`,
      text: `Llevas ${money(mayorAlza.total)} en esta categoría, ${money(mayorAlza.diff)} más que ${ref}.`,
    });
  }

  // ================= Tarjetas de crédito =================
  if (cur.tarjetas > 0) {
    const detalle = cur.porTarjeta.length > 1
      ? ` ${cur.porTarjeta.map(c => `${c.name}: ${money(c.total)}`).join(' · ')}.`
      : '';
    insights.push({
      id: 'tarjetas', section: 'Tarjetas', tone: 'tip', title: `Compraste ${money(cur.tarjetas)} con tarjeta`,
      text: `${cur.tarjetasCount} ${cur.tarjetasCount === 1 ? 'compra' : 'compras'} en el periodo.${detalle}`,
    });
    if (prev.tarjetas > 0) {
      const diff = ((cur.tarjetas - prev.tarjetas) / prev.tarjetas) * 100;
      if (diff >= 20) {
        insights.push({
          id: 'tarjetas-vs', section: 'Tarjetas', tone: 'warn', title: `Usaste ${pct(diff)} más la tarjeta`,
          text: `${money(cur.tarjetas)} contra ${money(prev.tarjetas)} ${ref}.`,
        });
      }
    }
  }
  if (cur.abonosTarjeta > 0 || cur.abonosDeuda > 0) {
    const partes = [
      cur.abonosTarjeta > 0 ? `tarjetas ${money(cur.abonosTarjeta)}` : '',
      cur.abonosDeuda > 0 ? `deudas y obligaciones ${money(cur.abonosDeuda)}` : '',
    ].filter(Boolean).join(' · ');
    insights.push({
      id: 'abonos', section: 'Tarjetas', tone: 'good', title: `Pagaste ${money(cur.abonosTarjeta + cur.abonosDeuda)} de deudas`,
      text: `${partes.charAt(0).toUpperCase()}${partes.slice(1)}.`,
    });
  }

  // ================= Ahorros e inversiones =================
  if (cur.ahorrado > 0) {
    const tasa = cur.ingresos > 0 ? ` (${pct((cur.ahorrado / cur.ingresos) * 100)} de tus ingresos)` : '';
    insights.push({
      id: 'ahorro', section: 'Ahorros e inversiones', tone: 'good', title: `Llevaste ${money(cur.ahorrado)} a ahorros e inversiones`,
      text: `Es lo que pasaste de tus billeteras a ahorros e inversiones${tasa}.`,
    });
  } else if (cur.ahorrado < 0) {
    insights.push({
      id: 'ahorro', section: 'Ahorros e inversiones', tone: 'warn', title: `Retiraste ${money(-cur.ahorrado)} de ahorros e inversiones`,
      text: 'Sacaste más de lo que llevaste a ahorros e inversiones en este periodo.',
    });
  } else if (cur.ingresos > 0) {
    insights.push({
      id: 'ahorro', section: 'Ahorros e inversiones', tone: 'tip', title: 'No registraste ahorros ni inversiones',
      text: 'En este periodo no pasaste dinero de tus billeteras a ahorros o inversiones.',
    });
  }

  // Dentro de cada sección: primero lo urgente, luego advertencias, datos y lo positivo
  const order: Record<InsightTone, number> = { bad: 0, warn: 1, tip: 2, good: 3 };
  insights.sort((a, b) =>
    INSIGHT_SECTIONS.indexOf(a.section) - INSIGHT_SECTIONS.indexOf(b.section) || order[a.tone] - order[b.tone]);

  return {
    periodLabel: period.label,
    ingresos: cur.ingresos,
    gastos: cur.gastos,
    tarjetas: cur.tarjetas,
    ahorrado: cur.ahorrado,
    insights,
    regla: rule503020(cur),
  };
}
