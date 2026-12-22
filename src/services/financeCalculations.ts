import {
  AppFinanceData,
  CreditCardPurchase,
  CreditCardItem,
  ObligationItem
} from '../models/finance';

/** Ítem del portafolio con su valor en moneda base y su proporción. */
interface PortfolioSlice {
  id: string;
  label: string;
  valorCOP: number;
  color: string;
  percentage: number;
}

export interface CalculatedSummary {
  ingresos: {
    principal: number;   // Ingreso mensual del aportante principal en moneda base
    ratioPrincipal: number;     // Proporción que aporta el principal a los gastos compartidos
    isShared: boolean;
  };
  presupuesto: {
    m4_vivienda: number;
    m5_tarjetas: number;
    m6_obligaciones: number;
    m7_totalGastos: number;
  };
  portafolio: {
    totalPortafolio: number;
    items: PortfolioSlice[];
  };
}

export function calculateCardPurchasesTotal(cc: CreditCardItem): number {
  const totalPurchases = (cc.purchases || []).reduce((sum, p) => sum + (p.amount || 0), 0);
  const totalPayments = (cc.payments || []).reduce((sum, pay) => sum + (pay.amount || 0), 0);
  return Math.max(0, totalPurchases - totalPayments);
}

/** Información de cuotas de una compra de tarjeta. */
interface PurchaseInstallmentInfo {
  installments: number;   // Total de cuotas (1 = contado)
  quota: number;          // Cuota mensual fija = monto / cuotas
  paid: number;           // Monto abonado a la compra con pagos desde "Registro"
  remaining: number;      // Saldo pendiente de la compra
  currentInstallment: number; // Cuota que se está pagando (1..installments)
  paidInstallments: number;   // Cuotas completas ya pagadas
  finished: boolean;      // Compra totalmente pagada
}

/** Compra diferida a más de una cuota. */
export function isInstallmentPurchase(p: CreditCardPurchase): boolean {
  return (p.installments || 1) > 1;
}

/**
 * Calcula el estado de cuotas de una compra. No depende de la fecha:
 * el avance solo cambia cuando se registra un pago a la tarjeta desde "Registro".
 */
export function getPurchaseInstallmentInfo(p: CreditCardPurchase): PurchaseInstallmentInfo {
  const installments = Math.max(1, Math.floor(p.installments || 1));
  const amount = Math.max(0, p.amount || 0);
  const quota = amount / installments;
  const paid = Math.min(amount, Math.max(0, p.paidAmount || 0));
  const remaining = Math.max(0, amount - paid);
  // Tolerancia de 1 peso por redondeos en la división
  const paidInstallments = quota > 0 ? Math.min(installments, Math.floor((paid + 1) / quota)) : installments;
  const finished = remaining <= 1;
  return {
    installments,
    quota,
    paid,
    remaining,
    paidInstallments,
    currentInstallment: Math.min(installments, paidInstallments + 1),
    finished
  };
}

/**
 * Pago del mes según el modelo anterior (corte de facturación / total pendiente).
 * Se aplica a las compras de contado.
 */
function calculateLegacyPaymentDue(cc: CreditCardItem): number {
  const totalPurchases = (cc.purchases || []).reduce((sum, p) => sum + (p.amount || 0), 0);
  const totalPayments = (cc.payments || []).reduce((sum, pay) => sum + (pay.amount || 0), 0);

  if (totalPurchases === 0) {
    return 0;
  }

  if (cc.billingCutoffAmount !== undefined && cc.billingCutoffAmount > 0) {
    const preCutoffPurchasesSum = (cc.purchases || []).filter(p => !p.isAfterCutoff).reduce((sum, p) => sum + (p.amount || 0), 0);
    if (preCutoffPurchasesSum === 0) {
      return calculateCardPurchasesTotal(cc);
    }
    const paymentsSinceCutoff = Math.max(0, totalPayments - (cc.cutoffBasePayments || 0));
    const effectiveCutoff = Math.min(preCutoffPurchasesSum, cc.billingCutoffAmount);
    const cutoffRemaining = Math.max(0, effectiveCutoff - paymentsSinceCutoff);
    if (cutoffRemaining > 0) {
      return cutoffRemaining;
    }
    // Si la deuda facturada en el corte ya se pagó en su totalidad, continuar con lo que siga activo en la deuda
    return calculateCardPurchasesTotal(cc);
  }

  return calculateCardPurchasesTotal(cc);
}

