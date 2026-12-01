"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { NavIcon, type NavIconName } from "@/src/components/nav-icon";

export type AppNavKey = "home" | "tasks" | "focus" | "ai" | "analytics" | "profile";
type AccentColor = "blue" | "violet" | "teal";

const navigation: Array<{ key: AppNavKey; label: string; href: string; icon: NavIconName }> = [
  { key: "home", label: "Overview", href: "/home-dashboard", icon: "home" },
  { key: "tasks", label: "Tasks", href: "/tasks", icon: "tasks" },
  { key: "focus", label: "Focus", href: "/focus-home", icon: "focus" },
  { key: "ai", label: "AI workspace", href: "/ai-chat", icon: "ai" },
  { key: "analytics", label: "Analytics", href: "/analytics", icon: "analytics" },
  { key: "profile", label: "Profile", href: "/profile", icon: "profile" },
];

export function AppShell({ active, children }: { active: AppNavKey; children: React.ReactNode }) {
  const [collapsed, setCollapsed] = useState(false);
  const [theme, setTheme] = useState<"light" | "dark">("light");
  const [accent, setAccent] = useState<AccentColor>("blue");

  useEffect(() => {
    const frame = window.requestAnimationFrame(() => {
      setCollapsed(window.localStorage.getItem("zenvyx-sidebar-collapsed") === "true");
      const savedTheme = window.localStorage.getItem("zenvyx-theme");
      if (savedTheme === "dark") setTheme("dark");
      const savedAccent = window.localStorage.getItem("zenvyx-accent");
      if (savedAccent === "violet" || savedAccent === "teal") setAccent(savedAccent);
    });
    return () => window.cancelAnimationFrame(frame);
  }, []);

  function toggleCollapsed() {
    setCollapsed((current) => {
      const next = !current;
      window.localStorage.setItem("zenvyx-sidebar-collapsed", String(next));
      return next;
    });
  }

  function toggleTheme() {
    setTheme((current) => {
      const next = current === "light" ? "dark" : "light";
      window.localStorage.setItem("zenvyx-theme", next);
      return next;
    });
  }

  function cycleAccent() {
    setAccent((current) => {
      const next: AccentColor = current === "blue" ? "violet" : current === "violet" ? "teal" : "blue";
      window.localStorage.setItem("zenvyx-accent", next);
      return next;
    });
  }

  const accentLabel = accent === "blue" ? "Blue" : accent === "violet" ? "Violet" : "Teal";
  const sidebarWidth = collapsed ? "lg:pl-[88px]" : "lg:pl-64";
  const sidebarSize = collapsed ? "lg:w-[88px]" : "lg:w-64";

  return (
    <div data-zenvyx-theme={theme} data-zenvyx-accent={accent} className="app-shell min-h-screen bg-[#f5f8fc] text-[#10233f]">
      <aside className={`fixed inset-y-0 left-0 z-30 hidden border-r border-[#dbe4ef] bg-white transition-[width] duration-300 lg:flex lg:flex-col ${sidebarSize}`}>
        <div className={`flex h-[76px] shrink-0 items-center border-b border-[#edf1f6] ${collapsed ? "justify-center px-3" : "gap-3 px-6"}`}>
          <Link href="/home-dashboard" aria-label="Zenvyx overview" className="flex items-center gap-3">
            <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-[#286be0] to-[#7558e8] text-lg font-bold text-white shadow-[0_8px_20px_rgba(54,96,206,0.22)]">Z</span>
            {!collapsed && <span className="text-lg font-semibold tracking-tight">Zenvyx</span>}
          </Link>
        </div>
        <nav className="flex-1 space-y-1 px-3 py-6" aria-label="Primary navigation">
          {navigation.map((item) => {
            const selected = active === item.key;
            return (
              <Link
                key={item.key}
                href={item.href}
                aria-current={selected ? "page" : undefined}
                title={collapsed ? item.label : undefined}
                className={`group flex items-center rounded-xl py-3 text-sm font-medium transition-all duration-200 ${collapsed ? "justify-center px-2" : "gap-3 px-3"} ${selected ? "accent-tint accent-text shadow-sm" : "text-[#60738c] hover:bg-[#f5f8fc] hover:text-[#243b5a]"}`}
              >
                <span className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-lg transition ${selected ? "bg-white accent-text" : "bg-[#f1f5fa] text-[#60738c] group-hover:bg-white"}`}>
                  <NavIcon name={item.icon} />
                </span>
                {!collapsed && <span>{item.label}</span>}
              </Link>
            );
          })}
        </nav>
        <div className={`border-t border-[#edf1f6] py-4 ${collapsed ? "px-3 text-center" : "px-5"}`}>
          {collapsed ? <span className="text-[10px] font-semibold text-[#7b8da5]" title="Personal workspace">P</span> : <><p className="text-xs font-medium text-[#7b8da5]">Your workspace</p><p className="mt-1 text-sm font-semibold">Personal space</p></>}
        </div>
      </aside>
      <div className={`min-h-screen transition-[padding] duration-300 ${sidebarWidth}`}>
        <header className="sticky top-0 z-20 flex h-16 items-center justify-between border-b border-[#dbe4ef] bg-white/90 px-4 backdrop-blur-xl sm:px-7">
          <div className="flex items-center gap-3">
            <Link href="/home-dashboard" aria-label="Zenvyx overview" className="flex items-center gap-2 font-semibold lg:hidden">
              <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-gradient-to-br from-[#286be0] to-[#7558e8] text-sm text-white">Z</span>Zenvyx
            </Link>
            <button type="button" onClick={toggleCollapsed} className="hidden h-9 w-9 items-center justify-center rounded-lg text-[#60738c] transition hover:bg-[#f1f5fa] hover:text-[#155fcf] lg:flex" aria-label={collapsed ? "Expand sidebar" : "Collapse sidebar"} aria-expanded={!collapsed}>
              <span aria-hidden="true">{collapsed ? "›" : "‹"}</span>
            </button>
            <span className="hidden text-sm text-[#7b8da5] lg:inline">Personal workspace</span>
          </div>
          <div className="flex items-center gap-2">
            <button type="button" onClick={cycleAccent} className="flex h-9 items-center gap-2 rounded-lg border border-[#dbe4ef] px-3 text-xs font-medium text-[#60738c] transition hover:border-[#b8ccea] hover:text-[#155fcf]" aria-label={`Change accent color. Current color: ${accentLabel}`} title={`Accent: ${accentLabel}`}>
              <span className="accent-fill h-2.5 w-2.5 rounded-full" aria-hidden="true" />
              <span className="hidden sm:inline">Accent</span>
            </button>
            <button type="button" onClick={toggleTheme} className="flex h-9 items-center gap-2 rounded-lg border border-[#dbe4ef] px-3 text-xs font-medium text-[#60738c] transition hover:border-[#b8ccea] hover:text-[#155fcf]" aria-label={`Switch to ${theme === "light" ? "dark" : "light"} mode`}>
              <span aria-hidden="true">{theme === "light" ? "◐" : "☼"}</span>
              <span className="hidden sm:inline">{theme === "light" ? "Dark mode" : "Light mode"}</span>
            </button>
            <Link href="/profile" aria-label="Open profile" className="accent-tint accent-text flex h-9 w-9 items-center justify-center rounded-full text-sm font-semibold ring-2 ring-white transition hover:scale-105">Z</Link>
          </div>
        </header>
        <main className="mx-auto w-full max-w-[1440px] px-4 py-6 pb-24 sm:px-7 sm:py-8 lg:px-10 lg:pb-10">{children}</main>
      </div>
      <nav className="fixed inset-x-0 bottom-0 z-30 grid grid-cols-6 border-t border-[#dbe4ef] bg-white/95 px-1 pb-[env(safe-area-inset-bottom)] pt-2 shadow-[0_-8px_28px_rgba(16,35,63,0.06)] backdrop-blur-xl lg:hidden" aria-label="Mobile navigation">
        {navigation.map((item) => (
          <Link key={item.key} href={item.href} aria-current={active === item.key ? "page" : undefined} className={`flex min-w-0 flex-col items-center gap-0.5 py-1 text-[9px] font-medium transition ${active === item.key ? "accent-text" : "text-[#7b8da5]"}`}>
            <NavIcon name={item.icon} />
            <span className="truncate">{item.label.replace(" workspace", "")}</span>
          </Link>
        ))}
      </nav>
    </div>
  );
}
