import React from 'react';
import { useFinance } from '../../context/FinanceContext';
import { formatCurrency, toBaseCurrency, availableTrend } from '../../services/financeCalculations';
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
  { id: 'ajustes', label: 'Ajustes', icon: Settings },
];

/** Pantalla de inicio: dinero disponible, menú de secciones y Registro. */
export const InicioView: React.FC<{ onOpen: (s: Seccion) => void }> = ({ onOpen }) => {
  const { data, hideBalances } = useFinance();
  const baseCurrency = data.baseCurrency || 'COP';

  // Disponible: suma de todas las cuentas de la Billetera, en la moneda base
  const cuentas = data.billeteraItems || [];
  const disponible = cuentas.reduce((sum, b) => sum + toBaseCurrency(b.saldo || 0, b.moneda, data), 0);

  // Gráfica de fondo: tendencia aproximada del último mes (solo referencia visual)
  const trend = React.useMemo(() => availableTrend(data), [data]);
  const curva = React.useMemo(() => {
    const min = Math.min(...trend);
    const max = Math.max(...trend);
    const rango = max - min;
    const pts = trend.map((v, i) => {
      const x = (i / (trend.length - 1)) * 100;
      const y = rango > 0 ? 36 - ((v - min) / rango) * 28 : 22; // 8 a 36 de 40
      return `${x.toFixed(2)},${y.toFixed(2)}`;
    });
    return { linea: `M ${pts.join(' L ')}`, area: `M 0,40 L ${pts.join(' L ')} L 100,40 Z` };
  }, [trend]);

  return (
    <div className="space-y-5 pb-2">
      {/* Dinero disponible: total, saldo de cada cuenta y tendencia del último mes de fondo */}
      <div className="relative overflow-hidden rounded-3xl bg-blue-600/75 dark:bg-blue-600/35 text-white shadow-md shadow-blue-600/15 dark:shadow-none">
        <svg viewBox="0 0 100 40" preserveAspectRatio="none" aria-hidden="true" className="absolute inset-x-0 bottom-0 w-full h-3/4 pointer-events-none">
          <path d={curva.area} fill="white" fillOpacity="0.14" />
          <path d={curva.linea} fill="none" stroke="white" strokeOpacity="0.45" strokeWidth="2" strokeLinejoin="round" strokeLinecap="round" vectorEffect="non-scaling-stroke" />
        </svg>
        <div className="relative px-5 pt-4 pb-3.5">
          <span className="text-xs font-semibold text-white/80">Disponible</span>
          <div className="mt-0.5 text-[28px] leading-tight font-extrabold font-mono tracking-tight break-all">
            {hideBalances ? '••••••' : formatCurrency(disponible, baseCurrency)}
          </div>
          {cuentas.length > 0 && (
            <div className="mt-3 divide-y divide-white/15">
              {cuentas.map(b => (
                <div key={b.id} className="py-1.5 flex items-center justify-between gap-3 text-sm">
                  <span className="font-semibold text-white/90 truncate">{b.nombre}</span>
                  <span className="font-mono font-bold flex-shrink-0">
                    {hideBalances ? '••••••' : formatCurrency(b.saldo || 0, b.moneda || 'COP')}
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>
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
