"use client";

import DisclaimerBanner from "@/components/DisclaimerBanner";
import Navbar from "@/components/Navbar";

export default function AppShell({ user, title, subtitle, children }) {
  return (
    <div className="min-h-screen flex flex-col bg-[#F9F8F5] dark:bg-[#071A16]">
      <Navbar user={user} />

      <main className="mx-auto w-full max-w-4xl flex-1 px-3.5 py-6 sm:px-6 sm:py-8">
        {(title || subtitle) && (
          <div className="mb-6 flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between print:hidden">
            <div>
              {title && (
                <h1 className="font-editorial text-2xl font-bold tracking-tight text-[#0B4B3E] dark:text-emerald-200 sm:text-3xl">
                  {title}
                </h1>
              )}
              {subtitle && (
                <p className="mt-1 text-sm text-[#475E57] dark:text-emerald-100/75">
                  {subtitle}
                </p>
              )}
            </div>
            <DisclaimerBanner compact />
          </div>
        )}

        {children}
      </main>

      <footer className="border-t border-[#E2E8F0] bg-white py-5 dark:border-[#163830] dark:bg-[#0D2620] print:hidden">
        <div className="mx-auto max-w-4xl px-4 sm:px-6">
          <DisclaimerBanner />
        </div>
      </footer>
    </div>
  );
}
