"use client";

import { useEffect, useState } from "react";
import { motion } from "framer-motion";
import { Moon, Sun } from "lucide-react";
import { useTheme } from "./ThemeProvider";

export function ThemeToggle({ compact = false }: { compact?: boolean }) {
  const { theme, toggleTheme } = useTheme();
  const [mounted, setMounted] = useState(false);

  useEffect(() => {
    setMounted(true);
  }, []);

  const dark = mounted ? theme === "dark" : true;

  return (
    <button
      type="button"
      onClick={toggleTheme}
      role="switch"
      aria-checked={dark}
      aria-label={`Switch to ${dark ? "light" : "dark"} theme`}
      title={`Switch to ${dark ? "light" : "dark"} theme`}
      className={`relative inline-flex w-[60px] shrink-0 items-center rounded-full border border-[var(--border-subtle)] bg-[var(--surface-subtle)] p-0.5 transition-colors duration-300 hover:border-[var(--border-strong)] cursor-pointer ${
        compact ? "h-8" : "h-9"
      }`}
    >
      <motion.span
        initial={false}
        animate={{ x: dark ? 26 : 0 }}
        transition={{ type: "spring", stiffness: 520, damping: 36 }}
        className={`pointer-events-none absolute left-0.5 top-0.5 rounded-full shadow-xs ring-1 ${
          compact ? "h-[26px] w-[26px]" : "h-[30px] w-[30px]"
        } ${
          dark
            ? "bg-[#27272a] ring-white/15"
            : "bg-[var(--surface-card)] ring-[var(--border-subtle)]"
        }`}
      />

      <span className="relative z-10 flex flex-1 items-center justify-center">
        <Sun
          className={`h-3.5 w-3.5 transition-all duration-300 ${
            !dark ? "scale-110 text-[#ff6a2b]" : "scale-90 text-[var(--text-muted)]"
          }`}
        />
      </span>

      <span className="relative z-10 flex flex-1 items-center justify-center">
        <Moon
          className={`h-3.5 w-3.5 transition-all duration-300 ${
            dark ? "scale-110 text-[#ff6a2b]" : "scale-90 text-[var(--text-muted)]"
          }`}
        />
      </span>
    </button>
  );
}
