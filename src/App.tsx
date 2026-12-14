import React, { useState } from 'react';
import { FinanceProvider, useFinance } from './context/FinanceContext';
import { ThemeProvider } from './context/ThemeContext';
import { BottomNav, TabType } from './components/ui/BottomNav';
import { BilleteraView } from './features/billetera/BilleteraView';
import { PresupuestoView } from './features/presupuesto/PresupuestoView';
import { AnalisisView } from './features/analisis/AnalisisView';
import { AjustesView } from './features/ajustes/AjustesView';

export const AppContent: React.FC = () => {
  const [activeTab, setActiveTab] = useState<TabType>('billetera');
  const { storageError } = useFinance();

  // Detección reactiva de teclado y campos de texto para permitir desplazamiento cómodo
  React.useEffect(() => {
    const handleViewportChange = () => {
      const vh = window.innerHeight;
      const currentH = window.visualViewport ? window.visualViewport.height : vh;
      const diff = vh - currentH;
      const isKeyboardOpen = diff > 130;

      document.documentElement.classList.toggle('keyboard-active', isKeyboardOpen);
      if (isKeyboardOpen) {
        document.documentElement.style.setProperty('--keyboard-inset', `${diff}px`);
      } else {
        document.documentElement.style.removeProperty('--keyboard-inset');
      }
    };

    if (window.visualViewport) {
      window.visualViewport.addEventListener('resize', handleViewportChange);
      window.visualViewport.addEventListener('scroll', handleViewportChange);
    }

    const onFocusIn = (e: FocusEvent) => {
      const target = e.target as HTMLElement;
      if (target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.isContentEditable)) {
        document.documentElement.classList.add('input-focused');
        setTimeout(() => {
          target.scrollIntoView({ behavior: 'smooth', block: 'center' });
        }, 220);
      }
    };

    const onFocusOut = () => {
      setTimeout(() => {
        const active = document.activeElement as HTMLElement;
        if (!active || (active.tagName !== 'INPUT' && active.tagName !== 'TEXTAREA' && !active.isContentEditable)) {
          document.documentElement.classList.remove('input-focused');
        }
      }, 150);
    };

    window.addEventListener('focusin', onFocusIn);
    window.addEventListener('focusout', onFocusOut);

    return () => {
      if (window.visualViewport) {
        window.visualViewport.removeEventListener('resize', handleViewportChange);
        window.visualViewport.removeEventListener('scroll', handleViewportChange);
      }
      window.removeEventListener('focusin', onFocusIn);
      window.removeEventListener('focusout', onFocusOut);
    };
  }, []);

  // Evitar desplazamiento de la pantalla de fondo al abrir ventanas emergentes (modales)
  React.useEffect(() => {
    const updateModalScrollLock = () => {
      const hasModal = document.querySelector('.modal-backdrop-scroll') !== null;
      document.body.classList.toggle('modal-open', hasModal);
      document.documentElement.classList.toggle('modal-open', hasModal);
    };

    updateModalScrollLock();

    const observer = new MutationObserver(() => {
      updateModalScrollLock();
    });

    observer.observe(document.body, { childList: true, subtree: true });

    return () => {
      observer.disconnect();
      document.body.classList.remove('modal-open');
      document.documentElement.classList.remove('modal-open');
    };
  }, []);

  // ----- Deslizar a los lados para cambiar de pestaña -----
  const TAB_ORDER: TabType[] = ['billetera', 'presupuesto', 'portafolio', 'ajustes'];
  const touchStart = React.useRef<{ x: number; y: number; blocked: boolean } | null>(null);

  // No cambia de pestaña si el gesto empieza en algo que ya se desliza horizontalmente
  // (carrusel de Análisis, listas horizontales), en un campo de texto o con un modal abierto.
  const isSwipeBlocked = (target: EventTarget | null): boolean => {
    if (document.querySelector('.modal-backdrop-scroll, .fixed.inset-0')) return true;
    let el = target as HTMLElement | null;
    while (el && el !== document.body) {
      if (el.dataset?.noSwipe !== undefined) return true;
      if (el.tagName === 'INPUT' || el.tagName === 'TEXTAREA' || el.tagName === 'SELECT') return true;
      const ox = getComputedStyle(el).overflowX;
      if ((ox === 'auto' || ox === 'scroll') && el.scrollWidth > el.clientWidth + 1) return true;
      el = el.parentElement;
    }
    return false;
  };

  const onTouchStart = (e: React.TouchEvent) => {
    const t = e.touches[0];
    touchStart.current = { x: t.clientX, y: t.clientY, blocked: isSwipeBlocked(e.target) };
  };

  const onTouchEnd = (e: React.TouchEvent) => {
    const start = touchStart.current;
    touchStart.current = null;
    if (!start || start.blocked) return;
    const t = e.changedTouches[0];
    const dx = t.clientX - start.x;
    const dy = t.clientY - start.y;
    // Gesto claramente horizontal y largo
    if (Math.abs(dx) < 70 || Math.abs(dx) < Math.abs(dy) * 2) return;
    const idx = TAB_ORDER.indexOf(activeTab);
    const next = dx < 0 ? idx + 1 : idx - 1;
    if (next < 0 || next >= TAB_ORDER.length) return;
    setSwipeDir(dx < 0 ? 'left' : 'right');
    setActiveTab(TAB_ORDER[next]);
    window.scrollTo({ top: 0 });
  };

  // Dirección de la última transición (para la animación de entrada)
  const [swipeDir, setSwipeDir] = useState<'left' | 'right' | null>(null);
  const changeTab = (tab: TabType) => {
    const from = TAB_ORDER.indexOf(activeTab);
    const to = TAB_ORDER.indexOf(tab);
    setSwipeDir(to > from ? 'left' : to < from ? 'right' : null);
    setActiveTab(tab);
  };

  const renderActiveView = () => {
    switch (activeTab) {
      case 'billetera':
        return <BilleteraView />;
      case 'presupuesto':
        return <PresupuestoView />;
      case 'portafolio':
        return <AnalisisView />;
      case 'ajustes':
        return <AjustesView />;
      default:
        return <BilleteraView />;
    }
  };

  return (
    <div className="min-h-screen bg-slate-200/80 dark:bg-slate-950 flex justify-center selection:bg-blue-600 selection:text-white transition-colors duration-200">
      <div className="w-full max-w-md min-h-screen bg-slate-50 dark:bg-slate-900 text-slate-800 dark:text-slate-100 flex flex-col shadow-2xl relative md:border-x md:border-slate-300/80 md:dark:border-slate-800">
        {/* Aviso persistente si los cambios no se pudieron guardar en el dispositivo */}
        {storageError && (
          <div role="alert" className="sticky top-0 z-40 bg-rose-600 text-white text-xs font-semibold px-4 py-2 text-center">
            No se pudieron guardar los cambios en el dispositivo (almacenamiento lleno o bloqueado).
            Exporta un respaldo desde Ajustes para no perder información.
          </div>
        )}
        <main
          className="flex-1 w-full px-3.5 pt-3 pb-24 overflow-x-clip"
          onTouchStart={onTouchStart}
          onTouchEnd={onTouchEnd}
        >
          {/* La clave fuerza la animación al cambiar de pestaña */}
          <div key={activeTab} className={swipeDir === 'left' ? 'animate-slideFromRight' : swipeDir === 'right' ? 'animate-slideFromLeft' : ''}>
            {renderActiveView()}
          </div>
        </main>

        <BottomNav activeTab={activeTab} setActiveTab={changeTab} />
      </div>
    </div>
  );
};

export const App: React.FC = () => {
  return (
    <ThemeProvider>
      <FinanceProvider>
        <AppContent />
      </FinanceProvider>
    </ThemeProvider>
  );
};

export default App;
