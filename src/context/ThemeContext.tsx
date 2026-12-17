import React, { createContext, useContext, useState, useEffect, useRef } from 'react';
import { markActivity } from '../services/reminderService';

type Theme = 'dark' | 'light';

/** Tema de colores: cambia el color principal de la app (claro y oscuro) */
type Accent = 'azul' | 'verde' | 'amarillo' | 'rosado';
export const ACCENTS: { value: Accent; label: string; color: string }[] = [
  { value: 'azul', label: 'Azul', color: '#2563eb' },
  { value: 'verde', label: 'Verde', color: '#16a34a' },
  { value: 'amarillo', label: 'Amarillo', color: '#eab308' },
  { value: 'rosado', label: 'Rosado', color: '#ec4899' },
];

interface ThemeContextType {
  theme: Theme;
  toggleTheme: () => void;
  setTheme: (t: Theme) => void;
  accent: Accent;
  setAccent: (a: Accent) => void;
}

const ThemeContext = createContext<ThemeContextType | undefined>(undefined);

export const ThemeProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [theme, setThemeState] = useState<Theme>(() => {
    try {
      const saved = localStorage.getItem('app_theme');
      if (saved === 'light' || saved === 'dark') return saved;
    } catch {
      // Almacenamiento no disponible (modo privado o bloqueado): se ignora sin afectar la app
    }
    return 'dark'; // default to elegant dark
  });

  const [accent, setAccent] = useState<Accent>(() => {
    try {
      const saved = localStorage.getItem('app_accent');
      if (ACCENTS.some(a => a.value === saved)) return saved as Accent;
    } catch {
      // Almacenamiento no disponible: se usa el azul
    }
    return 'azul';
  });

  // Los colores de cada tema están en index.css (variables por data-accent)
  useEffect(() => {
    document.documentElement.dataset.accent = accent;
    try {
      localStorage.setItem('app_accent', accent);
    } catch {
      // Almacenamiento no disponible (modo privado o bloqueado): se ignora sin afectar la app
    }
  }, [accent]);

  // Cambiar el tema cuenta como actividad del día para el recordatorio
  const primerTema = useRef(true);
  useEffect(() => {
    if (primerTema.current) primerTema.current = false;
    else markActivity();
  }, [theme]);

  useEffect(() => {
    const root = document.documentElement;
    if (theme === 'dark') {
      root.classList.add('dark');
      root.classList.remove('light');
    } else {
      root.classList.remove('dark');
      root.classList.add('light');
    }
    try {
      localStorage.setItem('app_theme', theme);
    } catch {
      // Almacenamiento no disponible (modo privado o bloqueado): se ignora sin afectar la app
    }
  }, [theme]);

  const toggleTheme = () => {
    setThemeState(prev => (prev === 'dark' ? 'light' : 'dark'));
  };

  const setTheme = (t: Theme) => {
    setThemeState(t);
  };

  return (
    <ThemeContext.Provider value={{ theme, toggleTheme, setTheme, accent, setAccent }}>
      {children}
    </ThemeContext.Provider>
  );
};

export const useTheme = () => {
  const context = useContext(ThemeContext);
  if (!context) {
    throw new Error('useTheme must be used within a ThemeProvider');
  }
  return context;
};
