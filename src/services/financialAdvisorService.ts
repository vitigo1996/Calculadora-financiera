// =============================================================
// Asesor financiero: analiza cómo se mueve el dinero del mes y
// genera consejos concretos sobre gastos, ahorro, deudas e inversión.
// Cálculos puros (sin React) para poder probarlos.
// Montos en la moneda base de la app.
// =============================================================
import { AppFinanceData } from '../models/finance';
import { CalculatedSummary, toBaseCurrency } from './financeCalculations';
import { getCategorySpendingBetween, CategorySpend } from './analyticsService';

/** Tono de un consejo: define su color e ícono. */
export type InsightTone = 'good' | 'warn' | 'bad' | 'tip';

export interface Insight {
  id: string;
  tone: InsightTone;
  title: string;
  text: string;
}

export interface FinancialAnalysis {
  ingresoMes: number;      // Ingreso de referencia del mes
  gastoMes: number;        // Gastado en lo que va del mes
  proyeccionMes: number;   // Gasto estimado al cierre del mes al ritmo actual
  ahorroPosible: number;   // Ingreso − gasto proyectado (puede ser negativo)
  insights: Insight[];
}

// Categorías de gustos o gastos opcionales (el 30% de la regla 50/30/20)
const GUSTOS = new Set([
  'restaurante', 'comida_rapida', 'domicilio', 'bebidas', 'licores', 'panaderia', 'snacks',
  'suscripciones', 'cine', 'eventos', 'salidas', 'juegos', 'hobbies', 'tiquetes', 'hospedaje',
  'paseos', 'tours', 'ropa', 'calzado', 'tecnologia', 'accesorios', 'regalos', 'online', 'compras',
  'belleza', 'peluqueria', 'gimnasio', 'celebraciones', 'apps'
]);

const pct = (v: number) => `${Math.round(v)}%`;
// Número con un decimal y coma decimal (formato colombiano)
const dec = (v: number) => v.toFixed(1).replace('.', ',');

/**
 * Analiza el mes en curso y devuelve indicadores y consejos.
 * @param money  Formateador de montos para los textos.
 * @param walletTotal Saldo total en billeteras (moneda base).
 */
