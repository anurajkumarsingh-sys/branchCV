import { createContext, useContext, useEffect, useRef, useState } from 'react';
import { flushSync } from 'react-dom';

const THEME_KEY = 'branchcv_theme';
const TRANSITION_MS = 440;
const ThemeContext = createContext(null);

export function ThemeProvider({ children }) {
  const transitionTimerRef = useRef(null);
  const [theme, setTheme] = useState(() => {
    try {
      return localStorage.getItem(THEME_KEY) === 'light' ? 'light' : 'dark';
    } catch {
      return 'dark';
    }
  });

  useEffect(() => {
    const root = document.documentElement;
    if (theme === 'dark') {
      root.classList.add('dark');
    } else {
      root.classList.remove('dark');
    }
    try {
      localStorage.setItem(THEME_KEY, theme);
    } catch {
      return;
    }
  }, [theme]);

  useEffect(() => {
    return () => {
      if (transitionTimerRef.current) clearTimeout(transitionTimerRef.current);
    };
  }, []);

  const applyThemeWithSync = (nextTheme) => {
    const root = document.documentElement;
    const prefersReduced =
      typeof window !== 'undefined' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    if (!prefersReduced && typeof document.startViewTransition === 'function') {
      document.startViewTransition(() => {
        flushSync(() => {
          root.classList.toggle('dark', nextTheme === 'dark');
          setTheme(nextTheme);
        });
      });
      return;
    }

    root.classList.add('theme-transition');
    if (transitionTimerRef.current) clearTimeout(transitionTimerRef.current);
    setTheme(nextTheme);
    transitionTimerRef.current = setTimeout(() => {
      root.classList.remove('theme-transition');
    }, TRANSITION_MS);
  };

  const toggleTheme = () => {
    applyThemeWithSync(theme === 'dark' ? 'light' : 'dark');
  };

  const setThemeSmooth = (nextTheme) => {
    if (nextTheme === theme) return;
    applyThemeWithSync(nextTheme);
  };

  return (
    <ThemeContext.Provider
      value={{ theme, setTheme: setThemeSmooth, toggleTheme, isDark: theme === 'dark' }}
    >
      {children}
    </ThemeContext.Provider>
  );
}

export function useTheme() {
  const ctx = useContext(ThemeContext);
  if (!ctx) throw new Error('useTheme must be used inside ThemeProvider');
  return ctx;
}
