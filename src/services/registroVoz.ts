// =============================================================
// Intérprete de registros dictados
// Convierte una frase como "pagué 200 mil de la deuda de Juan desde
// Nequi" en un registro listo para revisar: tipo (gasto, ingreso o
// transferencia), monto, cuenta de origen y destino (billeteras,
// portafolio, tarjetas, deudas), concepto, categoría y cuotas.
// Todo se calcula en el teléfono con lo que ya está registrado en la
// app (cuentas, deudas, tarjetas, vivienda y obligaciones) y tolera
// frases distintas, sinónimos y errores de reconocimiento.
// =============================================================
import { AppFinanceData } from '../models/finance';
import { calculateCardPaymentDue, calculateCardPurchasesTotal } from './financeCalculations';
import { predictCategory, CategoryHistoryItem } from './categoryPredictor';
import { sinTildes, parecido } from './textoDifuso';

export type TipoMovimiento = 'expense' | 'income' | 'transfer';

/** Registro interpretado: los valores usan los mismos ids que el formulario de Registrar Movimiento. */
export interface RegistroInterpretado {
  tipo: TipoMovimiento;
  monto: number | null;              // null si no se dijo ni se pudo deducir
  concepto: string;                  // Puede quedar vacío
  categoria: string | null;          // null: sin categoría reconocida
  origen: string;                    // Gasto/transferencia: 'billetera:id' | 'portfolio:id' | 'tarjeta:id'
  destinoGasto: string;              // 'none' | 'card:id' | 'deuda:id'
  origenIngreso: string;             // 'general' | 'deuda:id'
  destinoIngreso: string;            // 'billetera:id' | 'portfolio:id'
  destinoTransferencia: string;      // 'billetera:id' | 'portfolio:id'
  cuotas: number;                    // Compras con tarjeta (1 = contado)
  puntaje: number;                   // Qué tanto se entendió (para elegir entre varias transcripciones)
}

// ------------------------------------------------------------------
// Palabras de la frase
// ------------------------------------------------------------------
interface Palabra {
  original: string; // Como se dictó (para el concepto)
  t: string;        // Sin tildes ni signos
  usada: boolean;   // Ya se interpretó (monto, cuenta, verbo...) y no va al concepto
}

function palabras(frase: string): Palabra[] {
  return frase
    .replace(/\$/g, ' $ ')
    // "12k", "2m", "50mil": separa la cifra de su multiplicador
    .replace(/(\d)(k|mil|mm|m)\b/gi, '$1 $2')
    .split(/\s+/)
    .filter(Boolean)
    .map(o => {
      // Números con separadores: se conservan para leer el monto
      const num = o.match(/^\$?(\d[\d.,]*)\$?$/);
      const t = num ? num[1].replace(/[.,]$/, '') : o === '$' ? '$' : sinTildes(o);
      return { original: o.replace(/[.,;:!?¿¡]+$/, ''), t, usada: false };
    })
    .filter(p => p.t !== '');
}

// Palabras de relleno que no aportan al concepto
const ARTICULOS = new Set(['el', 'la', 'los', 'las', 'un', 'una', 'mi', 'mis', 'lo', 'su', 'sus', 'tu', 'del', 'al']);
const RELLENO = new Set([
  ...ARTICULOS, 'de', 'a', 'en', 'por', 'para', 'con', 'desde', 'hacia', 'y', 'que', 'me', 'le', 'se', 'les',
  'pesos', 'peso', 'plata', 'dinero', 'valor', 'total', 'cuenta', 'cuentas', 'billetera', 'hoy', 'ayer', 'ahora',
  'eso', 'esto', 'como', 'unos', 'unas', 'nos', 'te', 'ya', 'o', 'e', '$', 'monto', 'saldo'
]);

// Preposiciones que indican de dónde sale o a dónde llega el dinero
const PREP_ORIGEN = new Set(['desde', 'de', 'del', 'con', 'por', 'usando', 'sacando', 'sacado']);
const PREP_DESTINO = new Set(['a', 'al', 'para', 'hacia', 'en', 'pa']);

