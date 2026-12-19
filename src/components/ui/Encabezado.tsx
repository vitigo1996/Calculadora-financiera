// =============================================================
// Título de cada sección: icono, nombre, ayuda (?) y acciones.
// Se dibuja en la barra de arriba (junto a la flecha para volver
// o debajo de la barrita de la ventana desde abajo).
// =============================================================
import React, { createContext, useContext } from 'react';
import { createPortal } from 'react-dom';
import { Check, Edit2, Plus } from 'lucide-react';
import { InfoButton } from './InfoModal';

/** Lugar de la barra de arriba donde va el título (lo pone la pantalla o la ventana). */
export const EncabezadoContext = createContext<HTMLElement | null>(null);

interface EncabezadoProps {
  icon: React.ReactNode;
  titulo: string;
  onInfo?: () => void;           // Muestra el botón de ayuda
  children?: React.ReactNode;    // Botones a la derecha (editar, agregar)
}

export const Encabezado: React.FC<EncabezadoProps> = ({ icon, titulo, onInfo, children }) => {
  const lugar = useContext(EncabezadoContext);
  const contenido = (
    <div className="flex-1 min-w-0 flex items-center justify-between gap-2">
      <div className="flex items-center gap-2.5 min-w-0">
        <div className="w-9 h-9 rounded-xl bg-indigo-600 text-white border-2 border-indigo-400 flex items-center justify-center shadow-xs flex-shrink-0">
          {icon}
        </div>
        <span className="font-extrabold text-slate-800 dark:text-white text-base tracking-wide uppercase truncate">{titulo}</span>
        {onInfo && <InfoButton onClick={onInfo} />}
      </div>
      {children && <div className="flex items-center gap-2 flex-shrink-0">{children}</div>}
    </div>
  );
  return lugar ? createPortal(contenido, lugar) : contenido;
};

/** Botón para activar o terminar el modo edición de una lista. */
export const BotonEditar: React.FC<{ activo: boolean; onClick: () => void; title: string }> = ({ activo, onClick, title }) => (
  <button
    type="button"
    onClick={onClick}
    className={`p-2 rounded-xl text-xs font-semibold border transition-all flex items-center justify-center shadow-sm ${
      activo
        ? 'bg-blue-600 text-white border-blue-600'
        : 'bg-white dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-300 border-slate-300/80 dark:border-transparent'
    }`}
    title={activo ? 'Listo' : title}
  >
    {activo ? <Check className="w-4 h-4" /> : <Edit2 className="w-4 h-4" />}
  </button>
);

/** Botón para agregar un elemento a la lista. */
export const BotonAgregar: React.FC<{ onClick: () => void; title: string }> = ({ onClick, title }) => (
  <button
    type="button"
    onClick={onClick}
    className="p-2 rounded-xl text-xs font-semibold bg-blue-100 dark:bg-blue-950/60 text-blue-700 dark:text-blue-300 border border-blue-300 dark:border-blue-800/40 hover:bg-blue-200 transition-all flex items-center justify-center shadow-sm"
    title={title}
  >
    <Plus className="w-4 h-4" />
  </button>
);
