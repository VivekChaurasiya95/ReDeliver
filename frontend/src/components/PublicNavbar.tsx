"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useState } from "react";
import { ArrowRight, Menu, X } from "lucide-react";
import { Brand } from "@/components/Brand";
import { ThemeToggle } from "@/components/theme/ThemeToggle";

const NAV_LINKS = [
  { href: "/", label: "Overview" },
  { href: "/about", label: "About" },
  { href: "/features", label: "Capabilities" },
  { href: "/docs", label: "Documentation" },
];

export function PublicNavbar() {
  const pathname = usePathname();
  const [mobileOpen, setMobileOpen] = useState(false);

  return (
    <>
      <header className="fixed inset-x-0 top-0 z-40 border-b border-line bg-card/95 backdrop-blur-md">
        <div className="mx-auto flex h-[68px] max-w-7xl items-center justify-between gap-4 px-4 sm:px-6">
          <Brand href="/" />
          <nav aria-label="Main navigation" className="hidden items-center gap-7 text-[13px] font-medium md:flex">
            {NAV_LINKS.map((item) => {
              const active = item.href === "/" ? pathname === "/" : pathname.startsWith(item.href);
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  aria-current={active ? "page" : undefined}
                  className={`focus-ring rounded-md transition-colors ${
                    active ? "font-semibold text-ink" : "text-ink-muted hover:text-ink"
                  }`}
                >
                  {item.label}
                </Link>
              );
            })}
          </nav>
          <div className="flex items-center gap-2">
            <ThemeToggle />
            <Link
              href="/login"
              className="focus-ring hidden rounded-lg px-3 py-2 text-[13px] font-semibold text-ink-secondary hover:bg-subtle sm:inline-flex"
            >
              Sign in
            </Link>
            <Link
              href="/ops"
              className="focus-ring inline-flex min-h-10 items-center gap-2 rounded-md bg-accent px-3.5 py-2 text-[13px] font-semibold text-accent-ink hover:bg-accent-hover sm:px-4"
            >
              <span className="hidden sm:inline">Open rescue desk</span>
              <span className="sm:hidden">Rescue desk</span>
              <ArrowRight className="h-4 w-4" />
            </Link>
            <button
              type="button"
              aria-label={mobileOpen ? "Close menu" : "Open menu"}
              onClick={() => setMobileOpen((v) => !v)}
              className="focus-ring inline-flex h-9 w-9 items-center justify-center rounded-lg border border-line bg-subtle text-ink-secondary md:hidden"
            >
              {mobileOpen ? <X className="h-4 w-4" /> : <Menu className="h-4 w-4" />}
            </button>
          </div>
        </div>

        {mobileOpen && (
          <nav
            aria-label="Mobile navigation"
            className="border-t border-line bg-card px-4 py-3 md:hidden"
          >
            <div className="flex flex-col gap-1">
              {NAV_LINKS.map((item) => {
                const active = item.href === "/" ? pathname === "/" : pathname.startsWith(item.href);
                return (
                  <Link
                    key={item.href}
                    href={item.href}
                    onClick={() => setMobileOpen(false)}
                    className={`rounded-lg px-3 py-2 text-sm font-medium ${
                      active ? "bg-accent-soft font-semibold text-accent-strong" : "text-ink-secondary hover:bg-subtle"
                    }`}
                  >
                    {item.label}
                  </Link>
                );
              })}
              <Link
                href="/login"
                onClick={() => setMobileOpen(false)}
                className="rounded-lg px-3 py-2 text-sm font-medium text-ink-secondary hover:bg-subtle"
              >
                Operator sign in
              </Link>
            </div>
          </nav>
        )}
      </header>
      <div className="h-[68px]" aria-hidden="true" />
    </>
  );
}
