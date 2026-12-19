// =============================================================
// Menú principal: panel que entra desde la izquierda con
// Perfil, Ajustes y Análisis. Se cierra tocando el fondo.
// =============================================================
import React, { useEffect, useState } from 'react';
import { User, Settings, PieChart } from 'lucide-react';
import { ModalPortal } from './ModalPortal';

export type MenuItem = 'perfil' | 'ajustes' | 'analisis';

const ITEMS: { id: MenuItem; label: string; icon: React.ComponentType<{ className?: string }> }[] = [
  { id: 'perfil', label: 'Perfil', icon: User },
  { id: 'ajustes', label: 'Ajustes', icon: Settings },
  { id: 'analisis', label: 'Análisis', icon: PieChart },
];

const DURACION = 240; // ms de la animación de entrar y salir

interface SideMenuProps {
  isOpen: boolean;                    // false: sale hacia la izquierda y luego avisa con onExited
  onClose: () => void;
  onExited: () => void;
  onSelect: (item: MenuItem) => void;
}

export const SideMenu: React.FC<SideMenuProps> = ({ isOpen, onClose, onExited, onSelect }) => {
  const [shown, setShown] = useState(false);

  useEffect(() => {
    if (isOpen) {
      const id = requestAnimationFrame(() => setShown(true));
      return () => cancelAnimationFrame(id);
    }
    setShown(false);
    const t = setTimeout(onExited, DURACION);
    return () => clearTimeout(t);
  }, [isOpen]); // eslint-disable-line react-hooks/exhaustive-deps

  return (
    <ModalPortal>
      <div className="side-menu fixed inset-0 z-40">
        <div
          onClick={onClose}
          className={`absolute inset-0 bg-black/50 transition-opacity ${shown ? 'opacity-100' : 'opacity-0'}`}
          style={{ transitionDuration: `${DURACION}ms` }}
        />
        <nav
          aria-label="Menú principal"
          className={`absolute inset-y-0 left-0 w-64 max-w-[78%] bg-white dark:bg-slate-900 shadow-2xl border-r border-slate-200 dark:border-slate-800 px-3 transition-transform ease-out ${shown ? 'translate-x-0' : '-translate-x-full'}`}
          style={{ paddingTop: 'calc(env(safe-area-inset-top, 0px) + 1.25rem)', transitionDuration: `${DURACION}ms` }}
        >
          <div className="space-y-1">
            {ITEMS.map(item => {
              const Icon = item.icon;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => onSelect(item.id)}
                  className="w-full flex items-center gap-3 px-3 py-3 rounded-2xl text-left hover:bg-slate-100 dark:hover:bg-slate-800 active:bg-slate-200 dark:active:bg-slate-800 transition-colors"
                >
                  <span className="w-9 h-9 rounded-xl bg-blue-100 dark:bg-blue-950/60 text-blue-700 dark:text-blue-300 flex items-center justify-center flex-shrink-0">
                    <Icon className="w-5 h-5" />
                  </span>
                  <span className="font-bold text-sm text-slate-800 dark:text-white">{item.label}</span>
                </button>
              );
            })}
          </div>
        </nav>
      </div>
    </ModalPortal>
  );
};
