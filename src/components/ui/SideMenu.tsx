// =============================================================
// Menú principal: panel que entra desde la izquierda con Perfil
// y los ajustes de la app (incluye ocultar saldos). Se cierra tocando el fondo.
// =============================================================
import React, { useEffect, useState } from 'react';
import { User, Sun, Moon, Palette, Coins, GraduationCap, Database, RefreshCw, Info, ChevronRight, Eye, EyeOff } from 'lucide-react';
import { ModalPortal } from './ModalPortal';
import { CustomSelect } from './CustomSelect';
import { ConfirmModal } from './ConfirmModal';
import { useFinance } from '../../context/FinanceContext';
import { useTheme, ACCENTS } from '../../context/ThemeContext';
import { TutorialModal } from '../../features/ajustes/TutorialModal';

/** Pantallas que se abren desde el menú. */
export type MenuItem = 'perfil' | 'tema' | 'respaldo' | 'acerca';

const DURACION = 240; // ms de la animación de entrar y salir

interface SideMenuProps {
  isOpen: boolean;                    // false: sale hacia la izquierda y luego avisa con onExited
  onClose: () => void;
  onExited: () => void;
  onSelect: (item: MenuItem) => void;
}

const ICON_BOX = 'w-9 h-9 rounded-xl flex items-center justify-center flex-shrink-0';
const ICON_AZUL = `${ICON_BOX} bg-blue-100 dark:bg-blue-950/60 text-blue-700 dark:text-blue-300`;
const FILA = 'w-full flex items-center justify-between gap-2 px-3 py-3 rounded-2xl text-left';
const FILA_BOTON = `${FILA} hover:bg-slate-100 dark:hover:bg-slate-800 active:bg-slate-200 dark:active:bg-slate-800 transition-colors`;