// ------------------------------------------------------------------
// Monto
// ------------------------------------------------------------------
const UNIDADES: Record<string, number> = {
  cero: 0, un: 1, uno: 1, una: 1, dos: 2, tres: 3, cuatro: 4, cinco: 5, seis: 6, siete: 7, ocho: 8, nueve: 9,
  diez: 10, once: 11, doce: 12, trece: 13, catorce: 14, quince: 15, dieciseis: 16, diecisiete: 17,
  dieciocho: 18, diecinueve: 19, veinte: 20, veintiun: 21, veintiuno: 21, veintiuna: 21, veintidos: 22,
  veintitres: 23, veinticuatro: 24, veinticinco: 25, veintiseis: 26, veintisiete: 27, veintiocho: 28,
  veintinueve: 29, treinta: 30, cuarenta: 40, cincuenta: 50, sesenta: 60, setenta: 70, ochenta: 80, noventa: 90
};
const CENTENAS: Record<string, number> = {
  cien: 100, ciento: 100, doscientos: 200, doscientas: 200, trescientos: 300, trescientas: 300,
  cuatrocientos: 400, cuatrocientas: 400, quinientos: 500, quinientas: 500, seiscientos: 600, seiscientas: 600,
  setecientos: 700, setecientas: 700, ochocientos: 800, ochocientas: 800, novecientos: 900, novecientas: 900
};
const MIL = new Set(['mil', 'k', 'luca', 'lucas', 'lukas', 'luka']);
const MILLON = new Set(['millon', 'millones', 'palo', 'palos', 'melon', 'melones', 'm', 'mm']);

/** Lee un número escrito con cifras ("150.000", "1,5", "2500"). */
function leerCifra(t: string): number | null {
  if (!/^\d[\d.,]*$/.test(t)) return null;
  // Separadores de miles: grupos de 3 cifras
  if (/^\d{1,3}([.,]\d{3})+$/.test(t)) return Number(t.replace(/[.,]/g, ''));
  // Decimal con coma o punto
  const dec = t.match(/^(\d+)[.,](\d{1,2})$/);
  if (dec) return Number(`${dec[1]}.${dec[2]}`);
  const limpio = t.replace(/[.,]/g, '');
  return limpio ? Number(limpio) : null;
}

const esPalabraNumero = (t: string) =>
  t in UNIDADES || t in CENTENAS || MIL.has(t) || MILLON.has(t) || t === 'medio' || t === 'y' || leerCifra(t) !== null;

interface Monto { valor: number; desde: number; hasta: number; claro: boolean }

/**
 * Busca los montos de la frase: cifras, palabras ("doscientos mil") y
 * expresiones ("1,5 millones", "medio millón", "20 lucas", "un palo").
 */
function buscarMontos(ps: Palabra[]): Monto[] {
  const montos: Monto[] = [];
  let i = 0;
  while (i < ps.length) {
    const t = ps[i].t;
    // También "millón y medio" o "mil pesos" sin número antes
    const empieza = leerCifra(t) !== null || t in UNIDADES || t in CENTENAS || t === 'medio' || t === 'millon' || t === 'mil';
    // "un"/"una" solas son artículos, salvo antes de mil/millón/palo/luca
    const articulo = (t === 'un' || t === 'una') && !(i + 1 < ps.length && (MIL.has(ps[i + 1].t) || MILLON.has(ps[i + 1].t)));
    if (!empieza || articulo || t === '$') { i++; continue; }

    let total = 0;      // Millones ya cerrados + miles ya cerrados
    let grupo = 0;      // Número en construcción (< 1000)
    let j = i;
    let claro = ps[i - 1]?.t === '$';
    let ultimoMultiplicador = 0;
    while (j < ps.length && esPalabraNumero(ps[j].t)) {
      const w = ps[j].t;
      if (w === 'y') {
        // "treinta y cinco": solo une números
        if (!(j + 1 < ps.length && (ps[j + 1].t in UNIDADES || ps[j + 1].t === 'medio'))) break;
        j++; continue;
      }
      const cifra = leerCifra(w);
      if (cifra !== null) {
        // Dos cifras seguidas sin multiplicador son dos números distintos
        if (j > i && grupo > 0 && ultimoMultiplicador === 0) break;
        grupo += cifra;
      } else if (w in UNIDADES) {
        grupo += UNIDADES[w];
      } else if (w in CENTENAS) {
        grupo += CENTENAS[w];
      } else if (w === 'medio') {
        // "medio millón" = 500.000; "millón y medio" = +500.000
        if (j + 1 < ps.length && MILLON.has(ps[j + 1].t)) { total += 500000; j += 2; claro = true; ultimoMultiplicador = 1e6; continue; }
        if (ultimoMultiplicador) { total += ultimoMultiplicador / 2; j++; continue; }
        break;
      } else if (MIL.has(w)) {
        if (w === 'k' && j === i) break;
        total += (grupo || 1) * 1000;
        grupo = 0;
        claro = true;
        ultimoMultiplicador = 1000;
      } else if (MILLON.has(w)) {
        if ((w === 'm' || w === 'mm') && grupo === 0) break;
        total += (grupo || 1) * 1e6;
        grupo = 0;
        claro = true;
        ultimoMultiplicador = 1e6;
      }
      j++;
    }
    // "un millón quinientos" (sin decir mil) = 1.500.000
    if (ultimoMultiplicador === 1e6 && grupo > 0 && grupo < 1000) grupo *= 1000;
    total += grupo;
    if (j > i && total > 0) montos.push({ valor: Math.round(total * 100) / 100, desde: i, hasta: j, claro });
    i = Math.max(j, i + 1);
  }
  return montos;
}

