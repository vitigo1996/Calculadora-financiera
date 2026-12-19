import React from 'react';
import { useFinance } from '../../context/FinanceContext';
import { formatCurrency, availableTrend } from '../../services/financeCalculations';
import { RegistroView } from '../billetera/RegistroView';
import { Wallet, ArrowLeftRight, Receipt, Briefcase, PieChart, Settings } from 'lucide-react';

/** Secciones que se abren desde el menú de inicio. */
export type Seccion = 'billetera' | 'deudas' | 'presupuesto' | 'portafolio' | 'analisis' | 'ajustes';

const MENU: { id: Seccion; label: string; icon: React.ComponentType<{ className?: string }> }[] = [
  { id: 'billetera', label: 'Billetera', icon: Wallet },
  { id: 'deudas', label: 'Deudas', icon: ArrowLeftRight },
  { id: 'presupuesto', label: 'Presupuesto', icon: Receipt },
  { id: 'portafolio', label: 'Portafolio', icon: Briefcase },
  { id: 'analisis', label: 'Análisis', icon: PieChart },
];

/** Pantalla de inicio: nombre de la app y Ajustes, saldo de las cuentas, menú de secciones y Registro. */
export const InicioView: React.FC<{ onOpen: (s: Seccion) => void }> = ({ onOpen }) => {
  const { data, hideBalances } = useFinance();

  // Disponible: saldo de cada cuenta de la Billetera
  const cuentas = data.billeteraItems || [];

  // Gráfica de fondo: tendencia aproximada del último mes (solo referencia visual)
  const trend = React.useMemo(() => availableTrend(data), [data]);
  const curva = React.useMemo(() => {
    const min = Math.min(...trend);
    const max = Math.max(...trend);
    const rango = max - min;
    const pts = trend.map((v, i) => {
      const x = (i / (trend.length - 1)) * 100;
      const y = rango > 0 ? 36 - ((v - min) / rango) * 30 : 21; // 6 a 36 de 40
      return `${x.toFixed(2)},${y.toFixed(2)}`;
    });
    return { linea: `M ${pts.join(' L ')}`, area: `M 0,40 L ${pts.join(' L ')} L 100,40 Z` };
  }, [trend]);

  return (
    <div className="space-y-5 pb-2">
      {/* Encabezado: nombre de la app y botón de Ajustes */}
      <header className="flex items-center justify-between px-2 -mb-1">
        <h1 className="text-lg font-extrabold tracking-tight text-slate-800 dark:text-white">Mis Finanzas</h1>
        <button
          type="button"
          onClick={() => onOpen('ajustes')}
          aria-label="Ajustes"
          title="Ajustes"
          className="w-10 h-10 rounded-full bg-white dark:bg-slate-800/80 border border-slate-200 dark:border-slate-700/60 shadow-sm text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800 flex items-center justify-center transition-colors"
        >
          <Settings className="w-5 h-5" />
        </button>
      </header>

      {/* Saldo de cada cuenta (izquierda) y tendencia del último mes (derecha) */}
      <div className="rounded-3xl bg-blue-600/75 dark:bg-blue-600/35 text-white shadow-md shadow-blue-600/15 dark:shadow-none px-5 py-4 flex items-stretch gap-3">
        <div className="flex-1 min-w-0 space-y-2.5">
          {cuentas.length === 0 ? (
            <p className="text-sm text-white/85">Aún no tienes cuentas. Agrégalas en Billetera.</p>
          ) : cuentas.map(b => (
            <div key={b.id} className="min-w-0">
              <p className="text-sm font-semibold text-white/90 truncate">{b.nombre}</p>
              <p className="pl-3 text-base leading-tight font-mono font-bold truncate">
                {hideBalances ? '••••••' : formatCurrency(b.saldo || 0, b.moneda || 'COP')}
              </p>
            </div>
          ))}
        </div>
        <svg viewBox="0 0 100 40" preserveAspectRatio="none" aria-hidden="true" className="w-[42%] min-h-[64px] self-stretch flex-shrink-0 pointer-events-none">
          <path d={curva.area} fill="white" fillOpacity="0.14" />
          <path d={curva.linea} fill="none" stroke="white" strokeOpacity="0.5" strokeWidth="2" strokeLinejoin="round" strokeLinecap="round" vectorEffect="non-scaling-stroke" />
        </svg>
      </div>

      {/* Menú flotante de secciones: se desliza a los lados */}
      <nav className="-mx-1 px-1 flex gap-2.5 overflow-x-auto overscroll-x-contain [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
        {MENU.map(item => {
          const Icon = item.icon;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => onOpen(item.id)}
              className="w-[76px] flex-shrink-0 flex flex-col items-center gap-1.5 pt-3 pb-2.5 rounded-2xl bg-white dark:bg-slate-800/80 border border-slate-200 dark:border-slate-700/60 shadow-sm hover:bg-slate-50 dark:hover:bg-slate-800 active:scale-95 transition-all"
            >
              <span className="w-10 h-10 rounded-xl bg-blue-100 dark:bg-blue-950/60 text-blue-700 dark:text-blue-300 flex items-center justify-center">
                <Icon className="w-5 h-5" />
              </span>
              <span className="text-[11px] font-semibold text-slate-700 dark:text-slate-200 whitespace-nowrap">{item.label}</span>
            </button>
          );
        })}
      </nav>

      <RegistroView />
    </div>
  );
};
