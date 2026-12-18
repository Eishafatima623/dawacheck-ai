"use client";

import { useState } from "react";
import {
  AlertCircle,
  AlertTriangle,
  CheckCircle2,
  Loader2,
  Plus,
  ShieldAlert,
  ShieldCheck,
  Sparkles,
  Trash2,
} from "lucide-react";
import { useDawaLanguage } from "@/lib/preferences";

const SAMPLE_PAIRS = [
  { label: "Diabetrol + Panadol", meds: ["Diabetrol", "Panadol"] },
  { label: "Brufen + Augmentin", meds: ["Brufen", "Augmentin"] },
  { label: "Panadol + Ponstan", meds: ["Panadol", "Ponstan"] },
  { label: "Risek + Clopidogrel", meds: ["Risek", "Clopidogrel"] },
];

function getSeverityBadge(severity, isUrdu) {
  if (severity === "High Risk / Avoid") {
    return {
      label: isUrdu ? "زیادہ خطرہ / پرہیز کریں" : "High Risk / Avoid",
      boxClasses:
        "border-red-300 bg-red-50/90 text-red-950 dark:border-red-800 dark:bg-red-950/50 dark:text-red-100",
      pillClasses:
        "bg-red-600 text-white",
      icon: ShieldAlert,
    };
  }
  if (severity === "Moderate Caution") {
    return {
      label: isUrdu ? "درمیانی احتیاط" : "Moderate Caution",
      boxClasses:
        "border-amber-300 bg-amber-50/90 text-amber-950 dark:border-amber-800 dark:bg-amber-950/50 dark:text-amber-100",
      pillClasses:
        "bg-amber-500 text-slate-950",
      icon: AlertTriangle,
    };
  }
  return {
    label: isUrdu ? "محفوظ (Safe)" : "Safe",
    boxClasses:
      "border-emerald-300 bg-emerald-50/90 text-emerald-950 dark:border-emerald-800 dark:bg-emerald-950/50 dark:text-emerald-100",
    pillClasses:
      "bg-emerald-600 text-white",
    icon: ShieldCheck,
  };
}