/** Número de cuotas ("a 12 cuotas", "en tres cuotas", "a 6 meses"). */
function buscarCuotas(ps: Palabra[], montos: Monto[]): { cuotas: number; monto?: Monto } {
  for (const m of montos) {
    const sig = ps[m.hasta]?.t;
    if (sig && /^(cuota|cuotas|mes|meses)$/.test(sig) && m.valor >= 1 && m.valor <= 48 && Number.isInteger(m.valor)) {
      ps[m.hasta].usada = true;
      return { cuotas: m.valor, monto: m };
    }
  }
  return { cuotas: 1 };
}

// ------------------------------------------------------------------
// Cuentas, tarjetas, deudas y presupuesto registrados
// ------------------------------------------------------------------
type ClaseEntidad = 'billetera' | 'portfolio' | 'card' | 'deuda_pagar' | 'deuda_cobrar' | 'vivienda' | 'obligacion';

interface Entidad {
  clase: ClaseEntidad;
  id: string;
  nombre: string;
  monto?: number;
}

interface Mencion extends Entidad {
  desde: number;          // Primera palabra de la frase que la nombra
  hasta: number;          // Después de la última
  puntaje: number;
  rol: 'origen' | 'destino' | null; // Según la preposición que la antecede
}

// Palabras de los nombres que por sí solas no identifican la cuenta
const GENERICAS = new Set([
  'cuenta', 'cuentas', 'ahorros', 'ahorro', 'corriente', 'tarjeta', 'credito', 'debito', 'deuda', 'deudas',
  'prestamo', 'banco', 'billetera', 'principal', 'personal', 'fondo', 'de', 'del', 'la', 'el', 'mi', 'y', 'los', 'las',
  'pago', 'cuota', 'gasto', 'gastos', 'plan', 'servicio', 'servicios'
]);

function entidades(data: AppFinanceData): Entidad[] {
  return [
    ...(data.billeteraItems || []).map(b => ({ clase: 'billetera' as const, id: b.id, nombre: b.nombre })),
    ...(data.portfolioItems || []).map(p => ({ clase: 'portfolio' as const, id: p.id, nombre: p.nombre })),
    ...(data.creditCards || []).map(c => ({ clase: 'card' as const, id: c.id, nombre: c.name })),
    ...(data.deudaItems || []).map(d => ({
      clase: d.tipo === 'por_cobrar' ? 'deuda_cobrar' as const : 'deuda_pagar' as const,
      id: d.id, nombre: d.nombre, monto: d.monto
    })),
    ...(data.housingExpenses || []).map(h => ({ clase: 'vivienda' as const, id: h.id, nombre: h.name, monto: h.totalAmount })),
    ...(data.obligations || []).map(o => ({ clase: 'obligacion' as const, id: o.id, nombre: o.name, monto: o.totalAmount })),
  ];
}

