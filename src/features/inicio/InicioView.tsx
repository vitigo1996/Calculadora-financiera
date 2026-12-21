import React from 'react';
import { useFinance } from '../../context/FinanceContext';
import { formatCurrency, availableTrend } from '../../services/financeCalculations';
import { RegistroView } from '../billetera/RegistroView';
import { Wallet, ArrowLeftRight, Receipt, Briefcase, Menu, History } from 'lucide-react';

/** Secciones que se abren desde los botones del inicio. */
export type Seccion = 'movimientos' | 'billetera' | 'deudas' | 'presupuesto' | 'portafolio';

const MENU: { id: Seccion; label: string; icon: React.ComponentType<{ className?: string }> }[] = [
  { id: 'movimientos', label: 'Movimientos', icon: History },
  { id: 'billetera', label: 'Cuentas', icon: Wallet },
  { id: 'deudas', label: 'Deudas', icon: ArrowLeftRight },
  { id: 'presupuesto', label: 'Presupuesto', icon: Receipt },
  { id: 'portafolio', label: 'Portafolio', icon: Briefcase },
];

/** Pantalla de inicio: botón del menú principal, saldo de las cuentas, botones de secciones y botón para registrar. */
export const InicioView: React.FC<{ onOpen: (s: Seccion) => void; onMenu: () => void }> = ({ onOpen, onMenu }) => {
  const { data, hideBalances } = useFinance();

  // Disponible: saldo de cada cuenta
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
      {/* Encabezado: botón del menú principal (Perfil, Análisis y ajustes) */}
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

      {/* Saldo de cada cuenta (izquierda) y, a continuación, la tendencia del último mes */}
      <div className="rounded-3xl bg-blue-600/75 dark:bg-blue-600/35 text-white shadow-md shadow-blue-600/15 dark:shadow-none px-5 py-4 flex items-stretch gap-4">
        <div className="max-w-[60%] min-w-0 flex-shrink-0 space-y-2.5">
          {cuentas.length === 0 ? (
            <p className="text-sm text-white/85">Aún no tienes cuentas. Agrégalas en Cuentas.</p>
          ) : cuentas.map(b => (
            <div key={b.id} className="min-w-0">
              <p className="text-sm font-semibold text-white/90 truncate">{b.nombre}</p>
              <p className="pl-6 text-base leading-tight font-mono font-bold truncate">
                {hideBalances ? '••••••' : formatCurrency(b.saldo || 0, b.moneda || 'COP')}
              </p>
            </div>
          ))}
        </div>
        <svg viewBox="0 0 100 40" preserveAspectRatio="none" aria-hidden="true" className="flex-1 min-w-0 min-h-[64px] self-stretch pointer-events-none">
          <path d={curva.area} fill="white" fillOpacity="0.14" />
          <path d={curva.linea} fill="none" stroke="white" strokeOpacity="0.5" strokeWidth="2" strokeLinejoin="round" strokeLinecap="round" vectorEffect="non-scaling-stroke" />
        </svg>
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

      {/* Botón flotante para registrar un movimiento */}
      <RegistroView soloBoton />
    </div>
  );
};