/**
 * Pago del mes de una tarjeta (valor que entra al presupuesto):
 * - Compras en cuotas: suma de la cuota mensual fija de cada compra no pagada
 *   (no cambia por las cuotas que falten ni por el saldo; solo baja la última cuota si queda menos).
 * - Compras de contado: cálculo anterior (corte de facturación / saldo pendiente).
 */
export function calculateCardPaymentDue(cc: CreditCardItem): number {
  const purchases = cc.purchases || [];
  const installmentPurchases = purchases.filter(isInstallmentPurchase);
  if (installmentPurchases.length === 0) return calculateLegacyPaymentDue(cc);

  // Cuotas del mes de las compras diferidas
  let installmentsDue = 0;
  let allocatedToInstallments = 0;
  for (const p of installmentPurchases) {
    const info = getPurchaseInstallmentInfo(p);
    allocatedToInstallments += info.paid;
    if (!info.finished) installmentsDue += Math.min(info.quota, info.remaining);
  }

  // Compras de contado: se descuentan de los pagos lo ya abonado a compras en cuotas
  const totalPayments = (cc.payments || []).reduce((sum, pay) => sum + (pay.amount || 0), 0);
  const cashCard: CreditCardItem = {
    ...cc,
    purchases: purchases.filter(p => !isInstallmentPurchase(p)),
    payments: [{ id: 'agg', amount: Math.max(0, totalPayments - allocatedToInstallments), date: '' }],
    cutoffBasePayments: cc.cutoffBasePayments !== undefined
      ? Math.max(0, cc.cutoffBasePayments - allocatedToInstallments)
      : undefined
  };
  return installmentsDue + calculateLegacyPaymentDue(cashCard);
}

/**
 * Convierte un monto en la moneda del registro a la moneda base configurada en la app.
 * Registros sin moneda se asumen en COP.
 */
export function toBaseCurrency(amount: number, moneda: 'COP' | 'USD' | undefined, data: AppFinanceData): number {
  return convertToBase(amount || 0, moneda || 'COP', data.baseCurrency || 'COP', data.dolarRate || 3600);
}

/** Cuota mensual configurada de una obligación (en su moneda). */
export function obligationMonthlyAmount(ob: ObligationItem): number {
  return ob.totalAmount || 0;
}

export function calculateAllFinances(data: AppFinanceData): CalculatedSummary {
  // Todos los totales se expresan en la moneda base (conversión COP/USD con la tasa vigente)
  const toBase = (amount: number, moneda?: 'COP' | 'USD') => toBaseCurrency(amount, moneda, data);
  const activePeople = (data.people || []).filter((p, idx) => idx === 0 ? true : (p.enabled && (p.monthlyIncome || 0) > 0));
  const isShared = data.mode === 'shared' && activePeople.length > 1;
  const p1 = activePeople[0];
  const totalIncome = activePeople.reduce((sum, p) => sum + toBase(p.monthlyIncome || 0, p.moneda), 0);
  const p1Income = p1 ? toBase(p1.monthlyIncome || 0, p1.moneda) : 0;

  // Proporción del principal en los gastos compartidos según el método de reparto
  let h4 = 1.0;
  if (isShared) {
    const splitMethod = data.expenseSplitMethod || 'proportional';
    if (splitMethod === 'equal') {
      h4 = 1.0 / activePeople.length;
    } else {
      h4 = totalIncome > 0 ? p1Income / totalIncome : 1.0;
    }
  }
  const myShare = (amount: number, shared?: boolean) => (shared !== false && isShared ? amount * h4 : amount);

  // Vivienda: parte del principal de cada gasto
  const m4_vivienda = (data.housingExpenses || []).reduce(
    (sum, item) => sum + myShare(toBase(item.totalAmount || 0, item.moneda), item.isShared), 0);

  // Obligaciones: cuota mensual (parte del principal)
  const m6_obligaciones = (data.obligations || []).reduce(
    (sum, ob) => sum + myShare(toBase(obligationMonthlyAmount(ob), ob.moneda), ob.isShared), 0);

  // Tarjetas de crédito: pago del mes de cada tarjeta
  const m5_tarjetas = (data.creditCards || []).reduce(
    (sum, cc) => sum + toBase(calculateCardPaymentDue(cc) || 0, cc.moneda), 0);

  // Portafolio: valor en moneda base y proporción de cada activo
  const distinctPalette = [
    '#3b82f6', '#10b981', '#f59e0b', '#8b5cf6',
    '#ec4899', '#06b6d4', '#f97316', '#14b8a6', '#6366f1'
  ];
  const portItems = (data.portfolioItems || []).map((item, idx) => ({
    id: item.id,
    label: item.nombre,
    valorCOP: toBase(item.saldo || 0, item.moneda),
    color: distinctPalette[idx % distinctPalette.length]
  }));
  const totalPortafolio = portItems.reduce((sum, item) => sum + item.valorCOP, 0);

  return {
    ingresos: { principal: p1Income, ratioPrincipal: h4, isShared },
    presupuesto: {
      m4_vivienda,
      m5_tarjetas,
      m6_obligaciones,
      m7_totalGastos: m4_vivienda + m6_obligaciones + m5_tarjetas
    },
    portafolio: {
      totalPortafolio,
      items: portItems.map(item => ({
        ...item,
        percentage: totalPortafolio > 0 ? (item.valorCOP / totalPortafolio) * 100 : 0
      }))
    }
  };
}

