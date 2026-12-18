"use client";

import { useState } from "react";
import {
  AlertCircle,
  BadgePercent,
  Building2,
  FlaskConical,
  Loader2,
  Pill,
  Search,
  Sparkles,
} from "lucide-react";
import { useDawaLanguage } from "@/lib/preferences";

const QUICK_BRANDS = [
  "Augmentin 625mg",
  "Risek 40mg",
  "Panadol",
  "Diabetrol",
  "Brufen",
  "Flagyl",
  "Rigix",
  "Lipitor",
];

const QUICK_SALTS = [
  "Amoxicillin + Clavulanic Acid",
  "Omeprazole",
  "Paracetamol",
  "Metformin",
];

export default function GenericFinder({ activeLanguage = null }) {
  const [storedLang] = useDawaLanguage("en");
  const lang = activeLanguage === "ur" || activeLanguage === "en" ? activeLanguage : storedLang;
  const isUrdu = lang === "ur";

  const [query, setQuery] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [result, setResult] = useState(null);

  async function runSearch(searchTerm) {
    const clean = String(searchTerm || "").trim();
    if (clean.length < 2) {
      setError(
        isUrdu
          ? "براہ کرم برانڈ یا فعال فارمولا کم از کم 2 حروف میں درج کریں۔"
          : "Enter at least 2 characters of a brand name or generic salt."
      );
      return;
    }

    setError("");
    setLoading(true);
    try {
      const response = await fetch("/api/generics", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ query: clean }),
      });
      const data = await response.json().catch(() => ({}));
      if (!response.ok) {
        setError(data.error || "Unable to find generic alternatives right now.");
        return;
      }
      setResult(data);
    } catch {
      setError("Network error while looking up generic alternatives.");
    } finally {
      setLoading(false);
    }
  }

  function handleSubmit(event) {
    event.preventDefault();
    runSearch(query);
  }

  function handleChipClick(term) {
    setQuery(term);
    runSearch(term);
  }

  return (
    <div dir={isUrdu ? "rtl" : undefined} className="space-y-5">
      <div className="card-apothecary rounded-2xl border border-[#E2E8F0] bg-white p-5 dark:border-[#163830] dark:bg-[#0D2620]">
        <h2 className="font-editorial text-xl font-bold text-[#0F2922] dark:text-white">
          {isUrdu
            ? "پاکستانی متبادل اور جینرک دوا تلاش کریں"
            : "Pakistani Generic Medicine & Brand Equivalence Finder"}
        </h2>
        <p className="mt-0.5 text-xs leading-relaxed text-[#475E57] dark:text-emerald-200/75">
          {isUrdu
            ? "کسی بھی معروف پاکستانی برانڈ یا فعال سالٹ کا نام لکھیں اور مستند متبادل برانڈز اور اندازاً قیمت (PKR) دیکھیں۔"
            : "Search by Pakistani brand or active generic salt to compare DRAP-equivalent alternatives, pack price ranges in PKR, and bioequivalence notes."}
        </p>

        <form onSubmit={handleSubmit} className="mt-4 flex flex-col gap-2.5 sm:flex-row">
          <div className="relative flex-1">
            <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <input
              type="text"
              value={query}
              disabled={loading}
              onChange={(e) => setQuery(e.target.value)}
              placeholder={
                isUrdu
                  ? "مثلاً Augmentin 625mg یا Omeprazole..."
                  : "Search brand or salt (e.g., Augmentin 625mg, Risek 40mg, Metformin)..."
              }
              className="w-full rounded-xl border border-slate-300 bg-white py-2.5 pl-10 pr-3.5 text-sm text-slate-900 placeholder:text-slate-400 focus:border-teal-600 focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-white"
            />
          </div>
          <button
            type="submit"
            disabled={loading || query.trim().length < 2}
            className="inline-flex shrink-0 items-center justify-center gap-2 rounded-xl bg-teal-600 px-5 py-2.5 text-sm font-semibold text-white shadow-xs transition-colors hover:bg-teal-700 disabled:opacity-60"
          >
            {loading ? (
              <>
                <Loader2 className="h-4 w-4 animate-spin" />
                <span>{isUrdu ? "تلاش جاری..." : "Searching..."}</span>
              </>
            ) : (
              <>
                <Sparkles className="h-4 w-4" />
                <span>{isUrdu ? "متبادل دیکھیں" : "Find Generics"}</span>
              </>
            )}
          </button>
        </form>

        {/* Quick Brand & Salt Chips */}
        <div className="mt-4 space-y-2">
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="text-[11px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
              {isUrdu ? "معروف برانڈز:" : "Brands:"}
            </span>
            {QUICK_BRANDS.map((brand) => (
              <button
                key={brand}
                type="button"
                disabled={loading}
                onClick={() => handleChipClick(brand)}
                className="rounded-full border border-slate-200 bg-slate-50 px-2.5 py-1 text-xs font-semibold text-slate-700 hover:border-teal-400 hover:bg-teal-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-teal-950"
              >
                {brand}
              </button>
            ))}
          </div>
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="text-[11px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
              {isUrdu ? "فعال فارمولا:" : "Generic Salts:"}
            </span>
            {QUICK_SALTS.map((salt) => (
              <button
                key={salt}
                type="button"
                disabled={loading}
                onClick={() => handleChipClick(salt)}
                className="rounded-full border border-teal-200 bg-teal-50/70 px-2.5 py-1 text-xs font-semibold text-teal-800 hover:bg-teal-100 dark:border-teal-800 dark:bg-teal-950/60 dark:text-teal-200"
              >
                {salt}
              </button>
            ))}
          </div>
        </div>

        {error && (
          <div
            role="alert"
            className="mt-4 flex items-start gap-2 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800 dark:border-red-900 dark:bg-red-950/50 dark:text-red-200"
          >
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
            <span>{error}</span>
          </div>
        )}
      </div>

      {result && (
        <div className="space-y-4">
          {/* 2x1 Reference Bento Summary */}
          <div className="grid gap-4 md:grid-cols-2">
            <div className="rounded-2xl border border-teal-200 bg-gradient-to-br from-teal-50/70 to-white p-5 shadow-xs dark:border-teal-900 dark:from-teal-950/40 dark:to-slate-900">
              <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-teal-700 dark:text-teal-400">
                <FlaskConical className="h-4 w-4" />
                <span>{isUrdu ? "فعال جینرک فارمولا" : "Active Generic Salt"}</span>
              </div>
              <h3 className="mt-1.5 text-xl font-extrabold text-slate-900 dark:text-white">
                {result.genericSalt}
              </h3>
              <p className="mt-1 text-xs font-semibold text-slate-600 dark:text-slate-300">
                {isUrdu ? result.therapeuticClassUrdu : result.therapeuticClass}
              </p>
            </div>

            <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs dark:border-slate-800 dark:bg-slate-900">
              <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                <Pill className="h-4 w-4 text-teal-600 dark:text-teal-400" />
                <span>{isUrdu ? "ریفرنس برانڈ" : "Reference Brand"}</span>
              </div>
              <h3 className="mt-1.5 text-lg font-bold text-slate-900 dark:text-white">
                {result.referenceBrand?.name || result.brandName}
              </h3>
              <div className="mt-1 flex flex-wrap items-center justify-between gap-2 text-xs text-slate-600 dark:text-slate-400">
                <span>{result.referenceBrand?.manufacturer}</span>
                <span className="rounded-lg bg-slate-100 px-2.5 py-1 font-mono font-bold text-slate-900 dark:bg-slate-800 dark:text-teal-300">
                  {result.referenceBrand?.packPricePkr}
                </span>
              </div>
            </div>
          </div>

          {/* Pakistani Alternatives Bento Grid */}
          <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs dark:border-slate-800 dark:bg-slate-900">
            <h4 className="text-sm font-bold uppercase tracking-wider text-slate-700 dark:text-slate-300">
              {isUrdu
                ? `پاکستانی متبادل برانڈز (${result.alternatives?.length || 0})`
                : `Pakistani Bioequivalent Alternatives (${result.alternatives?.length || 0})`}
            </h4>

            <div className="mt-3 grid gap-3 sm:grid-cols-2">
              {(result.alternatives || []).map((alt, idx) => (
                <div
                  key={`${alt.brandName}-${idx}`}
                  className="rounded-xl border border-slate-200 bg-slate-50/70 p-4 dark:border-slate-800 dark:bg-slate-950/60"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <p className="text-base font-bold text-slate-900 dark:text-white">
                        {alt.brandName}
                      </p>
                      <p className="mt-0.5 flex items-center gap-1 text-xs text-slate-600 dark:text-slate-400">
                        <Building2 className="h-3.5 w-3.5 text-teal-600 dark:text-teal-400" />
                        <span>{alt.manufacturer}</span>
                      </p>
                    </div>
                    <span className="shrink-0 rounded-lg bg-emerald-100 px-2.5 py-1 font-mono text-xs font-bold text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300">
                      {alt.packPricePkr}
                    </span>
                  </div>

                  <div className="mt-3 flex flex-wrap items-center justify-between gap-2 text-xs">
                    <span className="rounded-md bg-white px-2.5 py-1 font-semibold text-slate-700 ring-1 ring-slate-200 dark:bg-slate-900 dark:text-slate-300 dark:ring-slate-700">
                      {alt.strength}
                    </span>
                    <span className="inline-flex items-center gap-1 font-semibold text-teal-700 dark:text-teal-400">
                      <BadgePercent className="h-3.5 w-3.5" />
                      {alt.savingsNote}
                    </span>
                  </div>
                </div>
              ))}
            </div>
          </div>

          {/* Bioequivalence Notes */}
          <div className="rounded-2xl border border-teal-200 bg-teal-50/50 p-4 dark:border-teal-900 dark:bg-teal-950/30">
            <h4 className="text-xs font-bold uppercase tracking-wider text-teal-800 dark:text-teal-300">
              {isUrdu ? "بائیو ایکویولینس اور فارماسسٹ نوٹ" : "Bioequivalence & Pharmacist Notes"}
            </h4>
            <p
              dir={isUrdu ? "rtl" : undefined}
              lang={isUrdu ? "ur" : "en"}
              className="mt-1.5 text-sm leading-relaxed text-slate-800 dark:text-slate-200"
            >
              {isUrdu ? result.bioequivalenceNotesUr : result.bioequivalenceNotesEn}
            </p>
          </div>
        </div>
      )}
    </div>
  );
}