export function analyzeFinances(
  data: AppFinanceData,
  summary: CalculatedSummary,
  walletTotal: number,
  money: (v: number) => string,
  now: Date = new Date()
): FinancialAnalysis {
  const insights: Insight[] = [];
  const monthStart = new Date(now.getFullYear(), now.getMonth(), 1);
  const day = now.getDate();
  const daysInMonth = new Date(now.getFullYear(), now.getMonth() + 1, 0).getDate();

  // ---------- Ingresos del mes ----------
  // Se usa el mayor entre el ingreso registrado este mes y el ingreso configurado
  let ingresoRegistrado = 0;
  for (const mov of data.expenseMovements || []) {
    if ((mov.type || 'expense') !== 'income') continue;
    const d = new Date(mov.date);
    if (d >= monthStart && d <= now) ingresoRegistrado += toBaseCurrency(mov.amount, mov.moneda, data);
  }
  const ingresoMes = Math.max(ingresoRegistrado, summary.ingresos.p1Income || 0);

  // ---------- Gasto del mes y ritmo ----------
  const categorias: CategorySpend[] = getCategorySpendingBetween(data, monthStart, now);
  const gastoMes = categorias.reduce((s, c) => s + c.total, 0);
  const proyeccionMes = day > 0 ? (gastoMes / day) * daysInMonth : gastoMes;
  const ahorroPosible = ingresoMes - proyeccionMes;

  // Mismo periodo del mes anterior (del 1 al mismo día)
  const prevStart = new Date(now.getFullYear(), now.getMonth() - 1, 1);
  const prevEnd = new Date(now.getFullYear(), now.getMonth() - 1, Math.min(day, new Date(now.getFullYear(), now.getMonth(), 0).getDate()), 23, 59, 59);
  const gastoPrev = getCategorySpendingBetween(data, prevStart, prevEnd).reduce((s, c) => s + c.total, 0);

  if (ingresoMes <= 0) {
    insights.push({
      id: 'sin-ingreso', tone: 'tip', title: 'Registra tus ingresos',
      text: 'Sin ingresos no puedo medir cuánto de tu dinero se va en gastos. Configura tu ingreso o regístralo en Registro como Ingreso.'
    });
  } else if (gastoMes > 0) {
    const ratio = (proyeccionMes / ingresoMes) * 100;
    if (ratio > 100) {
      insights.push({
        id: 'ritmo', tone: 'bad', title: 'Vas a gastar más de lo que ganas',
        text: `Al ritmo actual cerrarías el mes con gastos de ${money(proyeccionMes)} (${pct(ratio)} de tu ingreso). Reduce gastos opcionales los próximos días para no tocar tus ahorros.`
      });
    } else if (ratio > 80) {
      insights.push({
        id: 'ritmo', tone: 'warn', title: 'Ritmo de gasto alto',
        text: `Proyectas gastar ${pct(ratio)} de tu ingreso este mes. Lo ideal es dejar al menos el 20% para ahorro e inversión.`
      });
    } else {
      insights.push({
        id: 'ritmo', tone: 'good', title: 'Buen ritmo de gasto',
        text: `Proyectas gastar ${pct(ratio)} de tu ingreso. Podrías ahorrar cerca de ${money(ahorroPosible)} este mes.`
      });
    }
  }

  // ---------- Comparación con el mes anterior ----------
  if (gastoPrev > 0 && gastoMes > 0) {
    const diff = ((gastoMes - gastoPrev) / gastoPrev) * 100;
    if (diff >= 15) {
      insights.push({
        id: 'vs-anterior', tone: 'warn', title: `Gastas ${pct(diff)} más que el mes pasado`,
        text: `Al día ${day} llevas ${money(gastoMes)}; el mes pasado, a esta fecha, llevabas ${money(gastoPrev)}.`
      });
    } else if (diff <= -10) {
      insights.push({
        id: 'vs-anterior', tone: 'good', title: `Gastas ${pct(-diff)} menos que el mes pasado`,
        text: `Al día ${day} llevas ${money(gastoMes)} contra ${money(gastoPrev)} del mes anterior. Destina esa diferencia a ahorro.`
      });
    }
  }

  // ---------- Categoría principal ----------
  const top = categorias[0];
  if (top && gastoMes > 0 && top.percentage >= 35 && categorias.length > 1) {
    insights.push({
      id: 'top-cat', tone: GUSTOS.has(top.id) ? 'warn' : 'tip', title: `${top.label} concentra tu gasto`,
      text: `Es el ${pct(top.percentage)} de lo que llevas del mes (${money(top.total)}). ${GUSTOS.has(top.id) ? 'Ponle un tope mensual a esta categoría.' : 'Revisa si puedes negociar o reducir este gasto.'}`
    });
  }

  // ---------- Regla 50/30/20 ----------
  if (ingresoMes > 0 && gastoMes > 0) {
    const gustos = categorias.filter(c => GUSTOS.has(c.id)).reduce((s, c) => s + c.total, 0);
    const gustosProy = day > 0 ? (gustos / day) * daysInMonth : gustos;
    const gustosPct = (gustosProy / ingresoMes) * 100;
    if (gustosPct > 30) {
      const exceso = gustosProy - ingresoMes * 0.3;
      insights.push({
        id: 'gustos', tone: 'warn', title: 'Gastos opcionales por encima del 30%',
        text: `Restaurantes, salidas, compras y similares llegarían al ${pct(gustosPct)} de tu ingreso. Bajar ${money(exceso)} te deja en el 30% recomendado.`
      });
    }
  }

  // ---------- Gastos fijos del presupuesto ----------
  const fijos = summary.presupuesto.m7_totalGastos || 0;
  if (ingresoMes > 0 && fijos > 0) {
    const fijosPct = (fijos / ingresoMes) * 100;
    if (fijosPct > 50) {
      insights.push({
        id: 'fijos', tone: fijosPct > 70 ? 'bad' : 'warn', title: 'Tus gastos fijos pesan mucho',
        text: `Vivienda, obligaciones y tarjetas suman ${money(fijos)} (${pct(fijosPct)} del ingreso). Lo sano es no pasar del 50%; revisa créditos o servicios que puedas recortar.`
      });
    }
  }

  // ---------- Deudas y cuotas ----------
  const porPagar = (data.deudaItems || [])
    .filter(d => d.tipo === 'por_pagar')
    .reduce((s, d) => s + toBaseCurrency(d.monto || 0, d.moneda, data), 0);
  const cuotas = summary.presupuesto.m6_obligaciones + summary.presupuesto.m5_tarjetas;
  if (ingresoMes > 0 && cuotas > 0) {
    const cuotasPct = (cuotas / ingresoMes) * 100;
    if (cuotasPct > 30) {
      insights.push({
        id: 'endeudamiento', tone: cuotasPct > 40 ? 'bad' : 'warn', title: `Endeudamiento del ${pct(cuotasPct)}`,
        text: `Las cuotas de créditos y tarjetas suman ${money(cuotas)} al mes. Evita nuevas deudas hasta bajar del 30% y abona primero a la de mayor interés.`
      });
    }
  }
  if (porPagar > 0 && ingresoMes > 0) {
    const meses = porPagar / ingresoMes;
    insights.push({
      id: 'deuda-total', tone: meses > 6 ? 'warn' : 'tip', title: `Debes ${money(porPagar)} en total`,
      text: `Equivale a ${dec(meses)} meses de ingreso. ${ahorroPosible > 0 ? `Si abonas parte de tu ahorro posible (${money(ahorroPosible)}), la reduces más rápido.` : 'Registra sus cuotas en Obligaciones para tenerlas en el presupuesto.'}`
    });
  }

  // ---------- Fondo de emergencia ----------
  const ahorros = walletTotal + (summary.portafolio.totalPortafolio || 0);
  const gastoMensualRef = Math.max(fijos, proyeccionMes);
  if (gastoMensualRef > 0) {
    const mesesCubiertos = ahorros / gastoMensualRef;
    if (mesesCubiertos < 3) {
      insights.push({
        id: 'emergencia', tone: mesesCubiertos < 1 ? 'bad' : 'warn', title: 'Fondo de emergencia corto',
        text: `Tu dinero cubre ${dec(mesesCubiertos)} meses de gastos. La meta es de 3 a 6 meses (${money(gastoMensualRef * 3)} – ${money(gastoMensualRef * 6)}).`
      });
    } else if (mesesCubiertos <= 6) {
      insights.push({
        id: 'emergencia', tone: 'good', title: 'Fondo de emergencia sano',
        text: `Tu dinero cubre ${dec(mesesCubiertos)} meses de gastos. Lo que ahorres de aquí en adelante puede ir a inversión.`
      });
    } else {
      insights.push({
        id: 'emergencia', tone: 'tip', title: 'Pon a trabajar tu dinero',
        text: `Tienes para ${mesesCubiertos.toFixed(0)} meses de gastos. Deja 6 meses como respaldo y lleva el resto a inversiones con mejor rendimiento.`
      });
    }
  }

  // ---------- Dinero quieto en billeteras ----------
  if (gastoMensualRef > 0 && walletTotal > gastoMensualRef * 2) {
    insights.push({
      id: 'billeteras', tone: 'tip', title: 'Mucho dinero en billeteras',
      text: `Tienes ${money(walletTotal)} disponible, más de dos meses de gastos. Pasa una parte a Portafolio (CDT, fondo o bolsillo con rendimiento).`
    });
  }

  // ---------- Diversificación del portafolio ----------
  const port = summary.portafolio;
  const mayor = (port.items || []).reduce((m: { label: string; percentage: number } | null, it: { label: string; percentage: number }) => (!m || it.percentage > m.percentage ? it : m), null);
  if (mayor && port.items.length > 1 && mayor.percentage >= 70) {
    insights.push({
      id: 'diversificar', tone: 'tip', title: 'Diversifica tu portafolio',
      text: `${mayor.label} es el ${pct(mayor.percentage)} de tu portafolio. Repartir entre varios activos reduce el riesgo.`
    });
  } else if (port.items.length === 0 && ingresoMes > 0) {
    insights.push({
      id: 'diversificar', tone: 'tip', title: 'Empieza a invertir',
      text: `Aún no tienes ahorros ni inversiones en Portafolio. Separar el 10% de tu ingreso (${money(ingresoMes * 0.1)}) cada mes es un buen inicio.`
    });
  }

  // ---------- Suscripciones ----------
  const subs = summary.suscripciones.totalMonthly || 0;
  if (ingresoMes > 0 && subs / ingresoMes > 0.05) {
    insights.push({
      id: 'suscripciones', tone: 'tip', title: 'Revisa tus suscripciones',
      text: `Pagas ${money(subs)} al mes (${pct((subs / ingresoMes) * 100)} del ingreso). Cancela las que no uses o compártelas.`
    });
  }

  // Orden: primero lo urgente, luego advertencias, consejos y lo positivo
  const order: Record<InsightTone, number> = { bad: 0, warn: 1, tip: 2, good: 3 };
  insights.sort((a, b) => order[a.tone] - order[b.tone]);

  return { ingresoMes, gastoMes, proyeccionMes, ahorroPosible, insights };
}