export function convertToBase(
  amount: number,
  itemCurrency: 'COP' | 'USD' = 'COP',
  baseCurrency: 'COP' | 'USD' = 'COP',
  dolarRate: number = 3600
): number {
  if (itemCurrency === baseCurrency) return amount;
  if (itemCurrency === 'USD' && baseCurrency === 'COP') return amount * dolarRate;
  if (itemCurrency === 'COP' && baseCurrency === 'USD') return dolarRate > 0 ? amount / dolarRate : 0;
  return amount;
}

/** Nombre de una tarjeta con el prefijo "Tarjeta" una sola vez ('Visa' y 'Tarjeta Visa' → 'Tarjeta Visa'). */
export function cardLabel(name: string = ''): string {
  return `Tarjeta ${name.trim().replace(/^(tarjeta(\s+|$))+/i, '')}`.trim();
}

export function formatCurrency(amount: number, currency: 'COP' | 'USD' = 'COP'): string {
  if (currency === 'USD') {
    return `$${amount.toLocaleString('es-CO', { minimumFractionDigits: 0, maximumFractionDigits: 2 })}`;
  }
  return `$${Math.round(amount || 0).toLocaleString('es-CO')}`;
}

/**
 * Parsea de forma segura cualquier formato de fecha de compra:
 * - Cadenas ISO (ej. 2026-09-28T...)
 * - Fechas con barras o guiones (ej. 28/09/2026, 28-09-2026, 2026/09/28)
 * - Fechas en español (ej. '28 de sept', '28 sept', '28 sep.', '28 de septiembre de 2026')
 * - Timestamps numéricos o en ID (ej. 'p-1727500000000')
 */
export function parsePurchaseDate(dateStr?: string | number, id?: string): Date | null {
  if (typeof dateStr === 'number') {
    const d = new Date(dateStr > 1e11 ? dateStr : dateStr * 1000);
    if (!isNaN(d.getTime())) return d;
  }

  if (typeof dateStr === 'string' && dateStr.trim()) {
    const trimmed = dateStr.trim();

    // Timestamp numérico en cadena
    if (/^\d{10,13}$/.test(trimmed)) {
      const ts = parseInt(trimmed, 10);
      const d = new Date(ts > 1e11 ? ts : ts * 1000);
      if (!isNaN(d.getTime())) return d;
    }

    // Mapa de meses en español
    const monthsMap: Record<string, number> = {
      ene: 0, enero: 0,
      feb: 1, febrero: 1,
      mar: 2, marzo: 2,
      abr: 3, abril: 3,
      may: 4, mayo: 4,
      jun: 5, junio: 5,
      jul: 6, julio: 6,
      ago: 7, agosto: 7,
      sep: 8, sept: 8, septiembre: 8,
      oct: 9, octubre: 9,
      nov: 10, noviembre: 10,
      dic: 11, diciembre: 11
    };

    // Formato DD/MM/YYYY o DD-MM-YYYY
    const dmy = trimmed.match(/^(\d{1,2})[/-](\d{1,2})[/-](\d{2,4})$/);
    if (dmy) {
      const day = parseInt(dmy[1], 10);
      const month = parseInt(dmy[2], 10) - 1;
      let year = parseInt(dmy[3], 10);
      if (year < 100) year += 2000;
      return new Date(year, month, day);
    }

    // Formato YYYY/MM/DD o YYYY-MM-DD (solo la fecha; con hora, como en ISO, se usa la lectura nativa
    // para no perder la hora: así el orden del registro respeta cuándo se agregó cada compra)
    const ymd = trimmed.match(/^(\d{4})[/-](\d{1,2})[/-](\d{1,2})$/);
    if (ymd) {
      const year = parseInt(ymd[1], 10);
      const month = parseInt(ymd[2], 10) - 1;
      const day = parseInt(ymd[3], 10);
      return new Date(year, month, day);
    }

    // Formato en español: '28 de sept', '28 sept 2026', '28 de septiembre de 2026'
    const cleanSp = trimmed.toLowerCase().replace(/[.,]/g, '').replace(/\s+/g, ' ');
    const spMatch = cleanSp.match(/^(\d{1,2})\s*(?:de\s+)?([a-z]+)(?:\s*(?:de\s+)?(\d{2,4}))?$/);
    if (spMatch) {
      const day = parseInt(spMatch[1], 10);
      const mStr = spMatch[2];
      const yStr = spMatch[3];
      if (monthsMap[mStr] !== undefined) {
        let year = yStr ? parseInt(yStr, 10) : new Date().getFullYear();
        if (year < 100) year += 2000;
        return new Date(year, monthsMap[mStr], day);
      }
    }

    // Intento nativo estándar (ISO 8601, UTC, etc.)
    const directDate = new Date(trimmed);
    if (!isNaN(directDate.getTime())) {
      return directDate;
    }
  }

  // Si no hay fecha directa o falló, intentar extraer timestamp del ID (ej. 'p-1727500000000')
  if (id && typeof id === 'string') {
    const idMatch = id.match(/\b(\d{10,13})\b/);
    if (idMatch) {
      const ts = parseInt(idMatch[1], 10);
      const d = new Date(ts > 1e11 ? ts : ts * 1000);
      if (!isNaN(d.getTime())) return d;
    }
  }

  return null;
}