/** Busca en la frase el nombre de una entidad (tolerando errores y palabras pegadas o separadas). */
function buscarMencion(ps: Palabra[], e: Entidad): Omit<Mencion, 'rol'> | null {
  const nombre = sinTildes(e.nombre).split(' ').filter(Boolean);
  if (!nombre.length) return null;
  const claves = nombre.filter(w => !GENERICAS.has(w));
  const pesoDe = (w: string) => (GENERICAS.has(w) ? 0.35 : 1);
  const pesoTotal = nombre.reduce((s, w) => s + pesoDe(w), 0);
  const juntoNombre = nombre.join('');

  let mejor: Omit<Mencion, 'rol'> | null = null;
  for (let i = 0; i < ps.length; i++) {
    if (ps[i].usada) continue;
    // 1. El nombre completo pegado o separado distinto ("master card" ~ "Mastercard", "banco lombia")
    for (let largo = 1; largo <= 3 && i + largo <= ps.length; largo++) {
      const junto = ps.slice(i, i + largo).map(p => p.t).join('');
      const sim = juntoNombre.length >= 4 ? parecido(junto, juntoNombre) : junto === juntoNombre ? 1 : 0;
      if (sim > 0 && (!mejor || sim * 2 > mejor.puntaje)) {
        mejor = { ...e, desde: i, hasta: i + largo, puntaje: sim * 2 };
      }
    }
    // 2. Palabra por palabra, empezando en una palabra del nombre
    let ganado = 0;
    let clave = false;
    let j = i;
    const vistas = new Set<number>();
    while (j < ps.length && j < i + nombre.length + 2) {
      const t = ps[j].t;
      const t2 = j + 1 < ps.length ? t + ps[j + 1].t : '';
      let mejorW = -1, mejorSim = 0, dos = false;
      nombre.forEach((w, k) => {
        if (vistas.has(k)) return;
        const sim = w.length <= 3 ? (t === w ? 1 : 0) : parecido(t, w);
        if (sim > mejorSim) { mejorSim = sim; mejorW = k; dos = false; }
        const sim2 = t2 && w.length >= 6 ? parecido(t2, w) : 0;
        if (sim2 > mejorSim) { mejorSim = sim2; mejorW = k; dos = true; }
      });
      if (mejorW < 0) {
        if (j === i) break;
        if (RELLENO.has(t)) { j++; continue; } // "préstamo de Juan" ~ "Préstamo Juan"
        break;
      }
      vistas.add(mejorW);
      ganado += mejorSim * pesoDe(nombre[mejorW]);
      if (!GENERICAS.has(nombre[mejorW])) clave = true;
      j += dos ? 2 : 1;
    }
    // Hay que nombrar alguna palabra distintiva (si el nombre tiene) y la mayor parte del nombre
    const cobertura = ganado / pesoTotal;
    const valido = (claves.length ? clave : cobertura > 0.95) && cobertura >= 0.45;
    if (valido) {
      // Quita palabras de relleno del final del tramo
      let fin = j;
      while (fin > i && RELLENO.has(ps[fin - 1].t)) fin--;
      const puntaje = 1 + cobertura;
      if (!mejor || puntaje > mejor.puntaje) mejor = { ...e, desde: i, hasta: fin, puntaje };
    }
  }
  return mejor;
}

/** Rol de una mención según la palabra que la antecede ("desde Nequi", "a la Visa", "con la tarjeta"). */
function rolDe(ps: Palabra[], desde: number): { rol: 'origen' | 'destino' | null; prep: string | null; inicio: number } {
  let k = desde - 1;
  // Salta artículos y palabras genéricas ("de mi cuenta Nequi", "a la tarjeta Visa")
  while (k >= 0 && (ARTICULOS.has(ps[k].t) || ['cuenta', 'tarjeta', 'billetera', 'deuda', 'prestamo', 'credito'].includes(ps[k].t))) k--;
  const prep = k >= 0 ? ps[k].t : null;
  if (prep && PREP_ORIGEN.has(prep)) return { rol: 'origen', prep, inicio: k };
  if (prep && PREP_DESTINO.has(prep)) return { rol: 'destino', prep, inicio: k };
  return { rol: null, prep, inicio: k + 1 };
}

function buscarMenciones(ps: Palabra[], data: AppFinanceData): Mencion[] {
  const encontradas: Mencion[] = [];
  for (const e of entidades(data)) {
    const m = buscarMencion(ps, e);
    if (m) encontradas.push({ ...m, rol: null });
  }
  // Mejores primero; dos menciones no pueden usar las mismas palabras
  encontradas.sort((a, b) => b.puntaje - a.puntaje || (b.hasta - b.desde) - (a.hasta - a.desde));
  const ocupadas = new Set<number>();
  const elegidas: Mencion[] = [];
  for (const m of encontradas) {
    let libre = true;
    for (let k = m.desde; k < m.hasta; k++) if (ocupadas.has(k)) libre = false;
    if (!libre) continue;
    for (let k = m.desde; k < m.hasta; k++) ocupadas.add(k);
    elegidas.push(m);
  }
  for (const m of elegidas) m.rol = rolDe(ps, m.desde).rol;
  return elegidas.sort((a, b) => a.desde - b.desde);
}

