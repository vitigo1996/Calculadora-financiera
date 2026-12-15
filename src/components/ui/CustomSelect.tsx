import React, { useState, useRef, useEffect } from 'react';
import { createPortal } from 'react-dom';
import { ChevronDown, Check, X } from 'lucide-react';

interface CustomSelectOption<T extends string | number> {
  value: T;
  label: string;
  icon?: React.ComponentType<{ className?: string }>;
  group?: string;
}

interface CustomSelectProps<T extends string | number> {
  value: T;
  onChange: (value: T) => void;
  options: CustomSelectOption<T>[];
  placeholder?: string;
  disabled?: boolean;
  className?: string; // Container wrapper classes
  buttonClassName?: string; // Button trigger classes override/extension
  dropdownClassName?: string;
  align?: 'left' | 'right';
  fullWidth?: boolean;
  size?: 'sm' | 'md';
  title?: string; // Título de la ventana de selección (por defecto, el placeholder)
}

export const CustomSelect = <T extends string | number>({
  value,
  onChange,
  options,
  placeholder = 'Seleccionar...',
  disabled = false,
  className = '',
  buttonClassName = '',
  dropdownClassName = '',
  align = 'left',
  fullWidth = true,
  size = 'md',
  title
}: CustomSelectProps<T>) => {
  const [isOpen, setIsOpen] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);
  const buttonRef = useRef<HTMLButtonElement>(null);
  const listRef = useRef<HTMLDivElement>(null);

  // Las opciones se muestran en una ventana centrada sobre la pantalla.
  // 'align' se conserva por compatibilidad; ya no afecta la posición.
  void align;

  // Cerrar con Escape y bloquear el desplazamiento del fondo mientras está abierta
  useEffect(() => {
    if (!isOpen) return;
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setIsOpen(false);
    };
    document.addEventListener('keydown', handleKeyDown);
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    // Lleva a la vista la opción seleccionada
    requestAnimationFrame(() => {
      listRef.current?.querySelector('[data-selected="true"]')?.scrollIntoView({ block: 'center' });
    });
    return () => {
      document.removeEventListener('keydown', handleKeyDown);
      document.body.style.overflow = prevOverflow;
    };
  }, [isOpen]);

  const selectedOption = options.find(opt => String(opt.value) === String(value));
  const SelectedIcon = selectedOption?.icon;

  // Group options if any option has a group
  const hasGroups = options.some(opt => Boolean(opt.group));
  const groupedOptions: { group?: string; items: CustomSelectOption<T>[] }[] = [];

  if (hasGroups) {
    const groupMap = new Map<string, CustomSelectOption<T>[]>();
    const ungrouped: CustomSelectOption<T>[] = [];

    options.forEach(opt => {
      if (opt.group) {
        if (!groupMap.has(opt.group)) {
          groupMap.set(opt.group, []);
        }
        groupMap.get(opt.group)!.push(opt);
      } else {
        ungrouped.push(opt);
      }
    });

    if (ungrouped.length > 0) {
      groupedOptions.push({ items: ungrouped });
    }
    groupMap.forEach((items, group) => {
      groupedOptions.push({ group, items });
    });
  } else {
    groupedOptions.push({ items: options });
  }

  const py = size === 'sm' ? 'py-1.5 px-3' : 'py-2.5 px-4';
  const textStyle = size === 'sm' ? 'text-xs' : 'text-xs';

  return (
    <div
      ref={containerRef}
      className={`relative ${fullWidth ? 'w-full' : 'inline-block'} ${className}`}
    >
      <button
        ref={buttonRef}
        type="button"
        disabled={disabled}
        onClick={() => !disabled && setIsOpen(!isOpen)}
        className={`w-full rounded-2xl ${textStyle} font-bold bg-slate-100 dark:bg-slate-800 text-slate-800 dark:text-white border border-slate-300 dark:border-slate-700 shadow-xs flex items-center justify-between hover:bg-slate-200/60 dark:hover:bg-slate-700/60 transition-colors active:scale-[0.99] cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed ${py} ${buttonClassName}`}
      >
        <div className="flex items-center gap-2 min-w-0 flex-1 text-left">
          {SelectedIcon && (
            <SelectedIcon className="w-4 h-4 text-blue-600 dark:text-blue-400 flex-shrink-0" />
          )}
          <span className="truncate">
            {selectedOption ? selectedOption.label : placeholder}
          </span>
        </div>
        <ChevronDown
          className={`w-4 h-4 text-slate-400 transition-transform duration-200 flex-shrink-0 ml-1.5 ${
            isOpen ? 'rotate-180 text-blue-600 dark:text-blue-400' : ''
          }`}
        />
      </button>

      {isOpen &&
        createPortal(
          // Fondo oscuro: tocar fuera de la ventana la cierra
          <div
            className="fixed inset-0 z-[99999] flex items-center justify-center bg-black/50 backdrop-blur-sm p-6 animate-fadeIn"
            onClick={() => setIsOpen(false)}
          >
            {/* Ventana central con la lista de opciones */}
            <div
              className={`w-full max-w-sm max-h-[70vh] flex flex-col bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-3xl shadow-2xl overflow-hidden animate-scaleUp ${dropdownClassName}`}
              onClick={e => e.stopPropagation()}
            >
              {/* Encabezado con título y botón de cerrar */}
              <div className="flex items-center justify-between px-4 py-3 border-b border-slate-100 dark:border-slate-800">
                <span className="text-base font-bold text-slate-800 dark:text-white truncate">{title || 'Selecciona una opción'}</span>
                <button
                  type="button"
                  aria-label="Cerrar"
                  onClick={() => setIsOpen(false)}
                  className="p-1.5 rounded-xl bg-slate-100 dark:bg-slate-800 text-slate-500 hover:text-slate-800 dark:hover:text-white transition-colors"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
              <div ref={listRef} className="p-2 space-y-1 overflow-y-auto overscroll-contain scrollbar-thin">
            {groupedOptions.map((g, gIdx) => (
              <div
                key={gIdx}
                className={
                  gIdx > 0 && g.group
                    ? 'pt-2 mt-1 border-t border-slate-100 dark:border-slate-800/80 space-y-1'
                    : 'space-y-1'
                }
              >
                {g.group && (
                  <div className="px-1.5 pt-1 pb-0.5">
                    <div className="flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-blue-50/90 dark:bg-blue-950/60 border border-blue-200/80 dark:border-blue-800/70 shadow-xs">
                      <span className="w-1.5 h-1.5 rounded-full bg-blue-600 dark:bg-blue-400 flex-shrink-0" />
                      <span className="text-[11px] font-black uppercase tracking-wider text-blue-900 dark:text-blue-200">
                        {g.group}
                      </span>
                    </div>
                  </div>
                )}
                {g.items.map(opt => {
                  const isSelected = String(opt.value) === String(value);
                  const OptIcon = opt.icon;

                  return (
                    <button
                      key={opt.value}
                      type="button"
                      data-selected={isSelected}
                      onClick={() => {
                        onChange(opt.value);
                        setIsOpen(false);
                      }}
                      className={`w-full px-3 py-3 rounded-xl text-sm flex items-center justify-between transition-colors text-left ${
                        isSelected
                          ? 'bg-blue-50 dark:bg-blue-950/50 text-blue-600 dark:text-blue-400 font-bold'
                          : 'text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800/80 font-medium'
                      }`}
                    >
                      <div className="flex items-center gap-2 min-w-0 flex-1">
                        {OptIcon && (
                          <OptIcon className="w-4 h-4 text-blue-600 dark:text-blue-400 flex-shrink-0" />
                        )}
                        <span className="truncate">{opt.label}</span>
                      </div>
                      {isSelected && (
                        <Check className="w-4 h-4 text-blue-600 dark:text-blue-400 flex-shrink-0 ml-2" />
                      )}
                    </button>
                  );
                })}
              </div>
            ))}
              </div>
            </div>
          </div>,
          document.body
        )}
    </div>
  );
};
