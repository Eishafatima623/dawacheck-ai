"use client";

import DisclaimerBanner from "@/components/DisclaimerBanner";
import Navbar from "@/components/Navbar";

export default function AppShell({ user, title, subtitle, children }) {
  return (
    <div className="min-h-screen flex flex-col bg-slate-50 dark:bg-slate-950">
      <Navbar user={user} />

      <main className="mx-auto w-full max-w-6xl flex-1 px-3.5 py-6 sm:px-6 sm:py-8">
        {(title || subtitle) && (
          <div className="mb-6 flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between print:hidden">
            <div>
              {title && (
                <h1 className="text-2xl font-bold tracking-tight text-slate-900 dark:text-slate-100 sm:text-3xl">
                  {title}
                </h1>
              )}
              {subtitle && (
                <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
                  {subtitle}
                </p>
              )}
            </div>
            <DisclaimerBanner compact />
          </div>
        )}

        {children}
      </main>

      <footer className="border-t border-slate-200 bg-white py-5 dark:border-slate-800 dark:bg-slate-900 print:hidden">
        <div className="mx-auto max-w-6xl px-4 sm:px-6">
          <DisclaimerBanner />
        </div>
      </footer>
    </div>
  );
}