// ------------------------------------------------------------------
// Tipo de registro
// ------------------------------------------------------------------
const FRASES_INGRESO = [
  'recibi', 'recibimos', 'me pagaron', 'me pago', 'me consignaron', 'me consigno', 'me transfirieron',
  'me transfirio', 'me llego', 'me llegaron', 'me entro', 'me entraron', 'cobre', 'gane', 'me devolvieron',
  'me devolvio', 'me abono', 'me abonaron', 'me dieron', 'me dio', 'me mandaron', 'me mando', 'me regalaron',
  'me depositaron', 'me deposito', 'ingresaron', 'entraron', 'llego la', 'llego el', 'me cayo',
  'me cayeron', 'me giraron', 'me enviaron', 'me envio', 'vendi', 'me prestaron', 'me presto'
];
// Dinero que yo presto a alguien
const FRASES_PRESTE = ['le preste', 'les preste', 'preste', 'le di prestado', 'le prestamos', 'prestamos'];
const FRASES_TRANSFERENCIA = [
  'transferi', 'transfiero', 'pase', 'paso', 'movi', 'muevo', 'traslade', 'traslado',
  'guarde', 'ahorre', 'meti', 'invert', 'invierto', 'retire', 'saque', 'recargue', 'cargue'
];
const FRASES_PAGO = ['pague', 'pago', 'abone', 'abono', 'cancele', 'cancelo', 'cubri', 'saldar', 'salde', 'pagar', 'abonar'];
const FRASES_COMPRA = ['compre', 'compro', 'gaste', 'gasto', 'consumi', 'pedi', 'tome', 'comi', 'almorce'];

/** Posición de la primera frase de la lista que aparece en el texto (por palabras). */
function encontrar(ps: Palabra[], frases: string[]): { pos: number; largo: number } | null {
  let mejor: { pos: number; largo: number } | null = null;
  for (const f of frases) {
    const fw = f.split(' ');
    for (let i = 0; i + fw.length <= ps.length; i++) {
      const ok = fw.every((w, k) => {
        const t = ps[i + k].t;
        // La última palabra puede ser el comienzo ("invert" → invertí, inverti)
        return t === w || (k === fw.length - 1 && w.length >= 5 && t.startsWith(w)) || (w.length >= 5 && parecido(t, w) >= 0.9);
      });
      if (ok && (!mejor || i < mejor.pos)) { mejor = { pos: i, largo: fw.length }; break; }
    }
  }
  return mejor;
}

const marcar = (ps: Palabra[], desde: number, hasta: number) => {
  for (let k = Math.max(0, desde); k < Math.min(ps.length, hasta); k++) ps[k].usada = true;
};

// ------------------------------------------------------------------
// Intérprete
// ------------------------------------------------------------------
const conPrefijo = (m: { clase: ClaseEntidad; id: string }) =>
  m.clase === 'portfolio' ? `portfolio:${m.id}` : `billetera:${m.id}`;

/**
 * Interpreta una frase dictada con los datos de la app.
 * @param historial Registros previos (concepto → categoría) para aprender.
 */