export default function InteractionChecker({ activeLanguage = null }) {
  const [storedLang] = useDawaLanguage("en");
  const lang = activeLanguage === "ur" || activeLanguage === "en" ? activeLanguage : storedLang;
  const isUrdu = lang === "ur";

  const [medicines, setMedicines] = useState(["", ""]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [result, setResult] = useState(null);

  function handleMedicineChange(idx, value) {
    setMedicines((prev) => prev.map((item, i) => (i === idx ? value : item)));
  }

  function handleAddField() {
    if (medicines.length >= 4) return;
    setMedicines((prev) => [...prev, ""]);
  }

  function handleRemoveField(idx) {
    if (medicines.length <= 2) return;
    setMedicines((prev) => prev.filter((_, i) => i !== idx));
  }

  async function runCheck(inputList) {
    const cleaned = inputList.map((m) => m.trim()).filter(Boolean);
    if (cleaned.length < 2) {
      setError(
        isUrdu
          ? "براہ کرم کم از کم 2 ادویات کے نام درج کریں۔"
          : "Please enter at least 2 medicine names to compare."
      );
      return;
    }

    setError("");
    setLoading(true);
    try {
      const response = await fetch("/api/interactions", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ medicines: cleaned }),
      });
      const data = await response.json().catch(() => ({}));
      if (!response.ok) {
        setError(data.error || "Unable to screen interactions right now.");
        return;
      }
      setResult(data);
    } catch {
      setError("Network error while checking drug interactions.");
    } finally {
      setLoading(false);
    }
  }

  function handleSubmit(event) {
    event.preventDefault();
    runCheck(medicines);
  }

  function handleSamplePair(pairMeds) {
    setMedicines(pairMeds);
    runCheck(pairMeds);
  }

  const severityMeta = result
    ? getSeverityBadge(result.overallSeverity, isUrdu)
    : null;
  const SeverityIcon = severityMeta?.icon || ShieldCheck;

  return (
    <div dir={isUrdu ? "rtl" : undefined} className="space-y-5">
      <div className="card-apothecary rounded-2xl border border-[#E2E8F0] bg-white p-5 dark:border-[#163830] dark:bg-[#0D2620]">
        <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h2 className="font-editorial text-xl font-bold text-[#0F2922] dark:text-white">
              {isUrdu
                ? "ملٹی میڈیسن تعامل چیکر (Drug Interactions)"
                : "Multi-Medicine Drug Interaction Checker"}
            </h2>
            <p className="mt-0.5 text-xs leading-relaxed text-[#475E57] dark:text-emerald-200/75">
              {isUrdu
                ? "ایک ساتھ لی جانے والی 2 سے 4 ادویات میں خطرناک تعامل اور یکساں فارمولے کی جانچ کریں۔"
                : "Compare 2 to 4 medicines simultaneously for duplicate active salts and clinically significant drug interactions."}
            </p>
          </div>
        </div>

        {/* 1-Tap Sample Pairs */}
        <div className="mt-4 flex flex-wrap items-center gap-2">
          <span className="text-xs font-semibold text-slate-500 dark:text-slate-400">
            {isUrdu ? "فوری مثالیں:" : "Quick sample pairs:"}
          </span>
          {SAMPLE_PAIRS.map((sample) => (
            <button
              key={sample.label}
              type="button"
              disabled={loading}
              onClick={() => handleSamplePair(sample.meds)}
              className="rounded-full border border-teal-200 bg-teal-50/80 px-3 py-1 text-xs font-semibold text-teal-800 transition-colors hover:bg-teal-100 disabled:opacity-50 dark:border-teal-800 dark:bg-teal-950/60 dark:text-teal-200 dark:hover:bg-teal-900"
            >
              {sample.label}
            </button>
          ))}
        </div>

        {/* 2-4 Medicine Inputs */}
        <form onSubmit={handleSubmit} className="mt-4 space-y-3">
          <div className="grid gap-3 sm:grid-cols-2">
            {medicines.map((med, idx) => (
              <div key={idx} className="flex items-center gap-2">
                <input
                  type="text"
                  value={med}
                  disabled={loading}
                  onChange={(e) => handleMedicineChange(idx, e.target.value)}
                  placeholder={
                    isUrdu
                      ? `دوا نمبر ${idx + 1} (مثلاً Panadol)`
                      : `Medicine ${idx + 1} (e.g., ${
                          idx === 0
                            ? "Risek 40mg"
                            : idx === 1
                              ? "Clopidogrel"
                              : "Panadol"
                        })`
                  }
                  className="w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 focus:border-teal-600 focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-white"
                />
                {medicines.length > 2 && (
                  <button
                    type="button"
                    onClick={() => handleRemoveField(idx)}
                    aria-label={`Remove medicine ${idx + 1}`}
                    className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-slate-200 text-slate-500 hover:bg-slate-100 dark:border-slate-700 dark:text-slate-400 dark:hover:bg-slate-800"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                )}
              </div>
            ))}
          </div>

          <div className="flex flex-wrap items-center gap-3 pt-1">
            {medicines.length < 4 && (
              <button
                type="button"
                disabled={loading}
                onClick={handleAddField}
                className="inline-flex items-center gap-1.5 rounded-xl border border-slate-300 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
              >
                <Plus className="h-3.5 w-3.5" />
                <span>{isUrdu ? "مزید دوا شامل کریں" : "Add Medicine (Max 4)"}</span>
              </button>
            )}

            <button
              type="submit"
              disabled={loading}
              className="inline-flex items-center gap-2 rounded-xl bg-teal-600 px-5 py-2.5 text-sm font-semibold text-white shadow-xs transition-colors hover:bg-teal-700 disabled:opacity-60"
            >
              {loading ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" />
                  <span>{isUrdu ? "تجزیہ جاری ہے..." : "Checking Interactions..."}</span>
                </>
              ) : (
                <>
                  <Sparkles className="h-4 w-4" />
                  <span>{isUrdu ? "تعامل چیک کریں" : "Check Interactions"}</span>
                </>
              )}
            </button>
          </div>
        </form>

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
      {result && severityMeta && (
        <div className="space-y-4">
          <div className={`rounded-2xl border p-5 shadow-xs ${severityMeta.boxClasses}`}>
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-2.5">
                <SeverityIcon className="h-5 w-5 shrink-0" />
                <h3 className="text-base font-bold">
                  {isUrdu ? "مجموعی حفاظتی نتیجہ" : "Overall Clinical Risk"}
                </h3>
              </div>
              <span
                className={`inline-flex items-center rounded-full px-3.5 py-1 text-xs font-bold ${severityMeta.pillClasses}`}
              >
                {severityMeta.label}
              </span>
            </div>

            <p
              dir={isUrdu ? "rtl" : undefined}
              lang={isUrdu ? "ur" : "en"}
              className="mt-3 text-sm leading-relaxed"
            >
              {isUrdu ? result.summaryUrdu : result.summaryEnglish}
            </p>
          </div>

          {Array.isArray(result.duplicateSalts) && result.duplicateSalts.length > 0 && (
            <div className="rounded-2xl border border-red-300 bg-red-50 p-4 dark:border-red-800 dark:bg-red-950/40">
              <h4 className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-red-800 dark:text-red-200">
                <ShieldAlert className="h-4 w-4" />
                <span>
                  {isUrdu ? "یکساں فعال فارمولا کی تنبیہ" : "Duplicate Active Salt Alert"}
                </span>
              </h4>
              <div className="mt-2.5 space-y-2">
                {result.duplicateSalts.map((dup, idx) => (
                  <div
                    key={idx}
                    className="rounded-xl border border-red-200 bg-white p-3 text-xs dark:border-red-900 dark:bg-slate-900"
                  >
                    <p className="font-bold text-red-700 dark:text-red-300">
                      {dup.salt}: {dup.medicineA} + {dup.medicineB}
                    </p>
                    <p className="mt-1 leading-relaxed text-slate-700 dark:text-slate-300">
                      {isUrdu ? dup.summaryUrdu : dup.summaryEnglish}
                    </p>
                  </div>
                ))}
              </div>
            </div>
          )}

          {Array.isArray(result.pairs) && result.pairs.length > 0 && (
            <div className="grid gap-3 md:grid-cols-2">
              {result.pairs.map((pair, idx) => {
                const pairMeta = getSeverityBadge(pair.severity, isUrdu);
                return (
                  <div
                    key={idx}
                    className="rounded-2xl border border-slate-200 bg-white p-4 shadow-xs dark:border-slate-800 dark:bg-slate-900"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <p className="text-sm font-bold text-slate-900 dark:text-white">
                        {pair.medicineA} + {pair.medicineB}
                      </p>
                      <span
                        className={`shrink-0 rounded-full px-2.5 py-0.5 text-[11px] font-bold ${pairMeta.pillClasses}`}
                      >
                        {pairMeta.label}
                      </span>
                    </div>
                    <p
                      dir={isUrdu ? "rtl" : undefined}
                      lang={isUrdu ? "ur" : "en"}
                      className="mt-2 text-xs leading-relaxed text-slate-700 dark:text-slate-300 sm:text-sm"
                    >
                      {isUrdu ? pair.summaryUrdu : pair.summaryEnglish}
                    </p>
                  </div>
                );
              })}
            </div>
          )}

          <p className="flex items-center gap-1.5 text-xs text-slate-500 dark:text-slate-400">
            <CheckCircle2 className="h-3.5 w-3.5 text-teal-600 dark:text-teal-400" />
            <span>{result.disclaimer}</span>
          </p>
        </div>
      )}
    </div>
  );
}
