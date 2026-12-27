"use client";
import { createContext, useContext, useEffect, useMemo, useState, type ReactNode } from "react";
export type Theme = "light" | "dark";
const ThemeContext = createContext<{theme: Theme; toggleTheme: () => void} | null>(null);
function applyTheme(theme: Theme) { document.documentElement.dataset.theme = theme; document.documentElement.style.colorScheme = theme; }
export function ThemeProvider({ children }: { children: ReactNode }) {
  const [theme, setTheme] = useState<Theme>("light");
  const [ready, setReady] = useState(false);
  useEffect(() => {
    const stored = window.localStorage.getItem("redeliver-theme");
    const initial: Theme = stored === "light" || stored === "dark" ? stored : "light";
    setTheme(initial); applyTheme(initial); setReady(true);
  }, []);
  useEffect(() => {
    if (!ready) return;
    applyTheme(theme);
    window.localStorage.setItem("redeliver-theme", theme);
  }, [theme, ready]);
  const value = useMemo(() => ({ theme, toggleTheme: () => setTheme((current) => current === "dark" ? "light" : "dark") }), [theme]);
  return <ThemeContext.Provider value={value}>{children}</ThemeContext.Provider>;
}
export function useTheme() { const context = useContext(ThemeContext); if (!context) throw new Error("useTheme must be used within ThemeProvider"); return context; }
