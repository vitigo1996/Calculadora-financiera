// =============================================================
// Acerca de: nombre, versión, desarrollador y privacidad.
// =============================================================
import React from 'react';
import { X, ShieldCheck } from 'lucide-react';
import { ModalPortal } from '../../components/ui/ModalPortal';
import { version } from '../../../package.json';

export const AcercaDeModal: React.FC<{ isOpen: boolean; onClose: () => void }> = ({ isOpen, onClose }) => {
  if (!isOpen) return null;

  return (
    <ModalPortal>
      <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-sm overflow-y-auto p-4 pb-8 sm:p-6 flex justify-center items-start sm:items-center animate-fadeIn modal-backdrop-scroll">
        <div className="relative bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-800 rounded-3xl p-6 max-w-sm w-full shadow-2xl animate-scaleUp space-y-4 my-auto modal-card-scroll">
          <button
            type="button"
            onClick={onClose}
            aria-label="Cerrar"
            className="absolute top-4 right-4 p-1.5 rounded-xl bg-slate-100 dark:bg-slate-800 text-slate-500 hover:text-slate-800 dark:hover:text-white transition-colors"
          >
            <X className="w-4 h-4" />
          </button>

          <div className="flex flex-col items-center text-center pt-2">
            <img src="/app-icon.png" alt="" className="w-16 h-16 rounded-2xl shadow-md" />
            <h3 className="text-lg font-bold text-slate-800 dark:text-white mt-3">Mis Finanzas</h3>
            <span className="text-xs font-semibold text-slate-500 dark:text-slate-400">Versión {version}</span>
          </div>

          <p className="text-sm text-slate-600 dark:text-slate-300 leading-relaxed text-center">
            Controla tus cuentas, gastos, presupuesto, deudas y ahorros en un solo lugar.
          </p>

          <div className="rounded-2xl border border-slate-200 dark:border-slate-700 divide-y divide-slate-200 dark:divide-slate-700 text-xs">
            <div className="flex justify-between gap-3 p-3">
              <span className="text-slate-500 dark:text-slate-400">Desarrollada por</span>
              <span className="font-semibold text-slate-800 dark:text-white">Vitigo</span>
            </div>
            <div className="flex justify-between gap-3 p-3">
              <span className="text-slate-500 dark:text-slate-400">Versión</span>
              <span className="font-semibold text-slate-800 dark:text-white">{version}</span>
            </div>
          </div>

          <div className="flex gap-2.5 rounded-2xl bg-emerald-50 dark:bg-emerald-950/30 border border-emerald-200/70 dark:border-emerald-800/40 p-3">
            <ShieldCheck className="w-4 h-4 text-emerald-600 dark:text-emerald-400 flex-shrink-0 mt-0.5" />
            <p className="text-xs text-slate-700 dark:text-slate-300 leading-relaxed">
              Tus datos se guardan solo en este dispositivo. La app no usa cuentas ni envía tu información; solo consulta en internet la tasa del dólar.
            </p>
          </div>

          <p className="text-[11px] text-slate-500 dark:text-slate-400 text-center">© 2026 Vitigo. Todos los derechos reservados.</p>
        </div>
      </div>
    </ModalPortal>
  );
};
