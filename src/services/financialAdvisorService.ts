// =============================================================
// Análisis de finanzas: resume lo guardado en Registro para un mes
// calendario (el mes actual, del día 1 a hoy, o el mes anterior completo)
// y da un diagnóstico corto con recomendaciones.
//
// Qué se cuenta:
//  - Ingresos: los ingresos registrados que entran a una billetera.
//    Todos los porcentajes se calculan sobre ellos (no sobre el sueldo).
//  - Gastos: los gastos de Registro y las compras con tarjeta de crédito
//    (una compra a cuotas cuenta una vez, por su valor total). Los pagos a
//    tarjetas NO se cuentan (la compra ya está contada).
//  - Ahorro e inversión: transferencias de billeteras al portafolio,
//    menos lo retirado del portafolio. Las transferencias entre
//    billeteras no se cuentan.
//  - Pagos a deudas: abonos a deudas por pagar y a obligaciones
//    (ya incluidos en los gastos).
// Referencia: regla 50/30/20 (necesidades ≤ 50 %, gustos ≤ 30 %,
// ahorro ≥ 20 % de los ingresos).
// Montos en la moneda base de la app.
// =============================================================
import { AppFinanceData, ExpenseMovement } from '../models/finance';
import { toBaseCurrency, parsePurchaseDate } from './financeCalculations';
import { getCategorySpendingBetween, CategorySpend } from './analyticsService';
import { normalizeIconId } from '../components/ui/IconPicker';

export type AnalysisMonth = 'actual' | 'anterior';

export interface FinancialAnalysis {
  periodLabel: string;             // Solo el mes: 'Noviembre'
  partial: boolean;                // true si es el mes actual (aún no termina)
  diasMes: number;                 // Días del mes analizado
  diasTranscurridos: number;       // Días contados del periodo (hoy en el mes actual)
  ingresos: number;                // Ingresos registrados a billeteras
  gastos: number;                  // Gastos de Registro (sin pagos a tarjeta) + compras con tarjeta
  categorias: CategorySpend[];     // En qué se gastó, de mayor a menor
  necesidades: number;             // Gastos esenciales (vivienda, mercado, transporte, salud, deudas…)
  gustos: number;                  // Gastos no esenciales (restaurantes, compras, ocio, viajes…)
  ahorrado: number;                // Neto llevado a ahorros e inversiones
  pagosDeudas: number;             // Abonos a deudas y obligaciones (incluidos en gastos)
  deudaPendiente: number;          // Saldo que aún se debe hoy (deudas por pagar + obligaciones)
  promedioDiario: number;          // Gasto promedio por día del periodo
  proyeccion: number | null;       // Gasto estimado al cierre del mes (solo mes actual)
  mayorGasto: { name: string; amount: number; esencial: boolean } | null; // El gasto individual más grande
  hormiga: { count: number; total: number };           // Gastos pequeños (≤ 1 % de los ingresos)
}

export const MONTHS = ['Enero', 'Febrero', 'Marzo', 'Abril', 'Mayo', 'Junio', 'Julio', 'Agosto', 'Septiembre', 'Octubre', 'Noviembre', 'Diciembre'];

