// =============================================================
// Análisis de finanzas de un mes calendario (el actual, del día 1 a hoy,
// o el anterior completo), solo con lo registrado en la app.
//
// Base de los porcentajes: los ingresos registrados en el mes.
//
//  - Presupuesto (método 50/30/20) frente a los ingresos del mes:
//    · Necesidades y gastos fijos (50%): lo que coincide por nombre con un gasto
//      de Vivienda o de Obligaciones, y los pagos a deudas y obligaciones.
//    · Gastos variables (30%): el resto de gastos (cuentas y compras con tarjeta).
//    · Ahorro e inversión (20%): lo que quedó en el portafolio en el mes.
//    No cuentan los pagos a tarjetas (la compra ya está contada) ni las transferencias.
//    Además: pagos fijos que aún no aparecen registrados en el mes.
//  - Ritmo de gasto: ingresos registrados en el mes frente a todos los gastos
//    registrados (compras con tarjeta por su valor total), con el día de mayor gasto.
//  - Ahorro e inversión: aportes (transferencias desde las cuentas), rendimientos
//    (ingresos a un activo) y pérdidas (todo lo que sale de un activo). Meta: 20%.
//  - Deudas: cuántas deudas por pagar (sección Deudas) tienen algún pago
//    registrado en el mes, con la proyección de su saldo al ritmo del abono del mes.
//  - Portafolio: saldo por tipo de activo (ahorro, inversión, fondo de emergencia),
//    dinero disponible en las cuentas y meses del presupuesto que cubre cada uno.
//  - Dinero del mes: lo que traías en las cuentas de meses anteriores y lo que
//    entró y salió de ellas en el mes (incluidos pagos de tarjeta y abonos).
//  - Mes anterior: los mismos totales del mes previo, para comparar.
// Montos en la moneda base de la app.
// =============================================================
import { AppFinanceData, ExpenseMovement, TipoActivo } from '../models/finance';
import { toBaseCurrency, parsePurchaseDate, calculateAllFinances } from './financeCalculations';
import { getCategorySpendingBetween, CategorySpend } from './analyticsService';
import { normalizeIconId } from '../components/ui/IconPicker';

export type AnalysisMonth = 'actual' | 'anterior';

const MONTHS = ['Enero', 'Febrero', 'Marzo', 'Abril', 'Mayo', 'Junio', 'Julio', 'Agosto', 'Septiembre', 'Octubre', 'Noviembre', 'Diciembre'];
const MONTHS_SHORT = ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sep', 'oct', 'nov', 'dic'];

// ---------------- Grupos de gasto ----------------

/** fijos = necesidades y gastos fijos, variables = gastos variables, ahorro = ahorro e inversión */
export type Seccion = 'fijos' | 'variables' | 'ahorro';

/** Método 50/30/20: parte de los ingresos del mes para cada grupo */
const METAS: Record<Seccion, number> = { fijos: 50, variables: 30, ahorro: 20 };
const META_AHORRO = METAS.ahorro;

/** Meses del presupuesto mensual que debe cubrir el fondo de emergencia */
const META_EMERGENCIA = 6;

// ---------------- Resultado ----------------

export type Status = 'good' | 'warn' | 'bad' | 'info';

type PorTipo = Record<TipoActivo, number>;

