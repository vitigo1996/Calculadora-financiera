import { createContext, useContext, useEffect, useRef } from 'react';

/** Paso atrás dentro de una sección (p. ej. de Tarjetas a Presupuesto). */
export interface SubNav {
  back: () => void;   // Acción al volver
}

export const NavContext = createContext<(sub: SubNav | null) => void>(() => {});

/**
 * Registra un paso atrás mientras `active` sea verdadero: la flecha para volver
 * y el botón atrás del teléfono regresan un paso en lugar de cerrar la sección.
 */
export function useSubNav(active: boolean, back: () => void): void {
  const setSubNav = useContext(NavContext);
  const backRef = useRef(back);
  backRef.current = back;
  useEffect(() => {
    if (!active) return;
    setSubNav({ back: () => backRef.current() });
    return () => setSubNav(null);
  }, [active, setSubNav]);
}
