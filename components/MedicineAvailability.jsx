"use client";

import { useState } from "react";
import {
  CheckCircle2,
  ExternalLink,
  MapPin,
  PackageCheck,
  Search,
  Snowflake,
  Store,
  Thermometer,
} from "lucide-react";
import { lookupMedicineAvailability, PAKISTANI_CITIES } from "@/lib/availability";
import { useDawaLanguage } from "@/lib/preferences";

const SAMPLE_MEDICINES = [
  "Panadol 500mg",
  "Augmentin 625mg",
  "Risek 40mg",
  "Diabetrol 500mg",
  "Insulin Pens",
];

function getStatusStyles(status) {
  if (status === "In Stock") {
    return "bg-emerald-100 text-emerald-800 ring-1 ring-emerald-300 dark:bg-emerald-950 dark:text-emerald-300 dark:ring-emerald-800";
  }
  if (status === "Limited Stock") {
    return "bg-amber-100 text-amber-900 ring-1 ring-amber-300 dark:bg-amber-950 dark:text-amber-300 dark:ring-amber-800";
  }
  return "bg-sky-100 text-sky-900 ring-1 ring-sky-300 dark:bg-sky-950 dark:text-sky-300 dark:ring-sky-800";
}

export default function MedicineAvailability({ activeLanguage = null }) {
  const [storedLang] = useDawaLanguage("en");
  const lang = activeLanguage === "ur" || activeLanguage === "en" ? activeLanguage : storedLang;
  const isUrdu = lang === "ur";

  const [query, setQuery] = useState("Panadol 500mg");
  const [city, setCity] = useState("Lahore");
  const [selectedResult, setSelectedResult] = useState(() =>
    lookupMedicineAvailability("Panadol 500mg", "Lahore")
  );

  function handleSearch(event) {
    event.preventDefault();
    const clean = query.trim();
    if (!clean) return;
    setSelectedResult(lookupMedicineAvailability(clean, city));
  }

  function handleQuickSelect(medName) {
    setQuery(medName);
    setSelectedResult(lookupMedicineAvailability(medName, city));
  }

  function handleCityChange(nextCity) {
    setCity(nextCity);
    if (query.trim()) {
      setSelectedResult(lookupMedicineAvailability(query.trim(), nextCity));
    }
  }

  return (
    <div dir={isUrdu ? "rtl" : undefined} className="space-y-5">
      <div className="card-apothecary rounded-2xl border border-[#E2E8F0] bg-white p-5 dark:border-[#163830] dark:bg-[#0D2620]">
        <h2 className="font-editorial text-xl font-bold text-[#0F2922] dark:text-white">
          {isUrdu
            ? "دوا کی دستیابی، قیمت اور قریبی فارمیسی"
            : "Pakistan Medicine Availability & Pharmacy Finder"}
        </h2>
        <p className="mt-0.5 text-xs leading-relaxed text-[#475E57] dark:text-emerald-200/75">
          {isUrdu
            ? "اپنا شہر منتخب کریں، اندازاً قیمت اور اسٹوریج ہدایت دیکھیں، اور Dvago، Dawaai.pk، Servaid یا Google Maps پر قریبی فارمیسی تلاش کریں۔"
            : "Check availability status, estimated PKR retail range, storage/cold-chain needs, and 1-tap search links across major Pakistani pharmacies."}
        </p>

        <form onSubmit={handleSearch} className="mt-4 grid gap-3 sm:grid-cols-12">
          <div className="relative sm:col-span-6">
            <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder={
                isUrdu
                  ? "دوا کا نام لکھیں (مثلاً Insulin, Panadol)"
                  : "Enter medicine name (e.g., Panadol, Augmentin, Insulin)..."
              }
              className="w-full rounded-xl border border-slate-300 bg-white py-2.5 pl-10 pr-3.5 text-sm text-slate-900 placeholder:text-slate-400 focus:border-teal-600 focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-white"
            />
          </div>

          <div className="sm:col-span-3">
            <select
              aria-label="Select Pakistani city"
              value={city}
              onChange={(e) => handleCityChange(e.target.value)}
              className="w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm font-semibold text-slate-800 focus:border-teal-600 focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-white"
            >
              {PAKISTANI_CITIES.map((c) => (
                <option key={c} value={c}>
                  {c}
                </option>
              ))}
            </select>
          </div>

          <div className="sm:col-span-3">
            <button
              type="submit"
              disabled={!query.trim()}
              className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-teal-600 px-4 py-2.5 text-sm font-semibold text-white shadow-xs transition-colors hover:bg-teal-700 disabled:opacity-50"
            >
              <PackageCheck className="h-4 w-4" />
              <span>{isUrdu ? "دستیابی دیکھیں" : "Check Stock"}</span>
            </button>
          </div>
        </form>

        <div className="mt-3.5 flex flex-wrap items-center gap-1.5">
          <span className="text-xs font-semibold text-slate-500 dark:text-slate-400">
            {isUrdu ? "نمونہ:" : "Quick check:"}
          </span>
          {SAMPLE_MEDICINES.map((med) => (
            <button
              key={med}
              type="button"
              onClick={() => handleQuickSelect(med)}
              className="rounded-full border border-slate-200 bg-slate-50 px-3 py-1 text-xs font-semibold text-slate-700 hover:border-teal-400 hover:bg-teal-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
            >
              {med}
            </button>
          ))}
        </div>
      </div>

      {selectedResult && (
        <div className="grid gap-4 md:grid-cols-2">
          {/* Status & Price Bento */}
          <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs dark:border-slate-800 dark:bg-slate-900">
            <div className="flex flex-wrap items-start justify-between gap-2">
              <div>
                <p className="text-xs font-bold uppercase tracking-wider text-teal-700 dark:text-teal-400">
                  {selectedResult.city}
                </p>
                <h3 className="mt-0.5 text-lg font-bold text-slate-900 dark:text-white">
                  {selectedResult.catalogTitle}
                </h3>
              </div>
              <span
                className={`rounded-full px-3 py-1 text-xs font-bold ${getStatusStyles(
                  selectedResult.status
                )}`}
              >
                {isUrdu ? selectedResult.statusUr : selectedResult.status}
              </span>
            </div>

            <div className="mt-4 rounded-xl bg-slate-50 p-3.5 dark:bg-slate-950">
              <p className="text-[11px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                {isUrdu ? "اندازاً خوردہ قیمت (PKR)" : "Estimated Retail Price Range"}
              </p>
              <p className="mt-1 font-mono text-sm font-bold text-slate-900 dark:text-teal-300">
                {selectedResult.priceRangePkr}
              </p>
            </div>

            <p className="mt-3 text-xs leading-relaxed text-slate-600 dark:text-slate-300">
              {isUrdu ? selectedResult.cityNoteUr : selectedResult.cityNoteEn}
            </p>
          </div>

          {/* Storage / Cold-Chain Bento */}
          <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs dark:border-slate-800 dark:bg-slate-900">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-slate-600 dark:text-slate-300">
                {selectedResult.coldChain ? (
                  <Snowflake className="h-4 w-4 text-sky-600 dark:text-sky-400" />
                ) : (
                  <Thermometer className="h-4 w-4 text-teal-600 dark:text-teal-400" />
                )}
                <span>
                  {isUrdu ? "اسٹوریج اور کولڈ چین رہنمائی" : "Storage & Cold-Chain Guidance"}
                </span>
              </div>
              {selectedResult.coldChain && (
                <span className="rounded-full bg-sky-100 px-2.5 py-0.5 text-[11px] font-bold text-sky-800 dark:bg-sky-950 dark:text-sky-300">
                  {isUrdu ? "کولڈ چین ضروری (2°C–8°C)" : "Cold-Chain 2°C–8°C"}
                </span>
              )}
            </div>

            <p
              dir={isUrdu ? "rtl" : undefined}
              lang={isUrdu ? "ur" : "en"}
              className="mt-3 text-sm leading-relaxed text-slate-800 dark:text-slate-200"
            >
              {isUrdu ? selectedResult.storageUr : selectedResult.storageEn}
            </p>

            <div className="mt-4 flex flex-wrap gap-2 text-xs">
              <span className="inline-flex items-center gap-1 rounded-lg bg-slate-100 px-2.5 py-1 font-medium text-slate-700 dark:bg-slate-800 dark:text-slate-300">
                <CheckCircle2 className="h-3.5 w-3.5 text-teal-600 dark:text-teal-400" />
                {selectedResult.prescriptionRequired
                  ? isUrdu
                    ? "مستند نسخے کے ساتھ خریدیں"
                    : "Bring valid prescription"
                  : isUrdu
                    ? "فارماسسٹ سے تصدیق کریں"
                    : "Verify MRP & expiry at counter"}
              </span>
            </div>
          </div>

          {/* 1-Tap Pharmacy Links & Google Maps */}
          <div className="md:col-span-2 rounded-2xl border border-[#10B981]/30 bg-gradient-to-r from-[#0B4B3E] to-[#07352B] p-5 text-white shadow-sm">
            <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
              <div>
                <h4 className="flex items-center gap-2 text-base font-bold">
                  <Store className="h-4 w-4 text-teal-300" />
                  <span>
                    {isUrdu
                      ? "آن لائن اور قریبی فارمیسی میں تلاش کریں"
                      : "1-Tap Pakistani Pharmacy & Nearby Map Search"}
                  </span>
                </h4>
                <p className="mt-1 text-xs text-teal-100/80">
                  {isUrdu
                    ? "Dvago، Dawaai.pk، Servaid یا Google Maps پر فوری لائیو قیمت اور اسٹاک دیکھیں۔"
                    : `Open live search results for "${selectedResult.medicineName}" in ${selectedResult.city}.`}
                </p>
              </div>

              <a
                href={selectedResult.links.mapsNearMe}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex shrink-0 items-center justify-center gap-2 rounded-xl bg-teal-400 px-4 py-2.5 text-xs font-extrabold text-slate-950 shadow-xs transition-colors hover:bg-teal-300"
              >
                <MapPin className="h-4 w-4" />
                <span>
                  {isUrdu ? "قریبی فارمیسی تلاش کریں" : "Find Pharmacies Near Me"}
                </span>
                <ExternalLink className="h-3.5 w-3.5" />
              </a>
            </div>

            <div className="mt-4 grid gap-2.5 sm:grid-cols-4">
              <a
                href={selectedResult.links.dvago}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center justify-between rounded-xl border border-teal-700/70 bg-teal-950/60 px-3.5 py-2.5 text-xs font-bold text-white transition-colors hover:bg-teal-800/70"
              >
                <span>Dvago Pakistan</span>
                <ExternalLink className="h-3.5 w-3.5 text-teal-300" />
              </a>
              <a
                href={selectedResult.links.dawaai}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center justify-between rounded-xl border border-teal-700/70 bg-teal-950/60 px-3.5 py-2.5 text-xs font-bold text-white transition-colors hover:bg-teal-800/70"
              >
                <span>Dawaai.pk</span>
                <ExternalLink className="h-3.5 w-3.5 text-teal-300" />
              </a>
              <a
                href={selectedResult.links.servaid}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center justify-between rounded-xl border border-teal-700/70 bg-teal-950/60 px-3.5 py-2.5 text-xs font-bold text-white transition-colors hover:bg-teal-800/70"
              >
                <span>Servaid Pharmacy</span>
                <ExternalLink className="h-3.5 w-3.5 text-teal-300" />
              </a>
              <a
                href={selectedResult.links.mapsCity}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center justify-between rounded-xl border border-teal-700/70 bg-teal-950/60 px-3.5 py-2.5 text-xs font-bold text-white transition-colors hover:bg-teal-800/70"
              >
                <span>
                  {isUrdu ? `${selectedResult.city} میپ` : `${selectedResult.city} Map`}
                </span>
                <MapPin className="h-3.5 w-3.5 text-teal-300" />
              </a>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
