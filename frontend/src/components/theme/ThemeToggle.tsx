"use client";

import { motion } from "framer-motion";
import { Moon, Sun } from "lucide-react";
import { useTheme } from "./ThemeProvider";

export function ThemeToggle({ compact = false }: { compact?: boolean }) {
  const { theme, toggleTheme } = useTheme();
  const dark = theme === "dark";

  return (
    <button
      type="button"
      onClick={toggleTheme}
      role="switch"
      aria-checked={dark}
      aria-label={`Switch to ${dark ? "light" : "dark"} theme`}
      title={`Switch to ${dark ? "light" : "dark"} theme`}
      className={`relative inline-flex items-center rounded-full border border-[var(--border-subtle)] bg-[var(--surface-subtle)] p-0.5 transition-colors duration-300 hover:border-[var(--border-strong)] cursor-pointer ${
        compact ? "h-8" : "h-9"
      }`}
    >
      <span className="relative z-10 flex h-7 w-7 items-center justify-center">
        {!dark && (
          <motion.span
            layoutId="themeActivePill"
            transition={{ type: "spring", stiffness: 500, damping: 34 }}
            className="absolute inset-0 rounded-full bg-[var(--surface-card)] shadow-xs ring-1 ring-[var(--border-subtle)]"
          />
        )}
        <Sun
          className={`relative z-10 h-3.5 w-3.5 transition-transform duration-300 ${
            !dark ? "scale-110 text-[#ff6a2b]" : "scale-90 text-[var(--text-muted)]"
          }`}
        />
      </span>

      <span className="relative z-10 flex h-7 w-7 items-center justify-center">
        {dark && (
          <motion.span
            layoutId="themeActivePill"
            transition={{ type: "spring", stiffness: 500, damping: 34 }}
            className="absolute inset-0 rounded-full bg-[#27272a] shadow-xs ring-1 ring-white/15"
          />
        )}
        <Moon
          className={`relative z-10 h-3.5 w-3.5 transition-transform duration-300 ${
            dark ? "scale-110 text-[#ff6a2b]" : "scale-90 text-[var(--text-muted)]"
          }`}
        />
      </span>
    </button>
  );
}
