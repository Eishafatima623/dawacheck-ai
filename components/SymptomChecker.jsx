"use client";

import { useState } from "react";
import {
  AlertCircle,
  AlertTriangle,
  Coffee,
  HeartPulse,
  Home,
  Languages,
  Loader2,
  Pill,
  Search,
  Sparkles,
  Stethoscope,
} from "lucide-react";
import DisclaimerBanner from "@/components/DisclaimerBanner";
import SpeakGuidanceButton from "@/components/SpeakGuidanceButton";
import { useDawaLanguage } from "@/lib/preferences";

const SYMPTOM_CHIPS = [
  { label: "Fever", ur: "بخار", query: "Fever" },
  { label: "Headache", ur: "سر درد", query: "Headache" },
  { label: "Cold / Flu", ur: "نزلہ زکام", query: "Cold / Flu" },
  { label: "Acidity", ur: "تیزابیت", query: "Acidity" },
  { label: "Cough", ur: "کھانسی", query: "Cough" },
  { label: "Body Pain", ur: "جسم درد", query: "Body Pain" },
  { label: "Nausea", ur: "متلی", query: "Nausea" },
];

export default function SymptomChecker({ activeLanguage = null }) {
  const [storedLang, setStoredLang] = useDawaLanguage("en");
  const lang = activeLanguage === "ur" || activeLanguage === "en" ? activeLanguage : storedLang;
  const isUrdu = lang === "ur";

  const [symptomsInput, setSymptomsInput] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [result, setResult] = useState(null);

  async function runSymptomCheck(rawText) {
    const clean = String(rawText || "").trim();
    if (clean.length < 2) {
      setError(
        isUrdu
          ? "براہ کرم اپنی علامات کم از کم 2 حروف میں درج کریں۔"
          : "Please enter at least 2 characters describing your symptoms."
      );
      return;
    }

    setError("");
    setLoading(true);
    try {
      const response = await fetch("/api/symptoms", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ symptoms: clean }),
      });
      const data = await response.json().catch(() => ({}));
      if (!response.ok) {
        setError(data.error || "Unable to evaluate symptoms right now.");
        return;
      }
      setResult(data);
    } catch {
      setError("Network error while fetching OTC & symptom guidance.");
    } finally {
      setLoading(false);
    }
  }

  function handleSubmit(event) {
    event.preventDefault();
    runSymptomCheck(symptomsInput);
  }

  function handleChipClick(query) {
    setSymptomsInput(query);
    runSymptomCheck(query);
  }

  const speakablePayload = result
    ? {
        medicineName: result.symptomsSummary || symptomsInput || "Symptom Guidance",
        genericFormula: "OTC & Food Interaction Reference",
        usesEnglish: `${result.possibleCausesEn} ${result.otcGuidanceEn} Food and drink guidance: ${result.foodAvoidEn}`,
        usesUrdu: `${result.possibleCausesUr} ${result.otcGuidanceUr} خوراک اور پرہیز: ${result.foodAvoidUr}`,
        dosageGuidanceEnglish: result.homeCareEn,
        dosageGuidanceUrdu: result.homeCareUr,
        warningsEnglish: [result.redFlagsEn].filter(Boolean),
        warningsUrdu: [result.redFlagsUr].filter(Boolean),
      }
    : null;

  return (
    <div dir={isUrdu ? "rtl" : undefined} className="space-y-5">
      {/* Input & Quick Chips Card */}
      <div className="card-apothecary rounded-3xl border border-[#E2E8F0] bg-white p-5 dark:border-[#163830] dark:bg-[#0D2620]">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <p className="text-[11px] font-bold uppercase tracking-wider text-[#047857] dark:text-emerald-400">
              {isUrdu ? "علامات، او ٹی سی اور خوراک رہنمائی" : "AI Clinical Triage & Food-Drug Guide"}
            </p>
            <h2 className="mt-1 font-editorial text-xl font-bold text-[#0F2922] dark:text-white">
              {isUrdu
                ? "علامات چیک کریں (Symptom & OTC Checker)"
                : "Symptom & OTC Guidance Checker"}
            </h2>
            <p className="mt-1 text-xs leading-relaxed text-[#475E57] dark:text-emerald-200/75">
              {isUrdu
                ? "انگریزی، رومن اردو یا اردو میں اپنی علامات لکھیں (مثلاً 'bukhar aur sar dard' یا 'acidity after meal')۔"
                : "Type symptoms in English, Roman Urdu, or Urdu (e.g., \"bukhar aur sar dard\" or \"acidity after meal\")."}
            </p>
          </div>
          <span className="inline-flex items-center gap-1.5 rounded-full bg-[#EAF5F2] px-3 py-1 text-xs font-bold text-[#063B30] dark:bg-[#0F332B] dark:text-emerald-300">
            <HeartPulse className="h-3.5 w-3.5 text-[#10B981]" />
            <span>{isUrdu ? "انگریزی + اردو" : "EN + UR Bilingual"}</span>
          </span>
        </div>

        <form onSubmit={handleSubmit} className="mt-4 flex flex-col gap-2.5 sm:flex-row">
          <div className="relative flex-1">
            <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[#475E57]" />
            <input
              type="text"
              value={symptomsInput}
              disabled={loading}
              onChange={(e) => setSymptomsInput(e.target.value)}
              placeholder={
                isUrdu
                  ? "مثلاً: bukhar aur sar dard, acidity after meal, khansi..."
                  : "Describe symptoms (e.g., bukhar aur sar dard, acidity after meal)..."
              }
              className="w-full rounded-xl border border-[#E2E8F0] bg-[#F9F8F5] py-2.5 pl-10 pr-3.5 text-sm text-[#0F2922] placeholder:text-[#475E57]/70 focus:border-[#0B4B3E] focus:outline-none dark:border-[#163830] dark:bg-[#071A16] dark:text-white"
            />
          </div>
          <button
            type="submit"
            disabled={loading || symptomsInput.trim().length < 2}
            className="inline-flex shrink-0 items-center justify-center gap-2 rounded-xl bg-[#0B4B3E] px-5 py-2.5 text-sm font-bold text-white shadow-xs transition-colors hover:bg-[#07352B] disabled:opacity-50 dark:bg-[#10B981] dark:text-[#071A16]"
          >
            {loading ? (
              <>
                <Loader2 className="h-4 w-4 animate-spin" />
                <span>{isUrdu ? "جانچ جاری ہے..." : "Analyzing..."}</span>
              </>
            ) : (
              <>
                <Sparkles className="h-4 w-4 text-[#10B981] dark:text-[#071A16]" />
                <span>{isUrdu ? "رہنمائی حاصل کریں" : "Check Symptoms"}</span>
              </>
            )}
          </button>
        </form>

        {/* Quick-Tap Symptom Chips */}
        <div className="mt-4 flex flex-wrap items-center gap-1.5">
          <span className="text-[11px] font-bold uppercase tracking-wider text-[#475E57] dark:text-emerald-200/75">
            {isUrdu ? "عام علامات:" : "Quick symptoms:"}
          </span>
          {SYMPTOM_CHIPS.map((chip) => (
            <button
              key={chip.label}
              type="button"
              disabled={loading}
              onClick={() => handleChipClick(chip.query)}
              className="rounded-full border border-[#E2E8F0] bg-[#F1F5F3] px-3 py-1 text-xs font-bold text-[#0B4B3E] transition-colors hover:bg-[#EAF5F2] disabled:opacity-50 dark:border-[#163830] dark:bg-[#071A16] dark:text-emerald-300 dark:hover:bg-[#14352D]"
            >
              {isUrdu ? `${chip.label} • ${chip.ur}` : chip.label}
            </button>
          ))}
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

      {/* Results Bento */}
      {result && (
        <div className="space-y-4">
          {/* Header with Language Toggle & Listen TTS */}
          <div className="card-apothecary flex flex-col gap-3 rounded-3xl border border-[#E2E8F0] bg-white p-5 dark:border-[#163830] dark:bg-[#0D2620] sm:flex-row sm:items-center sm:justify-between">
            <div>
              <span className="inline-flex items-center gap-1.5 rounded-full bg-[#EAF5F2] px-3 py-1 text-xs font-bold text-[#063B30] dark:bg-[#0F332B] dark:text-emerald-300">
                <Stethoscope className="h-3.5 w-3.5 text-[#10B981]" />
                <span>{isUrdu ? "علامات اور او ٹی سی رہنمائی" : "Clinical Symptom Guidance"}</span>
              </span>
              <h3 className="mt-2 font-editorial text-xl font-bold text-[#0F2922] dark:text-white">
                {result.symptomsSummary}
              </h3>
            </div>

            <div className="flex flex-wrap items-center gap-2.5 print:hidden">
              <div className="inline-flex items-center rounded-full border border-[#E2E8F0] bg-[#F1F5F3] p-0.5 text-xs font-bold dark:border-[#163830] dark:bg-[#071A16]">
                <Languages className="mx-1.5 h-3.5 w-3.5 text-[#475E57]" />
                {[
                  { id: "en", label: "English" },
                  { id: "ur", label: "اردو" },
                ].map((tab) => (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => setStoredLang(tab.id)}
                    className={`rounded-full px-3 py-1 transition-colors ${
                      lang === tab.id
                        ? "bg-[#0B4B3E] text-white dark:bg-[#10B981] dark:text-[#071A16]"
                        : "text-[#475E57] hover:text-[#0F2922] dark:text-emerald-200"
                    }`}
                  >
                    {tab.label}
                  </button>
                ))}
              </div>
              {speakablePayload && <SpeakGuidanceButton scan={speakablePayload} />}
            </div>
          </div>

          {/* 2x2 Clinical Cards */}
          <div className="grid gap-4 md:grid-cols-2">
            {/* Possible Causes */}
            <section className="card-apothecary rounded-3xl border border-[#E2E8F0] bg-white p-5 dark:border-[#163830] dark:bg-[#0D2620]">
              <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-[#047857] dark:text-emerald-400">
                <Stethoscope className="h-4 w-4" />
                <span>{isUrdu ? "ممکنہ عام وجوہات" : "Possible Common Causes"}</span>
              </div>
              <p className="mt-2.5 text-sm leading-relaxed text-[#0F2922] dark:text-emerald-50">
                {isUrdu ? result.possibleCausesUr : result.possibleCausesEn}
              </p>
            </section>

            {/* OTC Guidance */}
            <section className="card-apothecary rounded-3xl border border-[#10B981]/30 bg-[#EAF5F2]/70 p-5 dark:border-[#163830] dark:bg-[#0F332B]">
              <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-[#0B4B3E] dark:text-emerald-300">
                <Pill className="h-4 w-4 text-[#10B981]" />
                <span>
                  {isUrdu ? "محفوظ او ٹی سی رہنمائی (پاکستان)" : "Safe General OTC Options (Pakistan)"}
                </span>
              </div>
              <p className="mt-2.5 text-sm leading-relaxed text-[#063B30] dark:text-emerald-50">
                {isUrdu ? result.otcGuidanceUr : result.otcGuidanceEn}
              </p>
            </section>

            {/* Food & Drug Interaction Hint */}
            <section className="card-apothecary rounded-3xl border border-[#E2E8F0] bg-white p-5 dark:border-[#163830] dark:bg-[#0D2620]">
              <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-[#047857] dark:text-emerald-400">
                <Coffee className="h-4 w-4 text-[#D97706]" />
                <span>
                  {isUrdu
                    ? "غذا اور دوا کا تعامل (Food & Drug Hint)"
                    : "Food & Drug Interaction Hint"}
                </span>
              </div>
              <p className="mt-2.5 text-sm leading-relaxed text-[#0F2922] dark:text-emerald-50">
                {isUrdu ? result.foodAvoidUr : result.foodAvoidEn}
              </p>
            </section>

            {/* Home Care */}
            <section className="card-apothecary rounded-3xl border border-[#E2E8F0] bg-white p-5 dark:border-[#163830] dark:bg-[#0D2620]">
              <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-[#047857] dark:text-emerald-400">
                <Home className="h-4 w-4" />
                <span>{isUrdu ? "گھریلو احتیاط اور آرام" : "Gentle Home Care"}</span>
              </div>
              <p className="mt-2.5 text-sm leading-relaxed text-[#0F2922] dark:text-emerald-50">
                {isUrdu ? result.homeCareUr : result.homeCareEn}
              </p>
            </section>

            {/* Red Flags (Full Width Amber/Red Urgent Warning) */}
            <section className="card-apothecary md:col-span-2 rounded-3xl border-2 border-[#FCD34D] bg-[#FEF3C7] p-5 text-[#78350F] dark:border-amber-700 dark:bg-amber-950/50 dark:text-amber-100">
              <div className="flex items-center gap-2 font-editorial text-base font-bold">
                <AlertTriangle className="h-5 w-5 shrink-0 text-[#D97706] dark:text-amber-400" />
                <span>
                  {isUrdu
                    ? "خطرے کی علامات — کب فوراً ڈاکٹر کے پاس جائیں"
                    : "Urgent Red Flags — When to See a Doctor Immediately"}
                </span>
              </div>
              <p className="mt-2 text-sm leading-relaxed">
                {isUrdu ? result.redFlagsUr : result.redFlagsEn}
              </p>
            </section>
          </div>

          <DisclaimerBanner />
        </div>
      )}
    </div>
  );
}
