"use client";

import React, { createContext, useCallback, useContext, useMemo, useSyncExternalStore } from "react";

export type ThemeMode = "light" | "dark";

interface ThemeContextType {
  theme: ThemeMode;
  isDark: boolean;
  setTheme: (theme: ThemeMode) => void;
  toggleTheme: () => void;
}

const ThemeContext = createContext<ThemeContextType>({
  theme: "light",
  isDark: false,
  setTheme: () => {},
  toggleTheme: () => {},
});

/** Keep in sync with the pre-paint script in src/app/layout.tsx. */
export const THEME_STORAGE_KEY = "bf_theme";
const CHANGE_EVENT = "bf-theme-change";

function read(): ThemeMode {
  try {
    const saved = localStorage.getItem(THEME_STORAGE_KEY);
    if (saved === "dark" || saved === "light") return saved;
  } catch {
    // storage blocked: default to light
  }
  return "light";
}

function applyAttribute() {
  const t = read();
  document.documentElement.dataset.theme = t;
  document.documentElement.style.colorScheme = t;
}

function subscribe(onChange: () => void) {
  const handler = () => {
    applyAttribute();
    onChange();
  };
  window.addEventListener("storage", handler);
  window.addEventListener(CHANGE_EVENT, handler);
  applyAttribute();
  return () => {
    window.removeEventListener("storage", handler);
    window.removeEventListener(CHANGE_EVENT, handler);
  };
}

function write(value: ThemeMode) {
  try {
    localStorage.setItem(THEME_STORAGE_KEY, value);
  } catch {
    // storage blocked: still apply for current view
  }
  applyAttribute();
  window.dispatchEvent(new Event(CHANGE_EVENT));
}

export function ThemeProvider({ children }: { children: React.ReactNode }) {
  const theme = useSyncExternalStore(subscribe, read, () => "light" as ThemeMode);

  const setTheme = useCallback((val: ThemeMode) => write(val), []);
  const toggleTheme = useCallback(() => write(read() === "dark" ? "light" : "dark"), []);

  const value = useMemo(
    () => ({
      theme,
      isDark: theme === "dark",
      setTheme,
      toggleTheme,
    }),
    [theme, setTheme, toggleTheme]
  );

  return <ThemeContext.Provider value={value}>{children}</ThemeContext.Provider>;
}

export function useTheme() {
  return useContext(ThemeContext);
}
