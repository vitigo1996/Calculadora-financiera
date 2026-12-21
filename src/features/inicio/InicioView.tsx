import React from 'react';
import { useFinance } from '../../context/FinanceContext';
import { formatCurrency, availableTrend, cardLabel, parsePurchaseDate } from '../../services/financeCalculations';
import { RegistroView, RegistroEntry, ordenarEntradas } from '../billetera/RegistroView';
import { AnalisisView } from '../analisis/AnalisisView';
import { getIconComponent } from '../../components/ui/IconPicker';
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
  { dias: 7, label: '1 semana' },
  { dias: 14, label: '2 semanas' },
  { dias: 30, label: '1 mes' },
];

/** Valor corto para la regla de la gráfica: $2,4 M, $850 mil, $900. */
function valorCorto(v: number): string {
  const signo = v < 0 ? '-' : '';
  const a = Math.abs(v);
  if (a >= 1e6) return `${signo}$${(a / 1e6).toLocaleString('es-CO', { maximumFractionDigits: 1 })} M`;
  if (a >= 1e3) return `${signo}$${Math.round(a / 1e3).toLocaleString('es-CO')} mil`;
  return `${signo}$${Math.round(a)}`;
}

/** Pantalla de inicio: menú, cuentas, gráfica del dinero, secciones, últimos movimientos y análisis. */
export const InicioView: React.FC<{ onOpen: (s: Seccion) => void; onMenu: () => void }> = ({ onOpen, onMenu }) => {
  const { data, hideBalances } = useFinance();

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
    const pts = trend.map((v, i) => `${((i / (trend.length - 1)) * 100).toFixed(2)},${y(v).toFixed(2)}`);
    return {
      linea: `M ${pts.join(' L ')}`,
      area: `M 0,40 L ${pts.join(' L ')} L 100,40 Z`,
      regla: [alto, (alto + bajo) / 2, bajo]
    };
  }, [trend]);

  // Últimos 2 movimientos registrados
  const ultimos = React.useMemo(
    () => ordenarEntradas(data.expenseMovements || [], data.creditCards).slice(0, 2),
    [data.expenseMovements, data.creditCards]
  );

  return (
    <div className="space-y-5 pb-2">
      {/* Encabezado: botón del menú principal (Perfil y ajustes) */}
      <header className="flex items-center px-1 -mb-1">
        <button
          type="button"
          onClick={onMenu}
          aria-label="Menú"
          title="Menú"
          className="w-10 h-10 rounded-xl text-slate-700 dark:text-slate-200 hover:bg-slate-200/60 dark:hover:bg-slate-800 flex items-center justify-center transition-colors"
        >
          <Menu className="w-7 h-7" />
        </button>
      </header>

      {/* Cuentas: una tarjetita por cuenta, en fila desplazable */}
      {cuentas.length === 0 ? (
        <p className="px-1 text-sm text-slate-500 dark:text-slate-400">Aún no tienes cuentas. Agrégalas en Cuentas.</p>
      ) : (
        <div className="-mx-1 px-1 flex gap-2.5 overflow-x-auto overscroll-x-contain [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
          {cuentas.map(b => (
            <div
              key={b.id}
              className="flex-shrink-0 min-w-[120px] max-w-[200px] px-4 py-3 rounded-2xl bg-white dark:bg-slate-800/80 border border-slate-200 dark:border-slate-700/60 shadow-sm"
            >
              <p className="text-xs font-semibold text-slate-600 dark:text-slate-300 truncate">{b.nombre}</p>
              <p className="mt-0.5 text-sm font-mono font-bold text-slate-800 dark:text-white truncate">
                {hideBalances ? '••••••' : formatCurrency(b.saldo || 0, b.moneda || 'COP')}
              </p>
            </div>
          ))}
        </div>
      )}

      {/* Gráfica del dinero en las cuentas, con su regla y los períodos abajo */}
      <div className="rounded-3xl bg-blue-600/75 dark:bg-blue-600/35 text-white shadow-md shadow-blue-600/15 dark:shadow-none px-4 pt-4 pb-3">
        <div className="flex items-stretch gap-2 h-32 py-2">
          <div className="relative w-14 flex-shrink-0 text-[10px] font-mono font-semibold text-white/85">
            {grafica.regla.map((v, i) => (
              <span key={i} className="absolute right-0 -translate-y-1/2 whitespace-nowrap" style={{ top: `${i * 50}%` }}>
                {hideBalances ? '••••' : valorCorto(v)}
              </span>
            ))}
          </div>
          <svg viewBox="0 0 100 40" preserveAspectRatio="none" aria-hidden="true" className="flex-1 min-w-0 h-full overflow-visible pointer-events-none">
            {[0, 20, 40].map(y => (
              <line key={y} x1="0" x2="100" y1={y} y2={y} stroke="white" strokeOpacity="0.2" strokeWidth="1" vectorEffect="non-scaling-stroke" />
            ))}
            <path d={grafica.area} fill="white" fillOpacity="0.14" />
            <path d={grafica.linea} fill="none" stroke="white" strokeOpacity="0.85" strokeWidth="2" strokeLinejoin="round" strokeLinecap="round" vectorEffect="non-scaling-stroke" />
          </svg>
        </div>
        <div className="mt-2 flex justify-center gap-2">
          {PERIODOS.map(p => (
            <button
              key={p.dias}
              type="button"
              onClick={() => setDias(p.dias)}
              className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-colors ${
                dias === p.dias ? 'bg-white text-blue-700' : 'bg-white/15 text-white hover:bg-white/25'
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

      {/* Últimos 2 movimientos: al tocar se abre Movimientos */}
      <button
        type="button"
        onClick={() => onOpen('movimientos')}
        className="w-full text-left rounded-3xl bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-800 shadow-sm overflow-hidden active:scale-[0.99] transition-transform"
      >
        <div className="px-4 pt-3 pb-2 flex items-center justify-between">
          <span className="text-sm font-bold text-slate-800 dark:text-white">Últimos movimientos</span>
          <ChevronRight className="w-4 h-4 text-slate-400" />
        </div>
        {ultimos.length === 0 ? (
          <p className="px-4 pb-4 text-xs text-slate-500 dark:text-slate-400">Aún no tienes movimientos.</p>
        ) : (
          <div className="divide-y divide-slate-200 dark:divide-slate-800">
            {ultimos.map(e => <FilaMovimiento key={e.kind === 'card' ? e.purchase.id : e.mov.id} entrada={e} oculto={hideBalances} />)}
          </div>
        )}
      </button>

      {/* Análisis de finanzas */}
      <AnalisisView />

      {/* Botón flotante para registrar un movimiento */}
      <RegistroView soloBoton />
    </div>
  );
};

/** Fila compacta de un movimiento: categoría, concepto, fecha y monto. */
const FilaMovimiento: React.FC<{ entrada: RegistroEntry; oculto: boolean }> = ({ entrada, oculto }) => {
  const esTarjeta = entrada.kind === 'card';
  const tipo = esTarjeta ? 'expense' : entrada.mov.type || 'expense';
  const nombre = esTarjeta ? entrada.purchase.concept : entrada.mov.name;
  const icono = esTarjeta
    ? entrada.purchase.icon || 'compras'
    : entrada.mov.icon || (tipo === 'income' ? 'banknote' : tipo === 'transfer' ? 'layers' : 'shopping_bag');
  const Icono = getIconComponent(icono);
  const monto = esTarjeta ? entrada.purchase.amount : entrada.mov.amount;
  const moneda = esTarjeta ? entrada.purchase.moneda || entrada.card.moneda || 'COP' : entrada.mov.moneda || 'COP';
  const fecha = esTarjeta ? parsePurchaseDate(entrada.purchase.date, entrada.purchase.id) : new Date(entrada.mov.date);
  const signo = tipo === 'income' ? '+' : tipo === 'transfer' ? '' : '-';
  const detalle = esTarjeta ? cardLabel(entrada.card.name) : entrada.mov.sourceAccountName;

  return (
    <div className="px-4 py-3 flex items-center gap-3">
      <span className={`w-9 h-9 rounded-xl border flex items-center justify-center flex-shrink-0 ${
        esTarjeta
          ? 'bg-violet-100 dark:bg-violet-950/60 text-violet-700 dark:text-violet-300 border-violet-200 dark:border-violet-800/50'
          : 'bg-blue-100 dark:bg-blue-950/60 text-blue-700 dark:text-blue-300 border-blue-200 dark:border-blue-800/50'
      }`}>
        <Icono className="w-4 h-4" />
      </span>
      <div className="min-w-0 flex-1">
        <p className="text-sm font-bold text-slate-800 dark:text-white truncate">{nombre}</p>
        <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
          {fecha && !isNaN(fecha.getTime()) && `${fecha.toLocaleDateString('es-CO', { day: 'numeric', month: 'short' })} · `}{detalle}
        </p>
      </div>
      <span className={`font-mono font-bold text-sm flex-shrink-0 ${
        tipo === 'income' ? 'text-emerald-600 dark:text-emerald-400' : tipo === 'transfer' ? 'text-blue-600 dark:text-blue-400' : 'text-rose-600 dark:text-rose-400'
      }`}>
        {oculto ? `${signo}••••••` : `${signo}${formatCurrency(monto, moneda)}`}
      </span>
    </div>
  );
};