interface FinancialAnalysis {
  periodLabel: string;           // Solo el mes: 'Noviembre'
  partial: boolean;              // true si es el mes actual (aún no termina)
  diasMes: number;
  diasTranscurridos: number;
  ingresoBase: number;           // Ingresos registrados en el mes (base de los porcentajes)
  ingresoPerfil: number;         // Ingreso mensual configurado en Perfil (persona principal)
  cuentas: number;               // Saldo total de las cuentas hoy (dinero disponible)
  dinero: {                      // Movimiento de las cuentas en el mes analizado
    traias: number;              // Saldo aproximado de las cuentas al empezar el mes
    entro: number;               // Ingresos a las cuentas y dinero sacado del portafolio
    entroPortafolio: number;     // De lo anterior, lo sacado del portafolio
    salio: number;               // Todo lo que salió de las cuentas: gastos, pagos de tarjeta, abonos y ahorro
    pagosTarjeta: number;        // De lo anterior, pagos a tarjetas
    quedaMes: number;            // entro − salio
  };
  categorias: CategorySpend[];   // Gasto por categoría (diapositiva "Gastos del mes")
  gastosDetalle: {
    hormiga: { label: string; id: string; cantidad: number; total: number; promedio: number } | null;
    tarjeta: number;             // Compras con tarjeta del mes
    enCuotas: number;            // De ellas, las diferidas a más de una cuota
  };
  presupuesto: {
    secciones: Record<Seccion, { monto: number; pct: number; meta: number; status: Status }>; // pct: parte de los ingresos del mes
    total: number;               // Suma de los tres grupos
    pendientes: { name: string; tipo: 'vivienda' | 'obligacion'; monto: number; dia: number | null; vencido: boolean }[]; // Pagos fijos sin registrar en el mes
    fijosConfigurados: number;   // Cantidad de gastos de Vivienda y Obligaciones
  };
  ritmo: {
    ingresos: number;            // Ingresos registrados en el mes
    gastos: number;              // Gastos registrados en el mes (tarjetas por valor total)
    pct: number;                 // gastos / ingresos
    promedioDiario: number;
    promedioVariable: number;    // Gastos variables por día
    proyeccion: number | null;   // Gasto estimado al cierre (solo mes actual)
    ingresosAcum: number[];      // Acumulado por día
    gastosAcum: number[];
    diaMayor: { dia: number; monto: number } | null; // Día con más gasto
    diasConGasto: number;
    status: Status;
  };
  ahorro: {
    neto: number;
    pct: number;                 // neto / ingreso base
    meta: number;                // Meta fija de referencia (% del ingreso)
    status: Status;
    cuentas: { name: string; neto: number }[];
    entradas: number;            // Aportes: transferido desde las cuentas al portafolio
    rendimientos: number;        // Ingresos con destino a un activo
    perdidas: number;            // Todo lo que salió de un activo (a cuentas o en gastos)
    perdidasPorTipo: PorTipo;
    racha: number;               // Meses seguidos (hasta este) con ahorro positivo
    primerAporteDia: number | null;
    primerIngresoDia: number | null;
  };
  deudas: {
    pagadas: number;             // Deudas con algún pago registrado en el mes
    total: number;
    pct: number;                 // pagadas / total
    abonado: number;             // Total abonado a deudas en el mes
    porCobrar: { total: number; cantidad: number }; // Me deben
    items: {
      name: string;
      pagada: boolean;
      saldo: number;             // Saldo pendiente hoy
      pagadoMes: number;         // Abonado en el mes analizado
      cuotasRestantes: number | null; // Meses que faltan al ritmo del abono del mes (null sin abono)
      fin: string | null;        // Mes estimado en que termina: 'may 2028'
      mesesSinAbono: number | null; // Meses desde el último abono (null si nunca tuvo)
    }[];
  };
  portafolio: {
    total: number;
    porTipo: PorTipo;
    presupuestoMensual: number;  // Total mensual de Presupuesto (Vivienda + Obligaciones + tarjetas)
    metaEmergencia: number;      // Meses que debe cubrir el fondo de emergencia
    mesesCubiertos: number | null; // Meses que cubre el fondo (null sin presupuesto)
  };
  anterior: {                    // El mes previo al analizado, para comparar
    label: string;
    ingresos: number;
    gastos: number;
    gastosAlDia: number;         // Gastado hasta el mismo día del mes
    montos: Record<Seccion, number>;
    ahorroNeto: number;
    abonado: number;
    categorias: Record<string, number>;
  };
}

/** Rango de un mes calendario: offset 0 = el actual (del día 1 a hoy), 1 = el anterior, etc. */
function periodo(now: Date, offset: number): { from: Date; to: Date; label: string; partial: boolean } {
  if (offset === 0) {
    return { from: new Date(now.getFullYear(), now.getMonth(), 1), to: now, label: MONTHS[now.getMonth()], partial: true };
  }
  const from = new Date(now.getFullYear(), now.getMonth() - offset, 1);
  return {
    from,
    to: new Date(now.getFullYear(), now.getMonth() - offset + 1, 0, 23, 59, 59, 999),
    label: MONTHS[from.getMonth()],
    partial: false,
  };
}

