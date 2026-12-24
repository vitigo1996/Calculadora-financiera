import React from 'react';
import { useFinance } from '../../context/FinanceContext';
import { BilleteraAccountItem } from '../../models/finance';
import { formatCurrency, availableTrend } from '../../services/financeCalculations';
import { MovimientosView, RegistroEntry, ordenarEntradas } from '../movimientos/MovimientosView';
import { AnalisisView } from '../analisis/AnalisisView';
import { getIconLabel } from '../../components/ui/IconPicker';
import { Wallet, ArrowLeftRight, Receipt, Briefcase, Menu, ChevronRight } from 'lucide-react';

/** Secciones que se abren desde los botones del inicio. */
export type Seccion = 'movimientos' | 'billetera' | 'deudas' | 'presupuesto' | 'portafolio';

/** Botones de secciones (Movimientos se abre desde su recuadro). */
const MENU: { id: Seccion; label: string; icon: React.ComponentType<{ className?: string }> }[] = [
  { id: 'billetera', label: 'Cuentas', icon: Wallet },
  { id: 'deudas', label: 'Deudas', icon: ArrowLeftRight },
  { id: 'presupuesto', label: 'Presupuesto', icon: Receipt },
  { id: 'portafolio', label: 'Portafolio', icon: Briefcase },
];

/** Espacio (px) entre una vuelta y otra de los saldos que se deslizan. */
const ESPACIO = 20;

/** Períodos de la gráfica (días hacia atrás). */
const PERIODOS = [
  { dias: 7, label: '1S', nombre: '1 semana' },
  { dias: 14, label: '2S', nombre: '2 semanas' },
  { dias: 30, label: '1M', nombre: '1 mes' },
];

/** Valor corto para la regla de la gráfica: $2,4 M, $850 mil, $900. */
function valorCorto(v: number): string {
  const signo = v < 0 ? '-' : '';
  const a = Math.abs(v);
  if (a >= 1e6) return `${signo}$${(a / 1e6).toLocaleString('es-CO', { maximumFractionDigits: 1 })} M`;
  if (a >= 1e3) return `${signo}$${Math.round(a / 1e3).toLocaleString('es-CO')} mil`;
  return `${signo}$${Math.round(a)}`;
}

/** Trazo suave que pasa por todos los puntos sin pasarse de los valores (cúbica monótona). */
function curvaSuave(pts: [number, number][]): string {
  const n = pts.length;
  if (n < 2) return pts.length ? `M ${pts[0][0]},${pts[0][1]}` : '';
  const dx: number[] = [], m: number[] = [];
  for (let i = 0; i < n - 1; i++) {
    dx.push(pts[i + 1][0] - pts[i][0]);
    m.push((pts[i + 1][1] - pts[i][1]) / dx[i]);
  }
  // Pendiente en cada punto: plana en picos y valles para no pasarse
  const t = pts.map((_, i) => {
    if (i === 0) return m[0];
    if (i === n - 1) return m[n - 2];
    if (m[i - 1] * m[i] <= 0) return 0;
    return (3 * (dx[i - 1] + dx[i])) / ((2 * dx[i] + dx[i - 1]) / m[i - 1] + (dx[i] + 2 * dx[i - 1]) / m[i]);
  });
  let d = `M ${pts[0][0].toFixed(2)},${pts[0][1].toFixed(2)}`;
  for (let i = 0; i < n - 1; i++) {
    const h = dx[i] / 3;
    const [x0, y0] = pts[i], [x1, y1] = pts[i + 1];
    d += ` C ${(x0 + h).toFixed(2)},${(y0 + t[i] * h).toFixed(2)} ${(x1 - h).toFixed(2)},${(y1 - t[i + 1] * h).toFixed(2)} ${x1.toFixed(2)},${y1.toFixed(2)}`;
  }
  return d;
}

