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
  Sun,
  X,
} from "lucide-react";
import { useDawaLanguage, useDawaTheme } from "@/lib/preferences";

const AUTH_NAV_ITEMS = [
  { href: "/dashboard", label: "Dashboard", labelUr: "ڈیش بورڈ", icon: LayoutDashboard },
  { href: "/scan", label: "Clinical Hub", labelUr: "کلینیکل حب", icon: ScanLine },
  { href: "/history", label: "History", labelUr: "ریکارڈ", icon: History },
  { href: "/cabinet", label: "Cabinet", labelUr: "کیبنٹ", icon: BriefcaseMedical },
  { href: "/settings", label: "Settings", labelUr: "ترتیبات", icon: Settings },
];

function ApothecaryEmblem() {
  return (
    <div className="relative flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#0B4B3E] text-white shadow-xs ring-1 ring-[#10B981]/30">
      <svg
        viewBox="0 0 28 28"
        fill="none"
        className="h-6 w-6"
        aria-hidden="true"
      >
        <path
          d="M14 3L23 6.6V13.8C23 19.3 19.1 23.6 14 25C8.9 23.6 5 19.3 5 13.8V6.6L14 3Z"
          stroke="currentColor"
          strokeWidth="1.9"
          strokeLinejoin="round"
        />
        <path
          d="M14 9.2V18.2M9.5 13.7H18.5"
          stroke="#FFFFFF"
          strokeWidth="2.1"
          strokeLinecap="round"
        />
        <circle cx="20.5" cy="7.5" r="2.7" fill="#10B981" />
      </svg>
    </div>
  );
}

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
        className="inline-flex items-center rounded-full border border-[#E2E8F0] bg-[#EAF5F2] p-0.5 text-xs font-bold dark:border-[#163830] dark:bg-[#071A16]"
      >
        <button
          type="button"
          onClick={() => setLang("en")}
          className={`rounded-full px-2.5 py-1 transition-all ${
            activeLang === "en"
              ? "bg-[#0B4B3E] text-white shadow-xs dark:bg-[#10B981] dark:text-[#071A16]"
              : "text-[#063B30] hover:text-[#0B4B3E] dark:text-emerald-200"
          }`}
        >
          English
        </button>
        <button
          type="button"
          dir="rtl"
          lang="ur"
          onClick={() => setLang("ur")}
          className={`rounded-full px-2.5 py-1 transition-all ${
            activeLang === "ur"
              ? "bg-[#0B4B3E] text-white shadow-xs dark:bg-[#10B981] dark:text-[#071A16]"
              : "text-[#063B30] hover:text-[#0B4B3E] dark:text-emerald-200"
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
        className="inline-flex h-8 w-8 items-center justify-center rounded-full border border-[#E2E8F0] bg-white text-[#0B4B3E] transition-colors hover:bg-[#EAF5F2] dark:border-[#163830] dark:bg-[#071A16] dark:text-emerald-300 dark:hover:bg-[#11332B]"
      >
        {activeTheme === "dark" ? (
          <Sun className="h-4 w-4 text-amber-400" />
        ) : (
          <Moon className="h-4 w-4" />
        )}
      </button>
    </div>
  );

  if (!user) {
    return (
      <header className="sticky top-0 z-30 border-b border-[#E2E8F0] bg-white/95 backdrop-blur-md dark:border-[#163830] dark:bg-[#0D2620]/95 print:hidden">
        <div className="mx-auto flex h-16 max-w-5xl items-center justify-between gap-2 px-3.5 sm:px-6">
          <Link href="/" className="flex items-center gap-2.5 min-w-0">
            <ApothecaryEmblem />
            <div className="flex flex-col leading-tight min-w-0">
              <span className="font-editorial text-[22px] font-bold tracking-tight text-[#0B4B3E] dark:text-emerald-300">
                DawaCheck
              </span>
              <span className="truncate text-[10px] font-bold uppercase tracking-wider text-[#475E57] dark:text-emerald-200/75">
                AI CLINICAL PHARMACY • <span lang="ur">دوا چیک - فیملی گارڈ</span>
              </span>
            </div>
          </Link>

          <nav className="hidden items-center gap-5 text-xs font-semibold text-[#475E57] dark:text-emerald-100/80 md:flex">
            <a href="#how-it-works" className="hover:text-[#0B4B3E] dark:hover:text-white">
              How It Works
            </a>
            <a href="#features" className="hover:text-[#0B4B3E] dark:hover:text-white">
              Features
            </a>
            <a href="#safety" className="hover:text-[#0B4B3E] dark:hover:text-white">
              Safety
            </a>
          </nav>

          <div className="flex items-center gap-2 shrink-0">
            {controlsCluster}
            <Link
              href="/login"
              className="hidden rounded-full px-3 py-1.5 text-xs font-bold text-[#0B4B3E] transition-colors hover:bg-[#EAF5F2] dark:text-emerald-200 dark:hover:bg-[#163830] sm:inline-flex"
            >
              Sign In
            </Link>
            <Link
              href="/register"
              className="rounded-full bg-[#0B4B3E] px-3.5 py-1.5 text-xs font-bold text-white shadow-xs transition-colors hover:bg-[#07352B] dark:bg-[#10B981] dark:text-[#071A16]"
            >
              Start
            </Link>
          </div>
        </div>
      </header>
    );
  }

  return (
    <header className="sticky top-0 z-30 border-b border-[#E2E8F0] bg-white/95 backdrop-blur-md dark:border-[#163830] dark:bg-[#0D2620]/95 print:hidden">
      <div className="mx-auto flex h-16 max-w-5xl items-center justify-between gap-2 px-3.5 sm:px-6">
        <div className="flex items-center gap-4 min-w-0">
          <Link href="/dashboard" className="flex items-center gap-2.5 min-w-0">
            <ApothecaryEmblem />
            <div className="flex flex-col leading-tight min-w-0">
              <span className="font-editorial text-[22px] font-bold tracking-tight text-[#0B4B3E] dark:text-emerald-300">
                DawaCheck
              </span>
              <span className="truncate text-[10px] font-bold uppercase tracking-wider text-[#475E57] dark:text-emerald-200/75">
                AI CLINICAL PHARMACY • <span lang="ur">دوا چیک - فیملی گارڈ</span>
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
                  className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-xs font-bold transition-colors ${
                    active
                      ? "bg-[#0B4B3E] text-white dark:bg-[#10B981] dark:text-[#071A16]"
                      : "text-[#475E57] hover:bg-[#EAF5F2] hover:text-[#0B4B3E] dark:text-emerald-100/80 dark:hover:bg-[#163830]"
                  }`}
                >
                  <Icon className="h-3.5 w-3.5 shrink-0" />
                  <span>{isUrdu ? labelUr : label}</span>
                </Link>
              );
            })}
          </nav>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          {controlsCluster}

          <button
            type="button"
            onClick={handleLogout}
            disabled={loggingOut}
            className="hidden items-center gap-1 rounded-full border border-[#E2E8F0] bg-white px-3 py-1.5 text-xs font-bold text-[#0F2922] transition-colors hover:bg-[#EAF5F2] disabled:opacity-60 dark:border-[#163830] dark:bg-[#071A16] dark:text-emerald-100 lg:inline-flex"
          >
            {loggingOut ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
            ) : (
              <LogOut className="h-3.5 w-3.5 text-[#0B4B3E] dark:text-emerald-400" />
            )}
            <span>Logout</span>
          </button>

          <button
            type="button"
            onClick={() => setMobileMenuOpen((prev) => !prev)}
            aria-label="Toggle navigation menu"
            className="inline-flex h-8 w-8 items-center justify-center rounded-full border border-[#E2E8F0] bg-white text-[#0B4B3E] dark:border-[#163830] dark:bg-[#071A16] dark:text-emerald-200 lg:hidden"
          >
            {mobileMenuOpen ? <X className="h-4 w-4" /> : <Menu className="h-4 w-4" />}
          </button>
        </div>
      </div>

      {mobileMenuOpen && (
        <div className="border-t border-[#E2E8F0] bg-white px-4 py-3 dark:border-[#163830] dark:bg-[#0D2620] lg:hidden">
          <div className="mb-3 rounded-xl bg-[#EAF5F2] px-3 py-2 dark:bg-[#071A16]">
            <p className="text-sm font-bold text-[#0F2922] dark:text-white">
              {user.name}
            </p>
            <p className="text-xs text-[#475E57] dark:text-emerald-200/75">
              {user.email}
            </p>
          </div>
          <nav className="flex flex-col gap-1">
            {AUTH_NAV_ITEMS.map(({ href, label, labelUr, icon: Icon }) => {
              const active = pathname === href || pathname.startsWith(`${href}/`);
              return (
                <Link
                  key={href}
                  href={href}
                  onClick={() => setMobileMenuOpen(false)}
                  className={`flex items-center gap-2.5 rounded-xl px-3 py-2 text-sm font-semibold ${
                    active
                      ? "bg-[#0B4B3E] text-white dark:bg-[#10B981] dark:text-[#071A16]"
                      : "text-[#0F2922] hover:bg-[#EAF5F2] dark:text-emerald-100 dark:hover:bg-[#163830]"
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
              className="mt-2 flex items-center gap-2.5 rounded-xl border border-[#E2E8F0] px-3 py-2 text-sm font-semibold text-[#0F2922] hover:bg-[#EAF5F2] disabled:opacity-60 dark:border-[#163830] dark:text-emerald-100"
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
