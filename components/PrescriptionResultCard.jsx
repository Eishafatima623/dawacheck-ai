"use client";

import { useState } from "react";
import {
  AlertTriangle,
  BriefcaseMedical,
  Calendar,
  Check,
  Clock,
  FileText,
  Languages,
  Loader2,
  Stethoscope,
} from "lucide-react";
import DisclaimerBanner from "@/components/DisclaimerBanner";
import SpeakGuidanceButton from "@/components/SpeakGuidanceButton";

export default function PrescriptionResultCard({
  prescription,
  imagePreview = "",
  sourceScanId = null,
  initialLanguage = "en",
  activeLanguage = null,
  onLanguageChange = null,
}) {
  const [localLangMode, setLocalLangMode] = useState(
    initialLanguage === "ur" ? "ur" : "en"
  );
  const langMode =
    activeLanguage === "en" || activeLanguage === "ur"
      ? activeLanguage
      : localLangMode;

  function handleLangSwitch(next) {
    setLocalLangMode(next);
    if (typeof onLanguageChange === "function" && (next === "en" || next === "ur")) {
      onLanguageChange(next);
    }
  }
  const [familyMember, setFamilyMember] = useState("Self");
  const [savingIndex, setSavingIndex] = useState(null);
  const [savedIndices, setSavedIndices] = useState({});
  const [saveError, setSaveError] = useState("");

  if (!prescription) return null;

  const medicines = Array.isArray(prescription.medicines)
    ? prescription.medicines
    : [];
  const confidence = Math.max(
    0,
    Math.min(100, Math.round(Number(prescription.confidenceScore ?? 80)))
  );

  const showEnglish = langMode === "en";
  const showUrdu = langMode === "ur";

  const speakablePrescription = {
    medicineName: prescription.doctorName
      ? `Doctor's Prescription (${prescription.doctorName})`
      : "Doctor's Prescription",
    genericFormula: medicines.map((m) => m.name).filter(Boolean).join(", "),
    usesEnglish: prescription.summaryEnglish || "",
    usesUrdu: prescription.summaryUrdu || "",
    dosageGuidanceEnglish: medicines
      .map((m) => `${m.name}: ${m.dosage} — ${m.timingEnglish}`)
      .join(". "),
    dosageGuidanceUrdu: medicines
      .map((m) => `${m.name}: ${m.dosage} — ${m.timingUrdu}`)
      .join("۔ "),
    warningsEnglish: prescription.warningsEnglish || [],
    warningsUrdu: prescription.warningsUrdu || [],
  };

  async function handleSaveMedicine(med, index) {
    setSavingIndex(index);
    setSaveError("");
    try {
      const response = await fetch("/api/cabinet", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          medicineName: med.name,
          genericFormula: med.genericFormula || "",
          expiryDate: "From Rx",
          expiryStatus: "safe",
          dosageSchedule: `${med.dosage || ""} — ${med.timingEnglish || ""}`.trim(),
          familyMember,
          notes: [
            med.duration ? `Duration: ${med.duration}` : "",
            med.notesEnglish || "",
          ]
            .filter(Boolean)
            .join(" | "),
          sourceScanId: sourceScanId ? String(sourceScanId) : null,
        }),
      });
      const data = await response.json().catch(() => ({}));
      if (!response.ok) {
        setSaveError(data.error || "Could not save medicine to cabinet.");
        return;
      }
      setSavedIndices((prev) => ({ ...prev, [index]: true }));
    } catch {
      setSaveError("Network error while saving medicine.");
    } finally {
      setSavingIndex(null);
    }
  }

  return (
    <div className="card-apothecary overflow-hidden rounded-3xl border border-[#E2E8F0] bg-white dark:border-[#163830] dark:bg-[#0D2620]">
      {/* Header */}
      <div className="border-b border-[#E2E8F0] bg-gradient-to-r from-white to-[#EAF5F2]/70 p-5 dark:border-[#163830] dark:from-[#0D2620] dark:to-[#0F332B]/70 sm:p-6">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
          <div className="flex items-start gap-4">
            {imagePreview ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img
                src={imagePreview}
                alt="Prescription preview"
                className="h-20 w-20 shrink-0 rounded-xl border border-slate-200 object-cover bg-slate-100"
              />
            ) : (
              <div className="flex h-16 w-16 shrink-0 items-center justify-center rounded-xl bg-teal-50 text-teal-700">
                <FileText className="h-7 w-7" />
              </div>
            )}

            <div>
              <span className="inline-flex items-center gap-1.5 rounded-full bg-[#EAF5F2] px-3 py-1 text-xs font-bold text-[#063B30] ring-1 ring-[#10B981]/30 dark:bg-[#0F332B] dark:text-emerald-300">
                <Stethoscope className="h-3.5 w-3.5 text-[#10B981]" />
                Doctor&apos;s Prescription (نسخہ)
              </span>
              <h2 className="mt-2 font-editorial text-xl font-bold tracking-tight text-[#0F2922] dark:text-white sm:text-2xl">
                Extracted Medication Schedule
              </h2>
              <div className="mt-1 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-slate-600 dark:text-slate-400">
                {prescription.doctorName && (
                  <span>
                    Doctor:{" "}
                    <strong className="text-slate-800 dark:text-slate-200">
                      {prescription.doctorName}
                    </strong>
                  </span>
                )}
                {prescription.prescriptionDate && (
                  <span className="inline-flex items-center gap-1">
                    <Calendar className="h-3.5 w-3.5 text-slate-400" />
                    {prescription.prescriptionDate}
                  </span>
                )}
                {prescription.diagnosis && (
                  <span>
                    Dx:{" "}
                    <strong className="text-slate-800 dark:text-slate-200">
                      {prescription.diagnosis}
                    </strong>
                  </span>
                )}
                <span>Confidence: {confidence}%</span>
              </div>
            </div>
          </div>

          <div className="flex flex-col items-start gap-2.5 sm:items-end">
            <div className="inline-flex items-center self-start rounded-xl border border-slate-200 bg-slate-50 p-1 text-xs font-semibold sm:self-end">
              <Languages className="mx-2 h-3.5 w-3.5 text-slate-500" />
              {[
                { id: "en", label: "English" },
                { id: "ur", label: "اردو" },
              ].map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => handleLangSwitch(tab.id)}
                  className={`rounded-lg px-3 py-1.5 transition-colors ${
                    langMode === tab.id
                      ? "bg-teal-600 text-white shadow-xs"
                      : "text-slate-600 hover:text-slate-900"
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>
            <SpeakGuidanceButton scan={speakablePrescription} />
          </div>
        </div>

        {/* Summary */}
        <div
          className={`mt-4 grid gap-3 ${
            langMode === "both" ? "md:grid-cols-2" : "grid-cols-1"
          }`}
        >
          {showEnglish && prescription.summaryEnglish && (
            <div className="rounded-xl border border-slate-200 bg-white p-3.5 text-sm text-slate-700 dark:border-slate-800 dark:bg-slate-950 dark:text-slate-200">
              {prescription.summaryEnglish}
            </div>
          )}
          {showUrdu && prescription.summaryUrdu && (
            <div
              dir="rtl"
              lang="ur"
              className="rounded-xl border border-teal-200 bg-teal-50/40 p-3.5 text-right text-base leading-relaxed text-slate-900 dark:border-teal-900 dark:bg-teal-950/30 dark:text-slate-100"
            >
              {prescription.summaryUrdu}
            </div>
          )}
        </div>
      </div>

      {/* Prescribed Medicines List */}
      <div className="p-5 sm:p-6 space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h3 className="text-sm font-bold uppercase tracking-wider text-slate-600">
            Prescribed Medicines ({medicines.length})
          </h3>
          <div className="flex items-center gap-2 text-xs">
            <label
              htmlFor="rx-member"
              className="font-semibold text-slate-700"
            >
              Save to member:
            </label>
            <select
              id="rx-member"
              value={familyMember}
              onChange={(e) => setFamilyMember(e.target.value)}
              className="rounded-lg border border-slate-300 bg-white px-2.5 py-1 font-medium text-slate-800"
            >
              <option value="Self">Self</option>
              <option value="Parents">Parents</option>
              <option value="Children">Children</option>
              <option value="Other">Other</option>
            </select>
          </div>
        </div>

        {saveError && (
          <p className="text-xs font-medium text-red-600">{saveError}</p>
        )}

        {medicines.length === 0 ? (
          <div
            dir={showUrdu ? "rtl" : undefined}
            className="rounded-2xl border border-[#FCD34D] bg-[#FEF3C7] p-5 text-sm text-[#78350F] dark:border-amber-800 dark:bg-amber-950/40 dark:text-amber-200"
          >
            <p className="font-bold">
              {showUrdu
                ? "تصویر سے ادویات کی تحریر واضح نہیں پڑھی جا سکی"
                : "Handwriting was not clearly legible from this photo"}
            </p>
            <p className="mt-1 text-xs leading-relaxed">
              {showUrdu
                ? "فوری انگریزی و اردو رہنمائی کے لیے اوپر 'Scan Another Prescription' دبا کر نیچے دیے گئے سرچ باکس میں دوا کا نام لکھیں۔"
                : "Tap 'Scan Another Prescription' above and type the medicine name(s) in the Quick Text Lookup bar for instant Pakistani drug uses, schedules, and precautions."}
            </p>
          </div>
        ) : (
          <div className="space-y-3">
            {medicines.map((med, idx) => {
              const isSaving = savingIndex === idx;
              const isSaved = Boolean(savedIndices[idx]);

              return (
                <div
                  key={`${med.name}-${idx}`}
                  className="rounded-xl border border-slate-200 bg-slate-50/60 p-4"
                >
                  <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
                    <div>
                      <h4 className="text-base font-bold text-slate-900">
                        {idx + 1}. {med.name}
                      </h4>
                      {med.genericFormula && (
                        <p className="text-xs font-medium text-teal-700">
                          {med.genericFormula}
                        </p>
                      )}
                      <div className="mt-2 flex flex-wrap items-center gap-2 text-xs">
                        <span className="rounded-md bg-white px-2.5 py-1 font-semibold text-slate-800 ring-1 ring-slate-200">
                          Dose: {med.dosage}
                        </span>
                        <span className="inline-flex items-center gap-1 rounded-md bg-white px-2.5 py-1 font-medium text-slate-700 ring-1 ring-slate-200">
                          <Clock className="h-3.5 w-3.5 text-teal-600" />
                          Duration: {med.duration}
                        </span>
                      </div>
                    </div>

                    <button
                      type="button"
                      onClick={() => handleSaveMedicine(med, idx)}
                      disabled={isSaving || isSaved}
                      className={`inline-flex shrink-0 items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors ${
                        isSaved
                          ? "bg-emerald-600 text-white"
                          : "bg-teal-600 text-white hover:bg-teal-700 disabled:opacity-60"
                      }`}
                    >
                      {isSaving ? (
                        <Loader2 className="h-3.5 w-3.5 animate-spin" />
                      ) : isSaved ? (
                        <Check className="h-3.5 w-3.5" />
                      ) : (
                        <BriefcaseMedical className="h-3.5 w-3.5" />
                      )}
                      <span>{isSaved ? "Saved" : "Save to Cabinet"}</span>
                    </button>
                  </div>

                  <div
                    className={`mt-3 grid gap-3 ${
                      langMode === "both" ? "md:grid-cols-2" : "grid-cols-1"
                    }`}
                  >
                    {showEnglish && (
                      <div className="rounded-lg bg-white p-3 text-xs text-slate-700 ring-1 ring-slate-200/70">
                        <p className="font-semibold text-slate-900">
                          Schedule: {med.timingEnglish}
                        </p>
                        {med.notesEnglish && (
                          <p className="mt-1 text-slate-600">{med.notesEnglish}</p>
                        )}
                      </div>
                    )}
                    {showUrdu && (
                      <div
                        dir="rtl"
                        lang="ur"
                        className="rounded-lg bg-teal-50/40 p-3 text-right text-sm leading-7 text-slate-900 ring-1 ring-teal-200/70"
                      >
                        <p className="font-semibold">
                          اوقات کار: {med.timingUrdu}
                        </p>
                        {med.notesUrdu && (
                          <p className="mt-1 text-slate-700">{med.notesUrdu}</p>
                        )}
                      </div>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )}

        {/* Warnings */}
        {((showEnglish && prescription.warningsEnglish?.length > 0) ||
          (showUrdu && prescription.warningsUrdu?.length > 0)) && (
          <div
            className={`grid gap-4 ${
              langMode === "both" ? "md:grid-cols-2" : "grid-cols-1"
            }`}
          >
            {showEnglish && prescription.warningsEnglish?.length > 0 && (
              <div className="rounded-xl border border-amber-200 bg-amber-50/60 p-4">
                <h4 className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-amber-900">
                  <AlertTriangle className="h-3.5 w-3.5 text-amber-600" />
                  Important Rx Cautions
                </h4>
                <ul className="mt-2 list-disc space-y-1 pl-5 text-xs text-amber-950">
                  {prescription.warningsEnglish.map((w, i) => (
                    <li key={i}>{w}</li>
                  ))}
                </ul>
              </div>
            )}
            {showUrdu && prescription.warningsUrdu?.length > 0 && (
              <div
                dir="rtl"
                lang="ur"
                className="rounded-xl border border-amber-200 bg-amber-50/60 p-4 text-right"
              >
                <h4 className="flex items-center gap-1.5 text-xs font-bold text-amber-900">
                  <AlertTriangle className="h-3.5 w-3.5 text-amber-600" />
                  <span>اہم احتیاطی تدابیر</span>
                </h4>
                <ul className="mt-2 list-disc space-y-1 pr-5 text-sm leading-7 text-amber-950">
                  {prescription.warningsUrdu.map((w, i) => (
                    <li key={i}>{w}</li>
                  ))}
                </ul>
              </div>
            )}
          </div>
        )}

        <DisclaimerBanner />
      </div>
    </div>
  );
}