/** Pantalla de inicio: menú, cuentas, gráfica del dinero, secciones, últimos movimientos y análisis. */
export const InicioView: React.FC<{ onOpen: (s: Seccion) => void; onMenu: () => void }> = ({ onOpen, onMenu }) => {
  const { data, hideBalances, baseCurrency } = useFinance();

  const cuentas = data.billeteraItems || [];

  // Gráfica: total de dinero en las cuentas día a día en el período elegido
  const [dias, setDias] = React.useState(30);
  const trend = React.useMemo(() => availableTrend(data, new Date(), dias), [data, dias]);
  const grafica = React.useMemo(() => {
    const min = Math.min(...trend);
    const max = Math.max(...trend);
    // Margen arriba y abajo para que la línea no toque los bordes
    const margen = max > min ? (max - min) * 0.1 : Math.abs(max) * 0.1 || 1;
    const alto = max + margen;
    const bajo = min - margen;
    const y = (v: number) => ((alto - v) / (alto - bajo)) * 40;
    const pts = trend.map((v, i) => [(i / (trend.length - 1)) * 100, y(v)] as [number, number]);
    const linea = curvaSuave(pts);
    // Fechas del eje x: solo en los extremos (inicio del período y hoy)
    const hoy = new Date();
    const fechas = [0, 1].map(f => {
      const i = Math.round(f * (trend.length - 1));
      const fecha = new Date(hoy.getFullYear(), hoy.getMonth(), hoy.getDate() - (trend.length - 1 - i));
      return { pos: (i / (trend.length - 1)) * 100, texto: fecha.toLocaleDateString('es-CO', { day: 'numeric', month: 'short' }) };
    });
    return {
      linea,
      area: `${linea} L 100,40 L 0,40 Z`,
      regla: [alto, (alto + bajo) / 2, bajo],
      fechas
    };
  }, [trend]);

  // Últimos 3 movimientos registrados
  const ultimos = React.useMemo(
    () => ordenarEntradas(data.expenseMovements || [], data.creditCards).slice(0, 3),
    [data.expenseMovements, data.creditCards]
  );

  return (
    <div className="space-y-5">
      {/* Encabezado fijo arriba, con su propio tono: botón del menú y, a la derecha, el saldo de cada cuenta.
          Al tocar los saldos se abre Cuentas, que crece desde esta barra */}
      <header data-barra-saldos className="sticky top-0 z-30 -mx-1 -mt-3 pl-1 pr-3 pt-2 pb-2 flex items-center gap-2 bg-blue-50 dark:bg-slate-800 border-b border-blue-100 dark:border-slate-700/70 rounded-b-3xl shadow-sm">
        <button
          type="button"
          onClick={onMenu}
          aria-label="Menú"
          title="Menú"
          className="w-10 h-10 flex-shrink-0 rounded-xl text-slate-700 dark:text-slate-200 hover:bg-blue-100 dark:hover:bg-slate-700 flex items-center justify-center transition-colors"
        >
          <Menu className="w-7 h-7" />
        </button>
        <button
          type="button"
          onClick={() => onOpen('billetera')}
          aria-label="Abrir cuentas"
          className="flex-1 min-w-0 flex self-stretch items-center text-right"
        >
          {cuentas.length === 0 ? (
            <p className="flex-1 text-right text-xs text-slate-500 dark:text-slate-400">Aún no tienes cuentas. Agrégalas en Cuentas.</p>
          ) : (
            <SaldosCuentas cuentas={cuentas} oculto={hideBalances} />
          )}
        </button>
      </header>

      {/* Gráfica del dinero en las cuentas, con su regla, las fechas y los períodos arriba a la derecha */}
      <div>
        <div className="rounded-3xl bg-blue-600/75 dark:bg-blue-600/35 text-white shadow-md shadow-blue-600/15 dark:shadow-none px-4 pt-3 pb-2">
          {/* Saldo a la izquierda y períodos en la esquina superior derecha */}
          <div className="flex items-center justify-between gap-2">
            <p className="min-w-0 truncate text-[11px] font-semibold text-white/80">
              Saldo{' '}
              <span className="font-mono font-bold text-sm text-white">
                {hideBalances ? '••••••' : formatCurrency(trend[trend.length - 1] || 0, baseCurrency)}
              </span>
            </p>
            <div className="flex-shrink-0 flex gap-1">
              {PERIODOS.map(p => (
                <button
                  key={p.dias}
                  type="button"
                  onClick={() => setDias(p.dias)}
                  aria-label={p.nombre}
                  title={p.nombre}
                  className={`min-w-[34px] px-2 py-1 rounded-lg text-[11px] font-bold transition-colors ${
                    dias === p.dias ? 'bg-white text-blue-700 shadow-sm' : 'bg-white/15 text-white hover:bg-white/25'
                  }`}
                >
                  {p.label}
                </button>
              ))}
            </div>
          </div>
          <div className="mt-1 flex items-stretch gap-2 h-32 py-2">
            <div key={dias} className="relative w-10 flex-shrink-0 text-[9px] leading-none font-semibold text-white/80 animate-fadeIn">
              {grafica.regla.map((v, i) => (
                <span key={i} className="absolute right-0 -translate-y-1/2 whitespace-nowrap" style={{ top: `${i * 50}%` }}>
                  {hideBalances ? '••••' : valorCorto(v)}
                </span>
              ))}
            </div>
            <div className="relative flex-1 min-w-0">
              {/* Líneas de la regla */}
              {[0, 50, 100].map(top => (
                <span key={top} className="absolute inset-x-0 border-t border-white/20" style={{ top: `${top}%` }} />
              ))}
              {/* Se vuelve a dibujar de izquierda a derecha al cambiar el período */}
              <svg key={dias} viewBox="0 0 100 40" preserveAspectRatio="none" aria-hidden="true" className="absolute inset-0 w-full h-full overflow-visible pointer-events-none animate-dibujar">
                <path d={grafica.area} fill="white" fillOpacity="0.14" />
                <path d={grafica.linea} fill="none" stroke="white" strokeOpacity="0.85" strokeWidth="2" strokeLinejoin="round" strokeLinecap="round" vectorEffect="non-scaling-stroke" />
              </svg>
            </div>
          </div>
          {/* Fechas aproximadas (eje x) */}
          <div className="flex gap-2">
            <div className="w-10 flex-shrink-0" />
            <div key={dias} className="relative flex-1 min-w-0 h-4 text-[10px] font-semibold text-white/85 animate-fadeIn">
              {grafica.fechas.map((f, i) => (
                <span
                  key={i}
                  className="absolute top-0 whitespace-nowrap"
                  style={{ left: `${f.pos}%`, transform: `translateX(${i === 0 ? '0' : i === grafica.fechas.length - 1 ? '-100%' : '-50%'})` }}
                >
                  {f.texto}
                </span>
              ))}
            </div>
          </div>
        </div>
      </div>

      {/* Dos columnas: a la izquierda los últimos 3 movimientos (al tocar se abre Movimientos); a la derecha los botones de secciones en 2x2 */}
      <div className="grid grid-cols-2 gap-3 items-start">
        <button
          type="button"
          onClick={() => onOpen('movimientos')}
          className="min-w-0 text-left rounded-2xl bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-800 shadow-sm overflow-hidden active:scale-[0.98] transition-transform"
        >
          <div className="px-3 pt-2 pb-1 flex items-center justify-between gap-1">
            <span className="text-[11px] font-bold text-slate-700 dark:text-slate-200 truncate">Movimientos</span>
            <ChevronRight className="w-3.5 h-3.5 text-slate-400 flex-shrink-0" />
          </div>
          {ultimos.length === 0 ? (
            <p className="px-3 pb-2.5 text-[11px] text-slate-500 dark:text-slate-400">Aún no tienes movimientos.</p>
          ) : (
            <div className="divide-y divide-slate-200 dark:divide-slate-800">
              {ultimos.map(e => <FilaMovimiento key={e.kind === 'card' ? e.purchase.id : e.mov.id} entrada={e} oculto={hideBalances} />)}
            </div>
          )}
        </button>
        <nav className="grid grid-cols-2 gap-x-2 gap-y-3">
          {MENU.map(item => {
            const Icon = item.icon;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => onOpen(item.id)}
                className="min-w-0 flex flex-col items-center gap-1.5 active:scale-95 transition-transform"
              >
                <span className="w-14 h-14 rounded-full bg-blue-100 dark:bg-blue-950/60 text-blue-700 dark:text-blue-300 border border-blue-200 dark:border-blue-800/50 shadow-sm flex items-center justify-center">
                  <Icon className="w-6 h-6" />
                </span>
                <span className="max-w-full text-[11px] font-semibold text-slate-700 dark:text-slate-200 truncate">{item.label}</span>
              </button>
            );
          })}
        </nav>
      </div>

      {/* Análisis de finanzas */}
      <AnalisisView />

      {/* Botón flotante para registrar un movimiento */}
      <MovimientosView soloBoton />
    </div>
  );
};