/** Categorías esenciales (necesidades). El resto se considera gusto. */
const NECESIDADES = new Set([
  'mercado',
  'arriendo', 'hipoteca', 'administracion', 'servicios', 'internet', 'celular', 'aseo', 'reparaciones',
  'gasolina', 'publico', 'apps', 'parqueadero', 'peajes', 'mantenimiento', 'seguro_vehiculo',
  'salud', 'farmacia', 'odontologia', 'optica', 'terapia',
  'cuidado_personal',
  'educacion', 'cursos', 'utiles',
  'hijos', 'familia', 'mascota',
  'trabajo', 'negocio', 'software', 'envios',
  'credito', 'tarjeta', 'impuestos', 'seguros', 'comisiones',
]);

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
  const deudasPorCobrar = new Set((data.deudaItems || []).filter(d => d.tipo === 'por_cobrar').map(d => d.id));
  let ingresos = 0, gastos = 0, ahorrado = 0, retirado = 0, pagosDeudas = 0, necesidades = 0;
  let mayorGasto: FinancialAnalysis['mayorGasto'] = null;
  const montos: number[] = [];
  const addGasto = (name: string, amount: number, icon: string | undefined, esDeuda: boolean) => {
    gastos += amount;
    montos.push(amount);
    const esencial = esDeuda || NECESIDADES.has(normalizeIconId(icon));
    if (esencial) necesidades += amount;
    if (!mayorGasto || amount > mayorGasto.amount) mayorGasto = { name, amount, esencial };
  };

  // Movimientos de Registro
  for (const mov of data.expenseMovements || []) {
    if (!inRange(new Date(mov.date))) continue;
    const amount = toBaseCurrency(mov.amount, mov.moneda, data);
    if (!(amount > 0)) continue;
    const type = mov.type || 'expense';
    const { src, dst } = kinds(data, mov);
    if (type === 'income') {
      if (src === 'billetera') ingresos += amount;
    } else if (type === 'transfer') {
      // Solo cuenta lo que pasa entre billeteras y ahorros/inversiones
      if (src === 'billetera' && dst === 'portfolio') ahorrado += amount;
      else if (src === 'portfolio' && dst === 'billetera') retirado += amount;
    } else if (mov.destinationType !== 'card') {
      const esDeuda = mov.destinationType === 'obligation' ||
        (mov.destinationType === 'deuda' && !deudasPorCobrar.has(mov.destinationId || ''));
      if (esDeuda) pagosDeudas += amount;
      addGasto(mov.name || 'Gasto', amount, mov.icon, esDeuda);
    }
  }

  // Compras con tarjeta registradas (valor total, una sola vez)
  for (const card of data.creditCards || []) {
    for (const p of card.purchases || []) {
      if (!inRange(parsePurchaseDate(p.date, p.id))) continue;
      const amount = toBaseCurrency(p.amount, p.moneda || card.moneda, data);
      if (amount > 0) addGasto(p.concept || 'Compra con tarjeta', amount, p.icon, false);
    }
  }

  // Lo que aún se debe hoy
  const deudaPendiente =
    (data.deudaItems || []).filter(d => d.tipo === 'por_pagar').reduce((s, d) => s + toBaseCurrency(d.monto || 0, d.moneda, data), 0) +
    (data.obligations || []).reduce((s, o) => s + toBaseCurrency(o.totalDebtBalance || 0, o.moneda || 'COP', data), 0);

  // Promedio diario y proyección al cierre (solo mes actual)
  const dias = partial ? now.getDate() : to.getDate();
  const diasMes = new Date(from.getFullYear(), from.getMonth() + 1, 0).getDate();
  const promedioDiario = dias > 0 ? gastos / dias : 0;

  // Gastos hormiga: pequeños y frecuentes (≤ 1 % de los ingresos)
  const umbral = ingresos * 0.01;
  const pequenos = umbral > 0 ? montos.filter(m => m <= umbral) : [];

  return {
    periodLabel: label,
    partial,
    diasMes,
    diasTranscurridos: dias,
    ingresos,
    gastos,
    categorias: getCategorySpendingBetween(data, from, to, true),
    necesidades,
    gustos: gastos - necesidades,
    ahorrado: ahorrado - retirado,
    pagosDeudas,
    deudaPendiente,
    promedioDiario,
    proyeccion: partial ? promedioDiario * diasMes : null,
    mayorGasto,
    hormiga: { count: pequenos.length, total: pequenos.reduce((s, v) => s + v, 0) },
  };
}

/** Un punto del diagnóstico: dato principal y recomendación corta. */
export interface Insight {
  key: 'gastos' | 'estructura' | 'ritmo' | 'ahorro' | 'deudas' | 'hormiga' | 'mayor';
  title: string;
  value: string;
  text: string;
  tone: 'good' | 'warn' | 'bad' | 'info';
}

