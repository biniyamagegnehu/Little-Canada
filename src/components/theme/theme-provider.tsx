"use client";

import {
  createContext,
  useContext,
  useEffect,
  type ReactNode,
} from "react";
import {
  THEME_STORAGE_KEY,
  type ResolvedTheme,
  type ThemePreference,
} from "@/lib/theme/theme";

interface ThemeContextValue {
  preference: ThemePreference;
  resolvedTheme: ResolvedTheme;
}

const LIGHT_THEME_CONTEXT: ThemeContextValue = {
  preference: "light",
  resolvedTheme: "light",
};

const ThemeContext = createContext<ThemeContextValue>(LIGHT_THEME_CONTEXT);

export function ThemeProvider({ children }: { children: ReactNode }) {
  useEffect(() => {
    const root = document.documentElement;
    root.classList.remove("dark");
    root.style.colorScheme = "light";
    try {
      window.localStorage.removeItem(THEME_STORAGE_KEY);
    } catch {
      // Ignore storage failures in restricted browser modes
    }
  }, []);

  return (
    <ThemeContext.Provider value={LIGHT_THEME_CONTEXT}>
      {children}
    </ThemeContext.Provider>
  );
}

export function useTheme(): ThemeContextValue {
  return useContext(ThemeContext);
}
