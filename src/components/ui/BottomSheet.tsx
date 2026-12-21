// =============================================================
// Ventana que sube desde abajo hasta donde llega su contenido
// (como máximo, casi toda la pantalla).
// Arriba muestra el título de la sección. Se cierra tocando el
// fondo o deslizándola hacia abajo desde la barra superior, o
// desde el contenido cuando está arriba del todo.
// =============================================================
import React, { useEffect, useRef, useState } from 'react';
import { ChevronLeft } from 'lucide-react';
import { ModalPortal } from './ModalPortal';
import { EncabezadoContext } from './Encabezado';

interface BottomSheetProps {
  isOpen: boolean;                       // false: se anima hacia abajo y luego avisa con onExited
  onClose: () => void;                   // Pide cerrar (fondo o deslizar)
  onExited: () => void;                  // Ya terminó de bajar
  onBack?: () => void;                   // Si existe, muestra la flecha para volver un paso
  children: React.ReactNode;
}

const DURACION = 280; // ms de la animación de subir y bajar
const CIERRE = 110;   // px que hay que deslizar para cerrar

export const BottomSheet: React.FC<BottomSheetProps> = ({ isOpen, onClose, onExited, onBack, children }) => {
  const panelRef = useRef<HTMLDivElement>(null);
  const scrollRef = useRef<HTMLDivElement>(null);
  const [shown, setShown] = useState(false); // Posición arriba (abierta) para la transición
  const [lugar, setLugar] = useState<HTMLDivElement | null>(null); // Donde va el título de la sección

  // Subir al abrir y bajar al cerrar
  useEffect(() => {
    if (isOpen) {
      const id = requestAnimationFrame(() => setShown(true));
      return () => cancelAnimationFrame(id);
    }
    setShown(false);
    const t = setTimeout(onExited, DURACION);
    return () => clearTimeout(t);
  }, [isOpen]); // eslint-disable-line react-hooks/exhaustive-deps

  // Deslizar hacia abajo para cerrar
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;
  useEffect(() => {
    const panel = panelRef.current;
    if (!panel) return;
    let startY = 0, startX = 0, dy = 0;
    let estado: 'nada' | 'posible' | 'arrastre' = 'nada';
    let t0 = 0;

    const onStart = (e: TouchEvent) => {
      const target = e.target as HTMLElement;
      const enBarra = !!target.closest('[data-sheet-handle]');
      const arriba = (scrollRef.current?.scrollTop || 0) <= 0;
      if (!enBarra && !arriba) { estado = 'nada'; return; }
      startY = e.touches[0].clientY;
      startX = e.touches[0].clientX;
      dy = 0; t0 = Date.now();
      estado = 'posible';
    };
    const onMove = (e: TouchEvent) => {
      if (estado === 'nada') return;
      const y = e.touches[0].clientY - startY;
      const x = e.touches[0].clientX - startX;
      if (estado === 'posible') {
        // Solo cuenta un gesto claramente vertical hacia abajo
        if (Math.abs(x) > Math.abs(y) || y < 0) { if (Math.abs(x) > 8 || y < -8) estado = 'nada'; return; }
        if (y < 8) return;
        estado = 'arrastre';
        panel.style.transition = 'none';
      }
      e.preventDefault();
      dy = Math.max(0, y);
      panel.style.transform = `translateY(${dy}px)`;
    };
    const onEnd = () => {
      if (estado !== 'arrastre') { estado = 'nada'; return; }
      estado = 'nada';
      panel.style.transition = '';
      panel.style.transform = '';
      const rapido = dy > 40 && dy / Math.max(1, Date.now() - t0) > 0.6;
      if (dy > CIERRE || rapido) onCloseRef.current();
    };

    panel.addEventListener('touchstart', onStart, { passive: true });
    panel.addEventListener('touchmove', onMove, { passive: false });
    panel.addEventListener('touchend', onEnd);
    panel.addEventListener('touchcancel', onEnd);
    return () => {
      panel.removeEventListener('touchstart', onStart);
      panel.removeEventListener('touchmove', onMove);
      panel.removeEventListener('touchend', onEnd);
      panel.removeEventListener('touchcancel', onEnd);
    };
  }, []);

  return (
    <ModalPortal>
      <div className="bottom-sheet fixed inset-0 z-40">
        {/* Fondo: al tocarlo se cierra */}
        <div
          onClick={onClose}
          className={`absolute inset-0 bg-black/50 transition-opacity ${shown ? 'opacity-100' : 'opacity-0'}`}
          style={{ transitionDuration: `${DURACION}ms` }}
        />
        <div
          ref={panelRef}
          role="dialog"
          aria-modal="true"
          className={`absolute inset-x-0 bottom-0 max-w-md mx-auto flex flex-col bg-slate-50 dark:bg-slate-900 rounded-t-3xl shadow-2xl ventana-hoja transition-transform ease-out ${shown ? 'translate-y-0' : 'translate-y-full'}`}
          style={{ maxHeight: 'calc(100dvh - env(safe-area-inset-top, 0px) - 2.5rem)', transitionDuration: `${DURACION}ms` }}
        >
          {/* Barra para deslizar y, debajo, el título de la sección (con la flecha para volver un paso) */}
          <div data-sheet-handle className="flex-shrink-0 cursor-grab">
            <div className="h-6 flex items-end justify-center">
              <span className="w-10 h-1.5 rounded-full bg-slate-300 dark:bg-slate-600" />
            </div>
            <div className={`min-h-[60px] pt-3 pb-3 pr-4 flex items-center gap-1 ${onBack ? 'pl-2' : 'pl-5'}`}>
              {onBack && (
                <button
                  type="button"
                  onClick={onBack}
                  aria-label="Volver"
                  className="p-1 rounded-xl text-blue-600 dark:text-blue-400 hover:bg-slate-200/60 dark:hover:bg-slate-800 flex-shrink-0"
                >
                  <ChevronLeft className="w-7 h-7" />
                </button>
              )}
              <div ref={setLugar} className="flex-1 min-w-0 flex" />
            </div>
          </div>
          <div ref={scrollRef} className="min-h-0 overflow-y-auto overscroll-contain px-1" style={{ paddingBottom: 'calc(env(safe-area-inset-bottom, 0px) + 1.25rem)' }}>
            <EncabezadoContext.Provider value={lugar}>
              {children}
            </EncabezadoContext.Provider>
          </div>
        </div>
      </div>
    </ModalPortal>
  );
};
