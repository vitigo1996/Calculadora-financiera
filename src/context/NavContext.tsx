import { createContext, useContext, useEffect, useRef } from 'react';

/** Paso atrás dentro de una sección (p. ej. de Tarjetas a Presupuesto). */
export interface SubNav {
  label: string;      // Texto del botón para volver
  back: () => void;   // Acción al volver
}

export const NavContext = createContext<(sub: SubNav | null) => void>(() => {});

/**
 * Registra un paso atrás mientras `active` sea verdadero: el botón de arriba
 * y el botón atrás del teléfono vuelven a `label` en lugar de ir al inicio.
 */
export function useSubNav(active: boolean, label: string, back: () => void): void {
  const setSubNav = useContext(NavContext);
  const backRef = useRef(back);
  backRef.current = back;
  useEffect(() => {
    if (!active) return;
    setSubNav({ label, back: () => backRef.current() });
    return () => setSubNav(null);
  }, [active, label, setSubNav]);
}