/** Rango del mes calendario: el actual (del día 1 a hoy) o el anterior completo. */
export function getAnalysisPeriod(now: Date = new Date(), month: AnalysisMonth = 'actual') {
  return periodo(now, month === 'actual' ? 0 : 1);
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

/** Id sin prefijo de deuda/obligación ('o-123' → '123'). */
const rawId = (id?: string) => (id && /^[do]-/.test(id) ? id.slice(2) : id || '');

const norm = (t?: string) => (t || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/\s+/g, ' ').trim().toLowerCase();

// Palabras que no identifican el gasto ('pago de internet', 'cuota carro', 'abono al carro')
const RELLENO = new Set(['pago', 'pagos', 'cuota', 'cuotas', 'abono', 'abonos', 'de', 'del', 'la', 'las', 'el', 'los', 'a', 'al', 'en', 'por', 'para', 'y', 'mes', 'mensual']);

/** Palabras que identifican un nombre; si todas son de relleno, se usan todas. */
const claves = (t?: string) => {
  const ps = norm(t).split(' ').filter(Boolean);
  const cs = ps.filter(p => !RELLENO.has(p));
  return cs.length > 0 ? cs : ps;
};

/**
 * Un nombre del presupuesto y uno registrado se asocian si las palabras que identifican a uno
 * están todas en el otro: 'Internet' ↔ 'Pago de internet', 'Cuota carro' ↔ deuda 'Carro'.
 */
const mismoNombre = (a?: string, b?: string) => {
  const ca = claves(a);
  const cb = claves(b);
  if (ca.length === 0 || cb.length === 0) return false;
  return ca.every(p => cb.includes(p)) || cb.every(p => ca.includes(p));
};

/** Estado de un valor que debe alcanzar la meta. */
const statusMin = (pct: number, meta: number): Status => (pct >= meta ? 'good' : pct >= meta / 2 ? 'warn' : 'bad');

/** Todo lo registrado en un rango de fechas, agrupado para el análisis. */
function registroDelRango(data: AppFinanceData, from: Date, to: Date, dias: number) {
  const toBase = (v: number, m?: 'COP' | 'USD') => toBaseCurrency(v, m, data);
  const inRange = (d: Date | null) => !!d && !isNaN(d.getTime()) && d >= from && d <= to;
  const dayIdx = (d: Date) => Math.min(dias, Math.max(1, d.getDate())) - 1;

  // Necesidades y gastos fijos: coincide por nombre con un gasto de Vivienda u Obligaciones,
  // o es un pago a deudas/obligaciones; el resto va a gastos variables.
  const fijosNombres = [...(data.housingExpenses || []), ...(data.obligations || [])].map(h => h.name).filter(Boolean);
  const esFijo = (nombre?: string) => fijosNombres.some(f => mismoNombre(f, nombre));
  const tipoActivo = new Map((data.portfolioItems || []).map(p => [p.id, p.tipo && ['ahorro', 'inversion', 'emergencia'].includes(p.tipo) ? p.tipo : 'ahorro'] as const));

  const montos: Record<Seccion, number> = { fijos: 0, variables: 0, ahorro: 0 };
  const ingresosDia = new Array<number>(dias).fill(0);
  const gastosDia = new Array<number>(dias).fill(0);
  const gastos: { monto: number; categoria: string }[] = [];
  const porCuenta = new Map<string, number>();
  const pagados = new Set<string>();          // Nombres normalizados y ids de obligaciones pagadas
  const deudasPagadas = new Set<string>();
  const port = { neto: 0, entradas: 0, rendimientos: 0, perdidas: 0, perdidasPorTipo: { ahorro: 0, inversion: 0, emergencia: 0 } as PorTipo };
  let abonado = 0;
  const caja = { entro: 0, entroPortafolio: 0, salio: 0, pagosTarjeta: 0 }; // Entradas y salidas de las cuentas
  let primerAporteDia: number | null = null;
  let primerIngresoDia: number | null = null;
  let tarjeta = 0;
  let enCuotas = 0;

  const addCuenta = (id: string, v: number) => { port.neto += v; porCuenta.set(id, (porCuenta.get(id) || 0) + v); };
  const perdida = (id: string, v: number) => {
    addCuenta(id, -v);
    port.perdidas += v;
    port.perdidasPorTipo[tipoActivo.get(id) || 'ahorro'] += v;
  };
  const categoria = (icon?: string) => { const id = normalizeIconId(icon); return id === 'pago' ? 'otros' : id; };

  for (const m of data.expenseMovements || []) {
    const d = new Date(m.date);
    if (!inRange(d)) continue;
    const amount = toBase(m.amount, m.moneda);
    if (!(amount > 0)) continue;
    const type = m.type || 'expense';
    const { src, dst } = kinds(data, m);

    // Dinero que entra o sale de las cuentas
    if (type === 'income') { if (src === 'billetera') caja.entro += amount; }
    else if (type === 'transfer') {
      if (src === 'portfolio' && dst === 'billetera') { caja.entro += amount; caja.entroPortafolio += amount; }
      else if (src === 'billetera' && dst === 'portfolio') caja.salio += amount;
    } else if (src === 'billetera') {
      caja.salio += amount;
      if (m.destinationType === 'card') caja.pagosTarjeta += amount;
    }

    if (type === 'income') {
      ingresosDia[dayIdx(d)] += amount;
      if (primerIngresoDia == null || d.getDate() < primerIngresoDia) primerIngresoDia = d.getDate();
      if (src === 'portfolio') { addCuenta(m.sourceAccountId, amount); port.rendimientos += amount; }
    } else if (type === 'transfer') {
      // Solo cuenta lo que entra o sale del portafolio
      if (src === 'billetera' && dst === 'portfolio') {
        addCuenta(m.destinationId || '', amount);
        port.entradas += amount;
        if (primerAporteDia == null || d.getDate() < primerAporteDia) primerAporteDia = d.getDate();
      } else if (src === 'portfolio' && dst === 'billetera') perdida(m.sourceAccountId, amount);
    } else {
      if (src === 'portfolio') perdida(m.sourceAccountId, amount);
      if (m.destinationType === 'card') continue; // la compra ya está contada
      gastosDia[dayIdx(d)] += amount;
      gastos.push({ monto: amount, categoria: categoria(m.icon) });
      pagados.add(norm(m.name));
      if (m.destinationType === 'obligation') pagados.add(`o:${rawId(m.destinationId)}`);
      if (m.destinationType === 'deuda') { deudasPagadas.add(rawId(m.destinationId)); abonado += amount; }
      const fijo = esFijo(m.name) || m.destinationType === 'deuda' || m.destinationType === 'obligation';
      montos[fijo ? 'fijos' : 'variables'] += amount;
    }
  }

  // Compras con tarjeta (valor total, una sola vez)
  for (const card of data.creditCards || []) {
    for (const p of card.purchases || []) {
      const d = parsePurchaseDate(p.date, p.id);
      if (!d || !inRange(d)) continue;
      const amount = toBase(p.amount, p.moneda || card.moneda);
      if (!(amount > 0)) continue;
      gastosDia[dayIdx(d)] += amount;
      gastos.push({ monto: amount, categoria: categoria(p.icon) });
      pagados.add(norm(p.concept));
      tarjeta += amount;
      if ((p.installments || 1) > 1) enCuotas += amount;
      montos[esFijo(p.concept) ? 'fijos' : 'variables'] += amount;
    }
  }

  const acumular = (arr: number[]) => arr.reduce<number[]>((out, v, i) => { out.push((out[i - 1] || 0) + v); return out; }, []);
  montos.ahorro = Math.max(0, port.neto);
  return {
    montos, ingresosDia, gastosDia, gastos, porCuenta, pagados, deudasPagadas, port, abonado, caja,
    primerAporteDia, primerIngresoDia, tarjeta, enCuotas,
    ingresosAcum: acumular(ingresosDia),
    gastosAcum: acumular(gastosDia),
  };
}

/** Analiza el mes indicado (actual o anterior) con lo registrado. */
export function analyzeFinances(data: AppFinanceData, now: Date = new Date(), month: AnalysisMonth = 'actual'): FinancialAnalysis {
  const offset = month === 'actual' ? 0 : 1;
  const { from, to, label, partial } = periodo(now, offset);
  const toBase = (v: number, m?: 'COP' | 'USD') => toBaseCurrency(v, m, data);
  const resumen = calculateAllFinances(data);

  const diasMes = new Date(from.getFullYear(), from.getMonth() + 1, 0).getDate();
  const dias = partial ? now.getDate() : diasMes;
  const reg = registroDelRango(data, from, to, dias);
  const { montos, ingresosAcum, gastosAcum, port } = reg;

  const ingresos = ingresosAcum[dias - 1] || 0;
  const gastos = gastosAcum[dias - 1] || 0;
  const promedioDiario = dias > 0 ? gastos / dias : 0;
  const base = ingresos;
  const pctOf = (v: number) => (base > 0 ? (v / base) * 100 : 0);

  // ---------- Presupuesto 50/30/20: parte de los ingresos del mes en cada grupo ----------
  const totalPres = montos.fijos + montos.variables + montos.ahorro;
  const secciones = (Object.keys(montos) as Seccion[]).reduce((out, k) => {
    const pct = pctOf(montos[k]);
    // Gastos: bien si no pasan su parte; ahorro: bien si llega a su parte
    const status: Status = base <= 0 ? (k === 'ahorro' || montos[k] <= 0 ? 'info' : 'bad')
      : k === 'ahorro' ? statusMin(pct, METAS[k])
      : pct <= METAS[k] ? 'good' : pct <= METAS[k] * 1.2 ? 'warn' : 'bad';
    return { ...out, [k]: { monto: montos[k], pct, meta: METAS[k], status } };
  }, {} as Record<Seccion, { monto: number; pct: number; meta: number; status: Status }>);

  // Pagos fijos de Vivienda y Obligaciones que no aparecen registrados en el mes (parte del principal)
  const parte = (shared?: boolean) => (shared !== false && resumen.ingresos.isShared ? resumen.ingresos.ratioPrincipal : 1);
  // Nombres registrados en el mes (movimientos y compras con tarjeta) y deudas que recibieron abono
  const registrados = Array.from(reg.pagados).filter(x => !x.includes(':'));
  const deudasAbonadas = (data.deudaItems || []).filter(d => reg.deudasPagadas.has(d.id)).map(d => d.nombre);
  const pendientes = [
    ...(data.housingExpenses || []).map(h => ({ ids: [] as string[], tipo: 'vivienda' as const, name: h.name, monto: toBase(h.totalAmount || 0, h.moneda) * parte(h.isShared), dia: h.paymentDay || null })),
    ...(data.obligations || []).map(o => ({
      ids: [`o:${o.id}`], tipo: 'obligacion' as const,
      name: o.name, monto: toBase(o.totalAmount || 0, o.moneda) * parte(o.isShared), dia: o.paymentDay || null,
    })),
  ]
    .filter(p => {
      if (!(p.monto > 0)) return false;
      // Pagado si en el mes hay un movimiento con su mismo nombre; una obligación, también
      // si se abonó a una deuda con su mismo nombre ('Cuota carro' ↔ deuda 'Carro')
      const pagado = p.ids.some(id => reg.pagados.has(id))
        || registrados.some(x => mismoNombre(p.name, x))
        || (p.tipo === 'obligacion' && deudasAbonadas.some(d => mismoNombre(p.name, d)));
      return !pagado;
    })
    .map(p => ({ name: p.name, tipo: p.tipo, monto: p.monto, dia: p.dia, vencido: !partial || (p.dia != null && p.dia < now.getDate()) }))
    .sort((a, b) => (a.dia ?? 99) - (b.dia ?? 99));

  // ---------- Ritmo: día de mayor gasto ----------
  let diaMayor: { dia: number; monto: number } | null = null;
  reg.gastosDia.forEach((v, i) => { if (v > 0 && (!diaMayor || v > diaMayor.monto)) diaMayor = { dia: i + 1, monto: v }; });

  // ---------- Gastos hormiga: muchas compras pequeñas en una misma categoría ----------
  const umbral = (base > 0 ? base : resumen.ingresos.principal) * 0.01;
  let hormiga: FinancialAnalysis['gastosDetalle']['hormiga'] = null;
  if (umbral > 0 && gastos > 0) {
    const pequenas = new Map<string, { cantidad: number; total: number }>();
    for (const g of reg.gastos) {
      if (g.monto > umbral) continue;
      const c = pequenas.get(g.categoria) || { cantidad: 0, total: 0 };
      pequenas.set(g.categoria, { cantidad: c.cantidad + 1, total: c.total + g.monto });
    }
    for (const [id, c] of pequenas) {
      if (c.cantidad >= 4 && c.total >= gastos * 0.02 && (!hormiga || c.total > hormiga.total)) {
        hormiga = { id, label: '', cantidad: c.cantidad, total: c.total, promedio: c.total / c.cantidad };
      }
    }
  }
  const categorias = getCategorySpendingBetween(data, from, to, true);
  if (hormiga) hormiga.label = categorias.find(c => c.id === hormiga!.id)?.label || hormiga.id;

  // ---------- Deudas por pagar: pagadas si tienen algún abono registrado en el mes ----------
  const mesActual = now.getFullYear() * 12 + now.getMonth();
  const mesAnalizado = from.getFullYear() * 12 + from.getMonth();
  // Abonos por deuda y mes (hasta hoy): la proyección parte de hoy, sin importar el mes que se mire
  const abonos = new Map<string, Map<number, number>>();
  for (const mov of data.expenseMovements || []) {
    const d = new Date(mov.date);
    if (mov.destinationType !== 'deuda' || (mov.type || 'expense') !== 'expense' || isNaN(d.getTime()) || d > now) continue;
    const id = rawId(mov.destinationId);
    const m = d.getFullYear() * 12 + d.getMonth();
    const porMes = abonos.get(id) || new Map<number, number>();
    porMes.set(m, (porMes.get(m) || 0) + toBase(mov.amount, mov.moneda));
    abonos.set(id, porMes);
  }
  const items = (data.deudaItems || []).filter(d => d.tipo === 'por_pagar').map(d => {
    const saldo = toBase(d.monto || 0, d.moneda);
    const porMes = abonos.get(d.id);
    const pagadoMes = porMes?.get(mesAnalizado) || 0;
    // Al ritmo del abono del mes analizado; si este mes ya se abonó, el siguiente es el del mes que viene
    const cuotasRestantes = saldo <= 0 ? 0 : pagadoMes > 0 ? Math.ceil(saldo / pagadoMes) : null;
    let fin: string | null = null;
    if (cuotasRestantes) {
      const ultimo = mesActual + (porMes?.get(mesActual) ? 1 : 0) + cuotasRestantes - 1;
      fin = `${MONTHS_SHORT[ultimo % 12]} ${Math.floor(ultimo / 12)}`;
    }
    // Meses desde el último abono hasta el mes analizado
    const previos = Array.from(porMes?.keys() || []).filter(m => m <= mesAnalizado);
    const mesesSinAbono = previos.length ? mesAnalizado - Math.max(...previos) : null;
    return { name: d.nombre, pagada: reg.deudasPagadas.has(d.id), saldo, pagadoMes, cuotasRestantes, fin, mesesSinAbono };
  });
  const pagadas = items.filter(i => i.pagada).length;
  const cobrar = (data.deudaItems || []).filter(d => d.tipo === 'por_cobrar' && (d.monto || 0) > 0);

  // ---------- Ahorro: meses seguidos con ahorro positivo (este y los anteriores) ----------
  const netoMes = (off: number) => {
    const p = periodo(now, off);
    const n = new Date(p.from.getFullYear(), p.from.getMonth() + 1, 0).getDate();
    return registroDelRango(data, p.from, p.to, p.partial ? now.getDate() : n).port.neto;
  };
  let racha = 0;
  if (port.neto > 0) {
    racha = 1;
    while (racha < 12 && netoMes(offset + racha) > 0) racha++;
  }

  // ---------- Mes anterior al analizado ----------
  const pa = periodo(now, offset + 1);
  const diasAnt = new Date(pa.from.getFullYear(), pa.from.getMonth() + 1, 0).getDate();
  const ant = registroDelRango(data, pa.from, pa.to, diasAnt);
  const categoriasAnt = getCategorySpendingBetween(data, pa.from, pa.to, true)
    .reduce<Record<string, number>>((o, c) => ({ ...o, [c.id]: c.total }), {});

  // ---------- Dinero del mes: lo que traías y lo que entró y salió de las cuentas ----------
  const cuentas = (data.billeteraItems || []).reduce((s, b) => s + toBase(b.saldo || 0, b.moneda), 0);
  let flujoHastaHoy = reg.caja.entro - reg.caja.salio;
  if (offset > 0) {
    const pAct = periodo(now, 0);
    const act = registroDelRango(data, pAct.from, pAct.to, now.getDate()).caja;
    flujoHastaHoy += act.entro - act.salio;
  }

  // ---------- Portafolio por tipo de activo (sin tipo = ahorro) ----------
  const porTipo: PorTipo = { ahorro: 0, inversion: 0, emergencia: 0 };
  for (const it of data.portfolioItems || []) porTipo[it.tipo && it.tipo in porTipo ? it.tipo : 'ahorro'] += toBase(it.saldo, it.moneda);
  const presupuestoMensual = resumen.presupuesto.m7_totalGastos;

  const pctRitmo = ingresos > 0 ? (gastos / ingresos) * 100 : 0;
  const pctAhorro = pctOf(port.neto);
  const nombreCuenta = (id: string) => (data.portfolioItems || []).find(p => p.id === id)?.nombre || 'Portafolio';

  return {
    periodLabel: label,
    partial,
    diasMes,
    diasTranscurridos: dias,
    ingresoBase: base,
    ingresoPerfil: resumen.ingresos.principal,
    cuentas,
    dinero: {
      traias: cuentas - flujoHastaHoy,
      entro: reg.caja.entro,
      entroPortafolio: reg.caja.entroPortafolio,
      salio: reg.caja.salio,
      pagosTarjeta: reg.caja.pagosTarjeta,
      quedaMes: reg.caja.entro - reg.caja.salio,
    },
    categorias,
    gastosDetalle: { hormiga, tarjeta: reg.tarjeta, enCuotas: reg.enCuotas },
    presupuesto: { secciones, total: totalPres, pendientes, fijosConfigurados: (data.housingExpenses || []).length + (data.obligations || []).length },
    ritmo: {
      ingresos,
      gastos,
      pct: pctRitmo,
      promedioDiario,
      promedioVariable: dias > 0 ? montos.variables / dias : 0,
      proyeccion: partial ? promedioDiario * diasMes : null,
      ingresosAcum,
      gastosAcum,
      diaMayor,
      diasConGasto: reg.gastosDia.filter(v => v > 0).length,
      status: ingresos > 0 ? (pctRitmo <= 80 ? 'good' : pctRitmo <= 100 ? 'warn' : 'bad') : gastos > 0 ? 'bad' : 'info',
    },
    ahorro: {
      neto: port.neto,
      pct: pctAhorro,
      meta: META_AHORRO,
      status: base > 0 ? statusMin(pctAhorro, META_AHORRO) : 'info',
      cuentas: Array.from(reg.porCuenta.entries()).map(([id, v]) => ({ name: nombreCuenta(id), neto: v })).sort((a, b) => b.neto - a.neto),
      entradas: port.entradas,
      rendimientos: port.rendimientos,
      perdidas: port.perdidas,
      perdidasPorTipo: port.perdidasPorTipo,
      racha,
      primerAporteDia: reg.primerAporteDia,
      primerIngresoDia: reg.primerIngresoDia,
    },
    deudas: {
      pagadas,
      total: items.length,
      pct: items.length > 0 ? (pagadas / items.length) * 100 : 0,
      abonado: reg.abonado,
      porCobrar: { total: cobrar.reduce((s, d) => s + toBase(d.monto || 0, d.moneda), 0), cantidad: cobrar.length },
      items,
    },
    portafolio: {
      total: porTipo.ahorro + porTipo.inversion + porTipo.emergencia,
      porTipo,
      presupuestoMensual,
      metaEmergencia: META_EMERGENCIA,
      mesesCubiertos: presupuestoMensual > 0 ? porTipo.emergencia / presupuestoMensual : null,
    },
    anterior: {
      label: pa.label,
      ingresos: ant.ingresosAcum[diasAnt - 1] || 0,
      gastos: ant.gastosAcum[diasAnt - 1] || 0,
      gastosAlDia: ant.gastosAcum[Math.min(dias, diasAnt) - 1] || 0,
      montos: ant.montos,
      ahorroNeto: ant.port.neto,
      abonado: ant.abonado,
      categorias: categoriasAnt,
    },
  };
}