/** Diagnóstico del mes como lo haría un asesor financiero. `fmt` da formato a los montos. */
export function buildInsights(a: FinancialAnalysis, fmt: (v: number) => string): Insight[] {
  const pct = (v: number) => `${Math.round(v)}%`;
  const out: Insight[] = [];
  const I = a.ingresos;

  // 1. Gastos frente a ingresos
  if (I <= 0) {
    out.push({
      key: 'gastos', title: 'Gastos', value: fmt(a.gastos), tone: 'info',
      text: a.gastos > 0
        ? 'No hay ingresos registrados este mes: registra lo que entra a tus billeteras para saber si tus gastos son sostenibles.'
        : 'Aún no hay ingresos ni gastos registrados en este mes.',
    });
  } else {
    const p = (a.gastos / I) * 100;
    out.push({
      key: 'gastos', title: 'Gastos', value: pct(p), tone: p <= 70 ? 'good' : p <= 90 ? 'warn' : 'bad',
      text: `Gastaste ${fmt(a.gastos)} de ${fmt(I)} que entraron. ` + (p <= 70
        ? 'Buen margen: te queda espacio para ahorrar.'
        : p <= 90
          ? 'Margen estrecho: cualquier imprevisto te deja sin colchón.'
          : p <= 100
            ? 'Casi todo lo que entra se va en gastos; revisa qué puedes recortar.'
            : `Gastas más de lo que entra (${fmt(a.gastos - I)} de más). Estás usando ahorros o deuda.`),
    });
  }

  // 2. Estructura del gasto (50/30/20)
  if (I > 0 && a.gastos > 0) {
    const pn = (a.necesidades / I) * 100;
    const pg = (a.gustos / I) * 100;
    const ok = pn <= 50 && pg <= 30;
    out.push({
      key: 'estructura', title: 'Necesidades y gustos', value: `${pct(pn)} · ${pct(pg)}`, tone: ok ? 'good' : pn > 60 || pg > 40 ? 'bad' : 'warn',
      text: `Necesidades ${pct(pn)} y gustos ${pct(pg)} de tus ingresos (ideal: 50% y 30%). ` + (ok
        ? 'Tu distribución es sana.'
        : pg > 30
          ? `Los gustos superan lo recomendado en ${fmt(a.gustos - I * 0.3)}; es el primer lugar para recortar.`
          : 'Tus gastos esenciales pesan mucho; revisa vivienda, transporte o deudas.'),
    });
  }

  // 3. Ritmo de gasto (promedio diario y proyección)
  if (a.gastos > 0) {
    if (a.partial && a.proyeccion != null) {
      const sobre = I > 0 ? (a.proyeccion / I) * 100 : null;
      out.push({
        key: 'ritmo', title: 'Ritmo de gasto', value: `${fmt(a.promedioDiario)}/día`,
        tone: sobre == null ? 'info' : sobre <= 80 ? 'good' : sobre <= 100 ? 'warn' : 'bad',
        text: `A este ritmo cerrarás el mes en ${fmt(a.proyeccion)}` + (sobre == null
          ? '.'
          : sobre <= 80
            ? `, el ${pct(sobre)} de lo que ha entrado. Vas bien.`
            : sobre <= 100
              ? `, el ${pct(sobre)} de lo que ha entrado. Vas justo: frena los gastos no necesarios.`
              : `, más de lo que ha entrado (${pct(sobre)}). ` + (I > a.gastos && a.diasMes > a.diasTranscurridos
                ? `Para no pasarte, gasta máximo ${fmt((I - a.gastos) / (a.diasMes - a.diasTranscurridos))} al día el resto del mes.`
                : 'Ya gastaste lo que entró: evita todo gasto que no sea esencial.')),
      });
    } else {
      out.push({
        key: 'ritmo', title: 'Ritmo de gasto', value: `${fmt(a.promedioDiario)}/día`, tone: 'info',
        text: `Ese fue tu gasto promedio diario. Úsalo como tope para el mes siguiente si quieres mantener o mejorar el resultado.`,
      });
    }
  }

  // 4. Ahorro e inversión
  if (I > 0) {
    const tasa = (a.ahorrado / I) * 100;
    const meta = I * 0.2;
    out.push({
      key: 'ahorro', title: 'Ahorro e inversión', value: fmt(a.ahorrado), tone: tasa >= 20 ? 'good' : tasa >= 10 ? 'warn' : 'bad',
      text: `${pct(Math.max(0, tasa))} de tus ingresos (meta: 20% = ${fmt(meta)}). ` + (tasa >= 20
        ? 'Cumples la meta; considera invertir el excedente.'
        : a.partial
          ? `Aparta ${fmt(meta - Math.max(0, a.ahorrado))} más antes de fin de mes para llegar a la meta.`
          : `Te faltaron ${fmt(meta - Math.max(0, a.ahorrado))}; programa el ahorro apenas recibas tus ingresos.`),
    });
  } else if (a.ahorrado !== 0) {
    out.push({ key: 'ahorro', title: 'Ahorro e inversión', value: fmt(a.ahorrado), tone: 'info', text: 'Registra tus ingresos para medir qué parte de ellos estás ahorrando.' });
  }

  // 5. Deudas
  if (a.deudaPendiente > 0 || a.pagosDeudas > 0) {
    let text: string;
    let tone: Insight['tone'];
    if (a.deudaPendiente <= 0) {
      text = `Abonaste ${fmt(a.pagosDeudas)} y ya no tienes deudas pendientes. Destina ese dinero al ahorro.`;
      tone = 'good';
    } else if (a.pagosDeudas > 0) {
      const meses = Math.ceil(a.deudaPendiente / a.pagosDeudas);
      text = `Abonaste ${fmt(a.pagosDeudas)}; aún debes ${fmt(a.deudaPendiente)}. Con abonos así terminarías en unos ${meses} ${meses === 1 ? 'mes' : 'meses'}.`;
      tone = meses <= 12 ? 'good' : 'warn';
    } else {
      text = `No registraste abonos y debes ${fmt(a.deudaPendiente)}. Prioriza pagar primero la de mayor interés.`;
      tone = 'bad';
    }
    if (I > 0 && a.pagosDeudas / I > 0.3) {
      text += ' Tus pagos de deuda superan el 30% de tus ingresos: evita endeudarte más.';
      tone = 'warn';
    }
    out.push({ key: 'deudas', title: 'Deudas', value: fmt(a.pagosDeudas), tone, text });
  }

  // 6. Gastos hormiga
  if (a.hormiga.count >= 5 && a.gastos > 0) {
    const ph = (a.hormiga.total / a.gastos) * 100;
    out.push({
      key: 'hormiga', title: 'Gastos pequeños', value: fmt(a.hormiga.total), tone: ph >= 10 ? 'warn' : 'info',
      text: `${a.hormiga.count} gastos pequeños suman el ${pct(ph)} de tus gastos. ` + (ph >= 10
        ? 'Son fáciles de recortar y su efecto se nota.'
        : 'Están bajo control.'),
    });
  }

  // 7. Peso del gasto más grande (solo si no es esencial: arriendo o mercado son fijos)
  if (a.mayorGasto && !a.mayorGasto.esencial && a.gastos > 0) {
    const pm = (a.mayorGasto.amount / a.gastos) * 100;
    if (pm >= 30) {
      out.push({
        key: 'mayor', title: 'Gasto concentrado', value: pct(pm), tone: 'warn',
        text: `"${a.mayorGasto.name}" es el ${pct(pm)} de tus gastos y no es esencial. Antes de una compra así, procura tenerla ahorrada en lugar de cargarla al mes.`,
      });
    }
  }

  return out;
}