export const SideMenu: React.FC<SideMenuProps> = ({ isOpen, onClose, onExited, onSelect }) => {
  const [shown, setShown] = useState(false);
  const { baseCurrency, setBaseCurrency, resetToDefault, hideBalances, toggleHideBalances } = useFinance();
  const { theme, toggleTheme, accent } = useTheme();
  const [showTutorial, setShowTutorial] = useState(false);
  const [showResetConfirm, setShowResetConfirm] = useState(false);

  useEffect(() => {
    if (isOpen) {
      const id = requestAnimationFrame(() => setShown(true));
      return () => cancelAnimationFrame(id);
    }
    setShown(false);
    const t = setTimeout(onExited, DURACION);
    return () => clearTimeout(t);
  }, [isOpen]); // eslint-disable-line react-hooks/exhaustive-deps

  // Fila que abre una pantalla, una ventana o cambia un ajuste
  const fila = (icon: React.ReactNode, label: string, onClick: () => void, right?: React.ReactNode, peligro = false) => (
    <button type="button" onClick={onClick} className={FILA_BOTON}>
      <span className="flex items-center gap-3 min-w-0">
        <span className={peligro ? `${ICON_BOX} bg-rose-100 dark:bg-rose-950/60 text-rose-600 dark:text-rose-400` : ICON_AZUL}>{icon}</span>
        <span className={`font-bold text-sm truncate ${peligro ? 'text-rose-600 dark:text-rose-400' : 'text-slate-800 dark:text-white'}`}>{label}</span>
      </span>
      {right}
    </button>
  );
  const chevron = <ChevronRight className="w-4 h-4 text-slate-400 flex-shrink-0" />;
  const temaActual = ACCENTS.find(t => t.value === accent);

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
          className={`absolute inset-y-0 left-0 w-72 max-w-[85%] overflow-y-auto overscroll-contain bg-white dark:bg-slate-900 shadow-2xl border-r border-slate-200 dark:border-slate-800 rounded-r-3xl px-2 transition-transform ease-out ${shown ? 'translate-x-0' : '-translate-x-full'}`}
          style={{
            paddingTop: 'calc(env(safe-area-inset-top, 0px) + 1.25rem)',
            paddingBottom: 'calc(env(safe-area-inset-bottom, 0px) + 1.25rem)',
            transitionDuration: `${DURACION}ms`
          }}
        >
          <div className="space-y-0.5">
            {fila(<User className="w-5 h-5" />, 'Perfil', () => onSelect('perfil'))}

            {/* Modo visual: cambia entre claro y oscuro */}
            {fila(theme === 'dark' ? <Moon className="w-5 h-5" /> : <Sun className="w-5 h-5" />, 'Modo Visual', toggleTheme, (
              <span className="flex items-center gap-1.5 px-3 py-1.5 rounded-2xl text-xs font-bold bg-slate-100 dark:bg-slate-800 text-slate-800 dark:text-white border border-slate-300/80 dark:border-slate-700 flex-shrink-0">
                {theme === 'dark' ? <Moon className="w-3.5 h-3.5 text-blue-400" /> : <Sun className="w-3.5 h-3.5 text-amber-500" />}
                {theme === 'dark' ? 'Oscuro' : 'Claro'}
              </span>
            ))}

            {fila(<Palette className="w-5 h-5" />, 'Tema de colores', () => onSelect('tema'), (
              <span className="flex items-center gap-1.5 flex-shrink-0 text-xs font-semibold text-slate-500 dark:text-slate-400">
                <span className="w-3 h-3 rounded-full" style={{ backgroundColor: temaActual?.color }} />
                {temaActual?.label}
                {chevron}
              </span>
            ))}

            {/* Ocultar saldos */}
            {fila(hideBalances ? <EyeOff className="w-5 h-5" /> : <Eye className="w-5 h-5" />, 'Ocultar saldos', toggleHideBalances, (
              <span className={`flex items-center gap-1.5 px-3 py-1.5 rounded-2xl text-xs font-bold border flex-shrink-0 ${
                hideBalances
                  ? 'bg-blue-600 text-white border-blue-600'
                  : 'bg-slate-100 dark:bg-slate-800 text-slate-800 dark:text-white border-slate-300/80 dark:border-slate-700'
              }`}>
                {hideBalances ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5 text-slate-500 dark:text-slate-400" />}
                {hideBalances ? 'Oculto' : 'Visible'}
              </span>
            ))}

            {/* Moneda base */}
            <div className={FILA}>
              <span className="flex items-center gap-3 min-w-0">
                <span className={ICON_AZUL}><Coins className="w-5 h-5" /></span>
                <span className="font-bold text-sm text-slate-800 dark:text-white truncate">Moneda Base</span>
              </span>
              <CustomSelect
                value={baseCurrency}
                onChange={(val) => setBaseCurrency(val as 'COP' | 'USD')}
                options={[
                  { value: 'COP', label: 'COP ($)' },
                  { value: 'USD', label: 'USD ($)' }
                ]}
                fullWidth={false}
                size="sm"
                className="w-24 flex-shrink-0"
              />
            </div>

            {fila(<GraduationCap className="w-5 h-5" />, 'Tutorial', () => setShowTutorial(true), chevron)}
            {fila(<Database className="w-5 h-5" />, 'Respaldo de datos', () => onSelect('respaldo'), chevron)}
            {fila(<RefreshCw className="w-5 h-5" />, 'Restablecer', () => setShowResetConfirm(true), chevron, true)}
            {fila(<Info className="w-5 h-5" />, 'Acerca de', () => onSelect('acerca'), chevron)}
          </div>
        </nav>
      </div>

      <TutorialModal isOpen={showTutorial} onClose={() => setShowTutorial(false)} />

      {/* Confirmación para restablecer datos */}
      <ConfirmModal
        isOpen={showResetConfirm}
        title="Restablecer"
        message="Se borrarán todos tus datos: cuentas, movimientos, deudas, presupuesto y portafolio. Esta acción no se puede deshacer."
        confirmText="Restablecer"
        cancelText="Cancelar"
        variant="danger"
        onConfirm={() => {
          resetToDefault();
          setShowResetConfirm(false);
        }}
        onCancel={() => setShowResetConfirm(false)}
      />
    </ModalPortal>
  );
};