export function interpretarRegistro(frase: string, data: AppFinanceData, historial: CategoryHistoryItem[] = []): RegistroInterpretado {
  const ps = palabras(frase);
  const billeteras = data.billeteraItems || [];
  const billeteraPorDefecto = billeteras[0] ? `billetera:${billeteras[0].id}` : '';

  // 1. Monto y cuotas
  const montos = buscarMontos(ps);
  const { cuotas, monto: montoCuotas } = buscarCuotas(ps, montos);
  if (montoCuotas) marcar(ps, montoCuotas.desde, montoCuotas.hasta);
  const candidatos = montos.filter(m => m !== montoCuotas);
  // El monto: el que se dijo con "$", mil o millón; si no, el mayor
  const montoElegido = candidatos.sort((a, b) => Number(b.claro) - Number(a.claro) || b.valor - a.valor)[0];
  if (montoElegido) marcar(ps, montoElegido.desde, montoElegido.hasta);
  let monto: number | null = montoElegido ? montoElegido.valor : null;

  // 2. Cuentas, tarjetas, deudas y presupuesto nombrados
  const menciones = buscarMenciones(ps, data);
  const cuentas = menciones.filter(m => m.clase === 'billetera' || m.clase === 'portfolio');
  const tarjeta = menciones.find(m => m.clase === 'card');
  const deudaPagar = menciones.find(m => m.clase === 'deuda_pagar');
  const deudaCobrar = menciones.find(m => m.clase === 'deuda_cobrar');
  // Un gasto del presupuesto (arriendo, servicios, créditos) solo cuenta si se dice que se pagó
  const presupuesto = encontrar(ps, FRASES_PAGO) ? menciones.find(m => m.clase === 'vivienda' || m.clase === 'obligacion') : undefined;

  // 3. Verbos
  const vIngreso = encontrar(ps, FRASES_INGRESO);
  const vTransfer = encontrar(ps, FRASES_TRANSFERENCIA);
  const vPago = encontrar(ps, FRASES_PAGO);
  const vCompra = encontrar(ps, FRASES_COMPRA);
  const vPreste = encontrar(ps, FRASES_PRESTE);
  const meprestaron = /\bme prest(aron|o)\b/.test(sinTildes(frase));

  const r: RegistroInterpretado = {
    tipo: 'expense', monto, concepto: '', categoria: null,
    origen: billeteraPorDefecto, destinoGasto: 'none', origenIngreso: 'general',
    destinoIngreso: billeteraPorDefecto, destinoTransferencia: '', cuotas: 1, puntaje: 0
  };
  const usar = (m?: Mencion) => { if (m) marcar(ps, rolDe(ps, m.desde).inicio, m.hasta); };
  let conceptoPorDefecto = '';
  let categoriaFija: string | null = null;

  // La cuenta de donde sale el dinero (la que tiene "desde/de/con", o la única nombrada)
  const cuentaOrigen = cuentas.find(c => c.rol === 'origen') || cuentas.find(c => c.rol !== 'destino') || null;

  // Pago a tarjeta: "pagué la Visa", "abono a la tarjeta Visa"; compra: "compré ... con la Visa"
  const esPagoTarjeta = !!tarjeta && !!vPago && !vCompra && vPago.pos < tarjeta.desde
    && (tarjeta.rol !== 'origen' || (rolDe(ps, tarjeta.desde).prep === 'de' && !!cuentaOrigen));

  if (vPreste) {
    // Le presté dinero a alguien: sale de una cuenta
    r.tipo = 'expense';
    if (cuentaOrigen) r.origen = conPrefijo(cuentaOrigen);
    usar(cuentaOrigen || undefined);
    const quien = deudaCobrar || deudaPagar;
    if (quien) { usar(quien); conceptoPorDefecto = `Préstamo a ${quien.nombre}`; }
    else conceptoPorDefecto = 'Préstamo';
    categoriaFija = 'credito';
  } else if (deudaCobrar && (vIngreso || (!vPago && !vCompra))) {
    // Me pagaron una deuda que me debían
    r.tipo = 'income';
    r.origenIngreso = `deuda:${deudaCobrar.id}`;
    const destino = cuentas.find(c => c.rol !== 'origen') || cuentas[0];
    if (destino) r.destinoIngreso = conPrefijo(destino);
    usar(deudaCobrar); usar(destino);
    conceptoPorDefecto = `Pago de ${deudaCobrar.nombre}`;
    categoriaFija = 'cobro_prestamo';
    if (monto === null && deudaCobrar.monto) monto = deudaCobrar.monto;
  } else if (deudaPagar && !vIngreso) {
    // Abono a una deuda que debo
    r.tipo = 'expense';
    r.destinoGasto = `deuda:${deudaPagar.id}`;
    if (cuentaOrigen) r.origen = conPrefijo(cuentaOrigen);
    usar(deudaPagar); usar(cuentaOrigen || undefined);
    conceptoPorDefecto = `Abono ${deudaPagar.nombre}`;
    categoriaFija = 'credito';
    if (monto === null && deudaPagar.monto) monto = deudaPagar.monto;
  } else if (tarjeta && esPagoTarjeta) {
    // Pago de la tarjeta desde una cuenta
    r.tipo = 'expense';
    r.destinoGasto = `card:${tarjeta.id}`;
    if (cuentaOrigen) r.origen = conPrefijo(cuentaOrigen);
    usar(tarjeta); usar(cuentaOrigen || undefined);
    conceptoPorDefecto = `Pago ${tarjeta.nombre}`;
    categoriaFija = 'tarjeta';
    const card = data.creditCards.find(c => c.id === tarjeta.id);
    if (monto === null && card) {
      const due = calculateCardPaymentDue(card);
      monto = due > 0 ? due : calculateCardPurchasesTotal(card) || null;
    }
  } else if (tarjeta && !vIngreso) {
    // Compra con tarjeta de crédito
    r.tipo = 'expense';
    r.origen = `tarjeta:${tarjeta.id}`;
    r.cuotas = cuotas;
    usar(tarjeta);
  } else if (cuentas.length >= 2 && !vIngreso && !vPago && !vCompra) {
    // Entre cuentas propias: de la que tiene "de/desde" a la que tiene "a/para"
    const origen = cuentas.find(c => c.rol === 'origen') || cuentas[0];
    const destino = cuentas.find(c => c !== origen && c.rol === 'destino') || cuentas.find(c => c !== origen)!;
    r.tipo = 'transfer';
    r.origen = conPrefijo(origen);
    r.destinoTransferencia = conPrefijo(destino);
    usar(origen); usar(destino);
    categoriaFija = destino.clase === 'portfolio' ? (/ahorr|guard/.test(frase.toLowerCase()) ? 'ahorro' : 'inversion') : 'transferencia';
    conceptoPorDefecto = `Transferencia a ${destino.nombre}`;
  } else if (vTransfer && cuentas.length === 1 && !vIngreso && cuentas[0].rol !== 'origen') {
    // "Ahorré 200 mil en el CDT", "pasé 100 mil a Nequi": sale de la primera billetera
    const destino = cuentas[0];
    const origen = billeteras.find(b => !(destino.clase === 'billetera' && b.id === destino.id));
    if (origen) {
      r.tipo = 'transfer';
      r.origen = `billetera:${origen.id}`;
      r.destinoTransferencia = conPrefijo(destino);
      usar(destino);
      categoriaFija = destino.clase === 'portfolio' ? (/ahorr|guard/.test(frase.toLowerCase()) ? 'ahorro' : 'inversion') : 'transferencia';
      conceptoPorDefecto = `Transferencia a ${destino.nombre}`;
    }
  } else if (vTransfer && cuentas.length === 1 && cuentas[0].rol === 'origen' && /^(retire|saque)/.test(ps[vTransfer.pos].t)
    && billeteras.some(b => /efectivo|cash|caja menor/.test(sinTildes(b.nombre)) && b.id !== cuentas[0].id)) {
    // "Retiré 300 mil de Bancolombia": pasa a la cuenta de efectivo
    const origen = cuentas[0];
    const efectivo = billeteras.find(b => /efectivo|cash|caja menor/.test(sinTildes(b.nombre)) && b.id !== origen.id)!;
    r.tipo = 'transfer';
    r.origen = conPrefijo(origen);
    r.destinoTransferencia = `billetera:${efectivo.id}`;
    usar(origen);
    categoriaFija = 'transferencia';
    conceptoPorDefecto = 'Retiro de efectivo';
  } else if (vIngreso && (!vPago || vIngreso.pos <= vPago.pos)) {
    r.tipo = 'income';
    const destino = cuentas.find(c => c.rol !== 'origen') || cuentas[0];
    if (destino) r.destinoIngreso = conPrefijo(destino);
    usar(destino);
  } else {
    // Gasto normal (o pago de algo del presupuesto: arriendo, servicios, créditos)
    r.tipo = 'expense';
    const cuenta = cuentaOrigen || cuentas[0];
    if (cuenta) r.origen = conPrefijo(cuenta);
    usar(cuenta);
    if (presupuesto) {
      // El nombre queda en el concepto ("Arriendo de diciembre") y define la categoría
      conceptoPorDefecto = presupuesto.nombre;
      categoriaFija = predictCategory(presupuesto.nombre, { kind: 'expense', history: historial });
      if (monto === null && presupuesto.monto) monto = presupuesto.monto;
    }
  }

  // Sin verbo de ingreso pero con categoría claramente de ingreso ("salario 3 millones a Bancolombia")
  if (r.tipo === 'expense' && r.destinoGasto === 'none' && !r.origen.startsWith('tarjeta:') && !vCompra && !presupuesto) {
    const textoCompleto = ps.map(p => p.t).join(' ');
    const comoIngreso = predictCategory(textoCompleto, { kind: 'income' });
    const comoGasto = predictCategory(textoCompleto, { kind: 'expense' });
    if (comoIngreso && comoIngreso !== 'pago' && !comoGasto) {
      r.tipo = 'income';
      const destino = cuentas[0];
      if (destino) r.destinoIngreso = conPrefijo(destino);
    }
  }

  // 4. Verbos y relleno no van al concepto
  for (const v of [vIngreso, vTransfer, vPago, vCompra, vPreste]) if (v) marcar(ps, v.pos, v.pos + v.largo);
  if (meprestaron) { categoriaFija = 'pago'; conceptoPorDefecto = 'Préstamo recibido'; }
  // "pago de", "compra de", "gasto en" al inicio
  const resto = ps.filter(p => !p.usada && p.t !== '$');
  while (resto.length && RELLENO.has(resto[0].t)) resto.shift();
  while (resto.length && RELLENO.has(resto[resto.length - 1].t)) resto.pop();
  let concepto = resto.map(p => p.original).join(' ')
    // La forma de pago no es parte del concepto ("por transferencia", "por PSE")
    .replace(/\s*\b(por|con|via|vía)\s+(transferencia|pse|consignaci[oó]n)\b/gi, '')
    .replace(/\s+/g, ' ').trim();
  while (/\s(de|del|en|por|con|a|al|para)$/i.test(concepto)) concepto = concepto.replace(/\s\S+$/, '');
  // Un concepto genérico ("deuda", "tarjeta") se reemplaza por uno descriptivo
  if (!concepto || /^(deuda|tarjeta|la deuda|la tarjeta|transferencia|pago|abono|cuota|cajero|del cajero)$/i.test(sinTildes(concepto))) {
    concepto = conceptoPorDefecto;
  }
  r.concepto = concepto ? concepto.charAt(0).toUpperCase() + concepto.slice(1) : '';
  r.monto = monto;

  // 5. Categoría: la del destino (deuda, tarjeta, transferencia) o la del concepto
  r.categoria = categoriaFija
    || predictCategory(r.concepto || frase, { kind: r.tipo, history: historial })
    || (r.concepto !== frase ? predictCategory(frase, { kind: r.tipo, history: historial }) : null);

  // 6. Qué tanto se entendió
  r.puntaje = (monto !== null ? 3 : 0) + menciones.length + (r.categoria ? 1 : 0) + (vIngreso || vTransfer || vPago || vCompra ? 1 : 0);
  return r;
}

