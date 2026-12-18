"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import {
  BriefcaseMedical,
  History,
  LayoutDashboard,
  Loader2,
  LogOut,
  Menu,
  Moon,
  ScanLine,
  Settings,
  ShieldCheck,
  Sun,
  X,
} from "lucide-react";
import { useDawaLanguage, useDawaTheme } from "@/lib/preferences";

const AUTH_NAV_ITEMS = [
  { href: "/dashboard", label: "Dashboard", labelUr: "ڈیش بورڈ", icon: LayoutDashboard },
  { href: "/scan", label: "Clinical Hub", labelUr: "کلینیکل حب", icon: ScanLine },
  { href: "/history", label: "History", labelUr: "ریکارڈ", icon: History },
  { href: "/cabinet", label: "Family Cabinet", labelUr: "کیبنٹ", icon: BriefcaseMedical },
  { href: "/settings", label: "Settings", labelUr: "ترتیبات", icon: Settings },
];

export default function Navbar({ user = null }) {
  const pathname = usePathname();
  const router = useRouter();
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [loggingOut, setLoggingOut] = useState(false);

  const [activeLang, setLang] = useDawaLanguage(user?.preferredLanguage || "en");
  const [activeTheme, setTheme] = useDawaTheme();

  useEffect(() => {
    document.documentElement.classList.toggle("dark", activeTheme === "dark");
  }, [activeTheme]);

  const isUrdu = activeLang === "ur";

  async function handleLogout() {
    setLoggingOut(true);
    try {
      await fetch("/api/auth/logout", { method: "POST" });
      router.push("/login");
      router.refresh();
    } finally {
      setLoggingOut(false);
    }
  }

  const controlsCluster = (
    <div className="flex items-center gap-2">
      <div
        role="group"
        aria-label="Global language toggle"
        className="inline-flex items-center rounded-xl border border-teal-700/60 bg-teal-950/60 p-0.5 text-xs font-bold"
      >
        <button
          type="button"
          onClick={() => setLang("en")}
          className={`rounded-lg px-2.5 py-1 transition-all ${
            activeLang === "en"
              ? "bg-teal-500 text-slate-950 shadow-xs"
              : "text-teal-100/80 hover:text-white"
          }`}
        >
          English
        </button>
        <button
          type="button"
          dir="rtl"
          lang="ur"
          onClick={() => setLang("ur")}
          className={`rounded-lg px-2.5 py-1 transition-all ${
            activeLang === "ur"
              ? "bg-teal-500 text-slate-950 shadow-xs"
              : "text-teal-100/80 hover:text-white"
          }`}
        >
          اردو
        </button>
      </div>

      <button
        type="button"
        onClick={() => setTheme(activeTheme === "dark" ? "light" : "dark")}
        aria-label={
          activeTheme === "dark" ? "Switch to light mode" : "Switch to dark mode"
        }
        title={activeTheme === "dark" ? "Light Mode" : "Dark Mode"}
        className="inline-flex h-8 w-8 items-center justify-center rounded-xl border border-teal-700/60 bg-teal-950/60 text-teal-100 transition-colors hover:bg-teal-800/70 hover:text-white"
      >
        {activeTheme === "dark" ? (
          <Sun className="h-4 w-4 text-amber-300" />
        ) : (
          <Moon className="h-4 w-4" />
        )}
      </button>
    </div>
  );

  if (!user) {
    return (
      <header className="sticky top-0 z-30 border-b border-teal-900/70 bg-[#062825] text-white shadow-sm print:hidden">
        <div className="mx-auto flex h-16 max-w-6xl items-center justify-between gap-3 px-4 sm:px-6">
          <Link href="/" className="group flex items-center gap-2.5 shrink-0">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-teal-500 text-slate-950 shadow-sm transition-colors group-hover:bg-teal-400">
              <ShieldCheck className="h-5 w-5" />
            </div>
            <div className="flex flex-col leading-none">
              <span className="text-base font-bold tracking-tight text-white sm:text-lg">
                DawaCheck
              </span>
              <span className="text-[10px] font-semibold uppercase tracking-wider text-teal-300">
                Family Guard
              </span>
            </div>
          </Link>

          <nav className="hidden items-center gap-6 text-sm font-medium text-teal-100/85 md:flex">
            <a href="#how-it-works" className="transition-colors hover:text-white">
              How It Works
            </a>
            <a href="#features" className="transition-colors hover:text-white">
              Features
            </a>
            <a href="#safety" className="transition-colors hover:text-white">
              Safety
            </a>
          </nav>

          <div className="flex items-center gap-2 sm:gap-3">
            {controlsCluster}
            <Link
              href="/login"
              className="hidden rounded-lg px-3 py-1.5 text-sm font-semibold text-teal-100 transition-colors hover:bg-teal-900/60 hover:text-white sm:inline-flex"
            >
              Sign In
            </Link>
            <Link
              href="/register"
              className="rounded-lg bg-teal-500 px-3.5 py-1.5 text-xs font-bold text-slate-950 shadow-sm transition-colors hover:bg-teal-400 sm:text-sm"
            >
              Get Started
            </Link>
          </div>
        </div>
      </header>
    );
  }

  return (
    <header className="sticky top-0 z-30 border-b border-teal-900/70 bg-[#062825] text-white shadow-sm print:hidden">
      <div className="mx-auto flex h-16 max-w-6xl items-center justify-between gap-2 px-4 sm:px-6">
        <div className="flex items-center gap-4 min-w-0">
          <Link href="/dashboard" className="flex items-center gap-2.5 shrink-0">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-teal-500 text-slate-950 shadow-sm">
              <ShieldCheck className="h-5 w-5" />
            </div>
            <div className="flex flex-col leading-none">
              <span className="text-base font-bold tracking-tight text-white sm:text-lg">
                DawaCheck
              </span>
              <span className="text-[10px] font-semibold uppercase tracking-wider text-teal-300">
                Family Guard
              </span>
            </div>
          </Link>

          <nav className="hidden items-center gap-1 lg:flex">
            {AUTH_NAV_ITEMS.map(({ href, label, labelUr, icon: Icon }) => {
              const active = pathname === href || pathname.startsWith(`${href}/`);
              return (
                <Link
                  key={href}
                  href={href}
                  className={`inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs font-semibold transition-colors xl:px-3 xl:text-sm ${
                    active
                      ? "bg-teal-500/20 text-teal-200 ring-1 ring-teal-400/40"
                      : "text-teal-100/80 hover:bg-teal-900/60 hover:text-white"
                  }`}
                >
                  <Icon className="h-4 w-4 shrink-0" />
                  <span>{isUrdu ? labelUr : label}</span>
                </Link>
              );
            })}
          </nav>
        </div>

        <div className="flex items-center gap-2 sm:gap-3">
          {controlsCluster}

          <div className="hidden text-right xl:block">
            <p className="text-xs font-semibold leading-tight text-white">
              {user.name}
            </p>
            <p className="text-[11px] text-teal-200/75">{user.email}</p>
          </div>

          <button
            type="button"
            onClick={handleLogout}
            disabled={loggingOut}
            className="hidden items-center gap-1.5 rounded-lg border border-teal-700/70 bg-teal-950/60 px-2.5 py-1.5 text-xs font-semibold text-teal-100 transition-colors hover:bg-teal-800/70 hover:text-white disabled:opacity-60 lg:inline-flex"
          >
            {loggingOut ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
            ) : (
              <LogOut className="h-3.5 w-3.5" />
            )}
            <span>Logout</span>
          </button>

          <button
            type="button"
            onClick={() => setMobileMenuOpen((prev) => !prev)}
            aria-label="Toggle navigation menu"
            className="inline-flex items-center justify-center rounded-lg border border-teal-700/70 p-2 text-teal-100 hover:bg-teal-900/60 lg:hidden"
          >
            {mobileMenuOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
          </button>
        </div>
      </div>

      {mobileMenuOpen && (
        <div className="border-t border-teal-900/70 bg-[#041f1c] px-4 py-3 lg:hidden">
          <div className="mb-3 rounded-xl bg-teal-950/70 px-3 py-2">
            <p className="text-sm font-semibold text-white">{user.name}</p>
            <p className="text-xs text-teal-200/80">{user.email}</p>
          </div>
          <nav className="flex flex-col gap-1">
            {AUTH_NAV_ITEMS.map(({ href, label, labelUr, icon: Icon }) => {
              const active = pathname === href || pathname.startsWith(`${href}/`);
              return (
                <Link
                  key={href}
                  href={href}
                  onClick={() => setMobileMenuOpen(false)}
                  className={`flex items-center gap-2.5 rounded-lg px-3 py-2.5 text-sm font-medium ${
                    active
                      ? "bg-teal-500/20 text-teal-200"
                      : "text-teal-100/80 hover:bg-teal-900/60 hover:text-white"
                  }`}
                >
                  <Icon className="h-4 w-4" />
                  <span>{isUrdu ? labelUr : label}</span>
                </Link>
              );
            })}
            <button
              type="button"
              onClick={handleLogout}
              disabled={loggingOut}
              className="mt-2 flex items-center gap-2.5 rounded-lg border border-teal-800 px-3 py-2.5 text-sm font-medium text-teal-100 hover:bg-teal-900/60 disabled:opacity-60"
            >
              {loggingOut ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <LogOut className="h-4 w-4" />
              )}
              <span>Logout</span>
            </button>
          </nav>
        </div>
      )}
    </header>
  );
}