/** Saldos de las cuentas alineados a la derecha; si no caben, se deslizan solos sin parar. */
const SaldosCuentas: React.FC<{ cuentas: BilleteraAccountItem[]; oculto: boolean }> = ({ cuentas, oculto }) => {
  const cajaRef = React.useRef<HTMLDivElement>(null);
  const filaRef = React.useRef<HTMLDivElement>(null);
  const [ancho, setAncho] = React.useState(0); // Ancho de una vuelta cuando no caben; 0 si caben

  React.useLayoutEffect(() => {
    const caja = cajaRef.current;
    const fila = filaRef.current;
    if (!caja || !fila) return;
    const medir = () => {
      const vuelta = fila.scrollWidth;           // Incluye el espacio final entre vueltas
      setAncho(vuelta - ESPACIO > caja.clientWidth ? vuelta : 0);
    };
    medir();
    const ro = new ResizeObserver(medir);
    ro.observe(caja);
    ro.observe(fila);
    return () => ro.disconnect();
  }, [cuentas, oculto]);

  const items = (copia: boolean) => (
    <div ref={copia ? undefined : filaRef} aria-hidden={copia || undefined} className="flex-shrink-0 flex gap-5" style={{ paddingRight: ESPACIO }}>
      {cuentas.map(b => (
        <div key={b.id} className="flex-shrink-0 text-right">
          <p className="text-sm font-bold text-blue-600 dark:text-blue-400 leading-tight whitespace-nowrap">{b.nombre}</p>
          <p className="text-base font-mono font-bold text-slate-900 dark:text-white leading-tight whitespace-nowrap">
            {oculto ? '••••••' : formatCurrency(b.saldo || 0, b.moneda || 'COP')}
          </p>
        </div>
      ))}
    </div>
  );

  return (
    <div ref={cajaRef} className={`flex-1 min-w-0 overflow-hidden flex ${ancho ? 'justify-start' : 'justify-end'}`}>
      <div
        className={`flex w-max ${ancho ? 'animate-marquesina' : '-mr-5'}`}
        style={ancho ? { animationDuration: `${Math.max(8, ancho / 30)}s` } : undefined}
      >
        {items(false)}
        {ancho > 0 && items(true)}
      </div>
    </div>
  );
};