/** Entre varias transcripciones del mismo dictado, elige la que mejor se entiende. */
export function interpretarMejor(frases: string[], data: AppFinanceData, historial: CategoryHistoryItem[] = []): { frase: string; registro: RegistroInterpretado } | null {
  let mejor: { frase: string; registro: RegistroInterpretado } | null = null;
  frases.forEach((frase, i) => {
    if (!frase || !frase.trim()) return;
    const registro = interpretarRegistro(frase, data, historial);
    // A igualdad, gana la primera (la más probable para el reconocedor)
    if (!mejor || registro.puntaje > mejor.registro.puntaje + (i > 0 ? 0.5 : 0)) mejor = { frase, registro };
  });
  return mejor;
}

/**
 * Texto que orienta al transcriptor de voz: un ejemplo del estilo de los registros
 * y los nombres de cuentas, tarjetas, deudas y presupuesto, para que los escriba igual.
 */
export function vocabularioDictado(data: AppFinanceData): string {
  const nombres = [...new Set(entidades(data).map(e => e.nombre.trim()).filter(Boolean))];
  let lista = '';
  for (const n of nombres) {
    const siguiente = lista ? `${lista}, ${n}` : n;
    if (siguiente.length > 400) break;
    lista = siguiente;
  }
  const ejemplo = 'Pagué $50.000 del mercado desde mi cuenta.';
  return lista ? `${ejemplo} ${lista}.` : ejemplo;
}
