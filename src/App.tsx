import React, { useState } from 'react';
import { FinanceProvider, useFinance } from './context/FinanceContext';
import { ThemeProvider } from './context/ThemeContext';
import { ChevronLeft } from 'lucide-react';
import { App as CapApp } from '@capacitor/app';
import { NavContext, SubNav } from './context/NavContext';
import { BottomSheet } from './components/ui/BottomSheet';
import { EncabezadoContext } from './components/ui/Encabezado';
import { SideMenu, MenuItem } from './components/ui/SideMenu';
import { InicioView, Seccion } from './features/inicio/InicioView';
import { BilleteraView } from './features/billetera/BilleteraView';
import { RegistroView } from './features/billetera/RegistroView';
import { DeudasSection } from './features/deudas/DeudasView';
import { PresupuestoView } from './features/presupuesto/PresupuestoView';
import { PortafolioView } from './features/portafolio/PortafolioView';
import { AnalisisView } from './features/analisis/AnalisisView';
import { AjustesView } from './features/ajustes/AjustesView';
import { initReminder } from './services/reminderService';

const AppContent: React.FC = () => {
  // Pantalla aparte abierta desde el menú; null es el inicio
  const [screen, setScreen] = useState<MenuItem | null>(null);
  // Lugar de la barra de arriba donde cada pantalla pone su título
  const [lugarTitulo, setLugarTitulo] = useState<HTMLDivElement | null>(null);
  // Menú principal (panel lateral)
  const [menuMounted, setMenuMounted] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  // Ventana desde abajo (Movimientos, Cuentas, Deudas, Presupuesto o Portafolio)
  const [sheet, setSheet] = useState<Seccion | null>(null);
  const [sheetOpen, setSheetOpen] = useState(false);
  const { storageError } = useFinance();

  // Recordatorio diario: permiso y programación al abrir la app
  React.useEffect(() => {
    void initReminder();
  }, []);

  // Detección reactiva de teclado y campos de texto para permitir desplazamiento cómodo
  React.useEffect(() => {
    const handleViewportChange = () => {
      const vh = window.innerHeight;
      const currentH = window.visualViewport ? window.visualViewport.height : vh;
      const diff = vh - currentH;
      const isKeyboardOpen = diff > 130;

      document.documentElement.classList.toggle('keyboard-active', isKeyboardOpen);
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
      const hasModal = document.querySelector('.modal-backdrop-scroll, .bottom-sheet, .side-menu') !== null;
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

  // Dirección de la última transición (para la animación de entrada)
  const [swipeDir, setSwipeDir] = useState<'left' | 'right' | null>(null);
  const openScreen = (next: MenuItem | null) => {
    setSwipeDir(next ? 'left' : 'right');
    setScreen(next);
    window.scrollTo(0, 0);
  };
  // Botones del inicio: la sección se abre en la ventana desde abajo
  const openSection = (s: Seccion) => { setSheet(s); setSheetOpen(true); };
  // Menú principal: sus opciones se abren en pantalla aparte
  const openMenu = () => { setMenuMounted(true); setMenuOpen(true); };
  const selectMenu = (item: MenuItem) => { setMenuOpen(false); openScreen(item); };

  // Paso atrás dentro de la sección abierta (p. ej. de Tarjetas a Presupuesto)
  const [subNav, setSubNav] = useState<SubNav | null>(null);
  const goBack = () => {
    if (subNav) subNav.back();
    else openScreen(null);
  };

  // Botón atrás del teléfono: vuelve un paso o cierra la ventana desde abajo; en el inicio cierra la app.
  // Con una ventana emergente abierta no hace nada (se cierra con sus botones).
  const backRef = React.useRef<() => void>(() => {});
  backRef.current = () => {
    if (document.querySelector('.modal-backdrop-scroll')) return;
    if (menuMounted && menuOpen) setMenuOpen(false);
    else if (sheet && sheetOpen) { if (subNav) subNav.back(); else setSheetOpen(false); }
    else if (screen) goBack();
    else void CapApp.exitApp();
  };
  React.useEffect(() => {
    const listener = CapApp.addListener('backButton', () => backRef.current());
    return () => { void listener.then(l => l.remove()); };
  }, []);

  const renderScreen = () => {
    if (screen === 'analisis') return <AnalisisView />;
    if (screen) return <AjustesView seccion={screen} />;
    return <InicioView onOpen={openSection} onMenu={openMenu} />;
  };

  const renderSheet = () => {
    switch (sheet) {
      case 'movimientos':
        return <RegistroView />;
      case 'billetera':
        return <BilleteraView />;
      case 'deudas':
        return <DeudasSection />;
      case 'presupuesto':
        return <PresupuestoView />;
      case 'portafolio':
        return <PortafolioView />;
      default:
        return null;
    }
  };

  return (
    <div className="min-h-screen bg-slate-200/80 dark:bg-slate-950 flex justify-center selection:bg-blue-600 selection:text-white transition-colors duration-200">
      <div className="w-full max-w-md min-h-screen bg-slate-50 dark:bg-slate-900 text-slate-800 dark:text-slate-100 flex flex-col shadow-2xl relative md:border-x md:border-slate-300/80 md:dark:border-slate-800">
        {/* Aviso persistente si los cambios no se pudieron guardar en el dispositivo */}
        {storageError && (
          <div role="alert" className="sticky top-0 z-40 bg-rose-600 text-white text-xs font-semibold px-4 py-2 text-center">
            No se pudieron guardar los cambios en el dispositivo (almacenamiento lleno o bloqueado).
            Exporta un respaldo desde Respaldo de datos en el menú para no perder información.
          </div>
        )}
        <main
          className={`flex-1 w-full px-1 pt-3 overflow-x-clip ${screen ? 'pb-6' : 'pb-24'}`}
        >
          {/* Volver un paso (a Perfil o al inicio) y, al lado, el título de la pantalla */}
          {screen && (
            <div className="sticky top-0 z-30 -mx-1 pl-1 pr-4 -mt-3 pt-2 pb-1.5 mb-1 flex items-center gap-1 bg-slate-50 dark:bg-slate-900">
              <button
                type="button"
                onClick={goBack}
                aria-label="Volver"
                className="p-1 rounded-xl text-blue-600 dark:text-blue-400 hover:bg-slate-200/60 dark:hover:bg-slate-800 flex-shrink-0"
              >
                <ChevronLeft className="w-7 h-7" />
              </button>
              <div ref={setLugarTitulo} className="flex-1 min-w-0 flex" />
            </div>
          )}
          {/* La clave fuerza la animación al cambiar de pantalla */}
          <div key={screen || 'inicio'} className={swipeDir === 'left' ? 'animate-slideFromRight' : swipeDir === 'right' ? 'animate-slideFromLeft' : ''}>
            <NavContext.Provider value={setSubNav}>
              <EncabezadoContext.Provider value={screen ? lugarTitulo : null}>
                {renderScreen()}
              </EncabezadoContext.Provider>
            </NavContext.Provider>
          </div>
        </main>

        {/* Menú principal */}
        {menuMounted && (
          <SideMenu
            isOpen={menuOpen}
            onClose={() => setMenuOpen(false)}
            onExited={() => setMenuMounted(false)}
            onSelect={selectMenu}
          />
        )}

        {/* Ventana desde abajo con la sección elegida */}
        {sheet && (
          <BottomSheet
            isOpen={sheetOpen}
            onClose={() => setSheetOpen(false)}
            onExited={() => setSheet(null)}
            onBack={subNav ? subNav.back : undefined}
          >
            <NavContext.Provider value={setSubNav}>
              {renderSheet()}
            </NavContext.Provider>
          </BottomSheet>
        )}
      </div>
    </div>
  );
};

const App: React.FC = () => {
  return (
    <ThemeProvider>
      <FinanceProvider>
        <AppContent />
      </FinanceProvider>
    </ThemeProvider>
  );
};

export default App;
