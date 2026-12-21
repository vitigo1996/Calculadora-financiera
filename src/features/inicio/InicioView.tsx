import React from 'react';
import { useFinance } from '../../context/FinanceContext';
import { formatCurrency, availableTrend } from '../../services/financeCalculations';
import { RegistroView, RegistroEntry, ordenarEntradas } from '../billetera/RegistroView';
import { AnalisisView } from '../analisis/AnalisisView';
import { getIconLabel } from '../../components/ui/IconPicker';
import { Wallet, ArrowLeftRight, Receipt, Briefcase, Menu, History, ChevronRight } from 'lucide-react';

/** Secciones que se abren desde los botones del inicio. */
export type Seccion = 'movimientos' | 'billetera' | 'deudas' | 'presupuesto' | 'portafolio';

const MENU: { id: Seccion; label: string; icon: React.ComponentType<{ className?: string }> }[] = [
  { id: 'movimientos', label: 'Movimientos', icon: History },
  { id: 'billetera', label: 'Cuentas', icon: Wallet },
  { id: 'deudas', label: 'Deudas', icon: ArrowLeftRight },
  { id: 'presupuesto', label: 'Presupuesto', icon: Receipt },
  { id: 'portafolio', label: 'Portafolio', icon: Briefcase },
];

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

  // Últimos 2 movimientos registrados
  const ultimos = React.useMemo(
    () => ordenarEntradas(data.expenseMovements || [], data.creditCards).slice(0, 2),
    [data.expenseMovements, data.creditCards]
  );

  return (
    <div className="space-y-5 pb-2">
      {/* Encabezado fijo arriba: botón del menú principal y, a su lado, el saldo de cada cuenta (fila desplazable) */}
      <header className="sticky top-0 z-30 -mx-1 -mt-3 pl-1 pt-2 pb-2 flex items-center gap-1 bg-slate-50 dark:bg-slate-900">
        <button
          type="button"
          onClick={onMenu}
          aria-label="Menú"
          title="Menú"
          className="w-10 h-10 flex-shrink-0 rounded-xl text-slate-700 dark:text-slate-200 hover:bg-slate-200/60 dark:hover:bg-slate-800 flex items-center justify-center transition-colors"
        >
          <Menu className="w-7 h-7" />
        </button>
        {cuentas.length === 0 ? (
          <p className="px-1 text-xs text-slate-500 dark:text-slate-400">Aún no tienes cuentas. Agrégalas en Cuentas.</p>
        ) : (
          <div className="flex-1 min-w-0 pl-1 pr-3 flex gap-5 overflow-x-auto overscroll-x-contain [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
            {cuentas.map(b => (
              <div key={b.id} className="flex-shrink-0 max-w-[160px]">
                <p className="text-[11px] font-semibold text-slate-500 dark:text-slate-400 leading-tight truncate">{b.nombre}</p>
                <p className="text-sm font-mono font-bold text-slate-800 dark:text-white leading-tight truncate">
                  {hideBalances ? '••••••' : formatCurrency(b.saldo || 0, b.moneda || 'COP')}
                </p>
              </div>
            ))}
          </div>
        )}
      </header>

      {/* Gráfica del dinero en las cuentas, con su regla y las fechas; los períodos van debajo, fuera del recuadro */}
      <div className="space-y-2">
        <div className="rounded-3xl bg-blue-600/75 dark:bg-blue-600/35 text-white shadow-md shadow-blue-600/15 dark:shadow-none px-4 pt-3 pb-2">
          <p className="text-[11px] font-semibold text-white/80">
            Saldo total{' '}
            <span className="font-mono font-bold text-sm text-white">
              {hideBalances ? '••••••' : formatCurrency(trend[trend.length - 1] || 0, baseCurrency)}
            </span>
          </p>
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
        <div className="flex justify-center gap-2">
          {PERIODOS.map(p => (
            <button
              key={p.dias}
              type="button"
              onClick={() => setDias(p.dias)}
              aria-label={p.nombre}
              title={p.nombre}
              className={`min-w-[44px] px-3 py-1.5 rounded-xl text-xs font-bold transition-colors ${
                dias === p.dias
                  ? 'bg-blue-600 text-white shadow-sm'
                  : 'bg-white dark:bg-slate-800/80 text-slate-600 dark:text-slate-300 border border-slate-200 dark:border-slate-700/60 hover:bg-slate-50 dark:hover:bg-slate-800'
              }`}
            >
              {p.label}
            </button>
          ))}
        </div>
      </div>

      {/* Botones de secciones (círculos con el nombre debajo): se deslizan a los lados si no caben */}
      <nav className="-mx-1 px-1 flex gap-2 overflow-x-auto overscroll-x-contain [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
        {MENU.map(item => {
          const Icon = item.icon;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => onOpen(item.id)}
              className="flex-1 min-w-[64px] flex flex-col items-center gap-1.5 active:scale-95 transition-transform"
            >
              <span className="w-14 h-14 rounded-full bg-blue-100 dark:bg-blue-950/60 text-blue-700 dark:text-blue-300 border border-blue-200 dark:border-blue-800/50 shadow-sm flex items-center justify-center">
                <Icon className="w-6 h-6" />
              </span>
              <span className="text-[11px] font-semibold text-slate-700 dark:text-slate-200 whitespace-nowrap">{item.label}</span>
            </button>
          );
        })}
      </nav>

      {/* Dos columnas: a la izquierda los últimos 2 movimientos (al tocar se abre Movimientos) */}
      <div className="grid grid-cols-2 gap-3">
        <button
          type="button"
          onClick={() => onOpen('movimientos')}
          className="min-w-0 text-left rounded-2xl bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-800 shadow-sm overflow-hidden active:scale-[0.98] transition-transform"
        >
          <div className="px-3 pt-2 pb-1 flex items-center justify-between gap-1">
            <span className="text-[11px] font-bold text-slate-700 dark:text-slate-200 truncate">Últimos movimientos</span>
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
        <div />
      </div>

      {/* Análisis de finanzas */}
      <AnalisisView />

      {/* Botón flotante para registrar un movimiento */}
      <RegistroView soloBoton />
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