/** Fila compacta de un movimiento: nombre, categoría y valor. */
const FilaMovimiento: React.FC<{ entrada: RegistroEntry; oculto: boolean }> = ({ entrada, oculto }) => {
  const esTarjeta = entrada.kind === 'card';
  const tipo = esTarjeta ? 'expense' : entrada.mov.type || 'expense';
  const nombre = esTarjeta ? entrada.purchase.concept : entrada.mov.name;
  const icono = esTarjeta
    ? entrada.purchase.icon || 'compras'
    : entrada.mov.icon || (tipo === 'income' ? 'banknote' : tipo === 'transfer' ? 'layers' : 'shopping_bag');
  const monto = esTarjeta ? entrada.purchase.amount : entrada.mov.amount;
  const moneda = esTarjeta ? entrada.purchase.moneda || entrada.card.moneda || 'COP' : entrada.mov.moneda || 'COP';
  const signo = tipo === 'income' ? '+' : tipo === 'transfer' ? '' : '-';

  return (
    <div className="px-3 py-1.5">
      <p className="text-xs font-bold text-slate-800 dark:text-white leading-tight truncate">{nombre}</p>
      <div className="flex items-baseline justify-between gap-2">
        <span className="text-[10px] text-slate-500 dark:text-slate-400 truncate">{getIconLabel(icono)}</span>
        <span className={`text-[11px] font-mono font-bold flex-shrink-0 ${
          tipo === 'income' ? 'text-emerald-600 dark:text-emerald-400' : tipo === 'transfer' ? 'text-blue-600 dark:text-blue-400' : 'text-rose-600 dark:text-rose-400'
        }`}>
          {oculto ? `${signo}••••` : `${signo}${formatCurrency(monto, moneda)}`}
        </span>
      </div>
    </div>
  );
};