/**
 * Verifica si una fecha está dentro de los últimos N meses respecto a la fecha actual.
 * Si months es null/undefined/0 o <= 0, retorna true (sin límite).
 */
export function isWithinMonths(dateStr?: string, months?: number): boolean {
  if (!months || months <= 0) return true;
  if (!dateStr) return true;
  const d = parsePurchaseDate(dateStr);
  if (!d) return true;

  const now = new Date();
  const cutoff = new Date(now.getFullYear(), now.getMonth() - months, now.getDate(), 0, 0, 0, 0);
  return d >= cutoff;
}

/**
 * Tendencia aproximada del total disponible (suma de las cuentas de Billetera)
 * en los últimos `days` días: parte del total actual y descuenta hacia atrás
 * los ingresos, gastos y transferencias del Registro. Devuelve un valor por día
 * (el último es hoy), en la moneda base. Es solo una referencia visual.
 */
export function availableTrend(data: AppFinanceData, now: Date = new Date(), days = 30): number[] {
  const billetera = new Set((data.billeteraItems || []).map(b => b.id));
  const rawId = (id?: string) => (id || '').replace('portfolio:', '').replace('billetera:', '');
  const isBilletera = (id: string | undefined, kind?: 'billetera' | 'portfolio') =>
    kind ? kind === 'billetera' : !(id || '').startsWith('portfolio:') && billetera.has(rawId(id));

  // Cambio que cada movimiento produjo en el total de la Billetera
  const changes = (data.expenseMovements || []).map(m => {
    const amount = toBaseCurrency(m.amount || 0, m.moneda, data);
    const fromBilletera = isBilletera(m.sourceAccountId, m.sourceKind);
    let delta = 0;
    if (m.type === 'income') delta = fromBilletera ? amount : 0;
    else if (m.type === 'transfer') {
      const toBilletera = m.destKind ? m.destKind === 'billetera' : m.destinationType === 'account' && billetera.has(rawId(m.destinationId));
      delta = (toBilletera ? amount : 0) - (fromBilletera ? amount : 0);
    } else delta = fromBilletera ? -amount : 0;
    return { t: new Date(m.date).getTime(), delta };
  }).filter(c => c.delta !== 0 && !isNaN(c.t));

  const total = (data.billeteraItems || []).reduce((sum, b) => sum + toBaseCurrency(b.saldo || 0, b.moneda, data), 0);
  const points: number[] = [];
  for (let i = days; i >= 0; i--) {
    const endOfDay = new Date(now.getFullYear(), now.getMonth(), now.getDate() - i, 23, 59, 59, 999).getTime();
    const later = changes.reduce((sum, c) => sum + (c.t > endOfDay ? c.delta : 0), 0);
    points.push(total - later);
  }
  return points;
}
