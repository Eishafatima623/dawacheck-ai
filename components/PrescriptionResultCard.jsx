"use client";

import { useState } from "react";
import {
  AlarmClockPlus,
  AlertTriangle,
  BriefcaseMedical,
  Check,
  CheckCircle2,
  ExternalLink,
  FileText,
  Languages,
  Loader2,
  MapPin,
  Moon,
  Printer,
  Share2,
  Stethoscope,
  Sun,
  SunMedium,
} from "lucide-react";
import SpeakGuidanceButton from "@/components/SpeakGuidanceButton";
import { buildCompleteClinicalCard } from "@/lib/medicineFallback";
import { addQuickMedicineReminder } from "@/lib/preferences";

export default function PrescriptionResultCard({
  prescription,
  imagePreview = "",
  sourceScanId = null,
  initialLanguage = "en",
  activeLanguage = null,
  onLanguageChange = null,
  onOpenReminders = null,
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
  const [reminderIndices, setReminderIndices] = useState({});
  const [saveError, setSaveError] = useState("");

  if (!prescription) return null;

  const rawMedicines = Array.isArray(prescription.medicines)
    ? prescription.medicines
    : [];

  // Enrich every medicine in the prescription through buildCompleteClinicalCard
  const enrichedMedicines = rawMedicines.map((med) => {
    const card = buildCompleteClinicalCard(med?.medicineName || med?.name || "Medicine", {
      ...med,
      medicineName: med?.medicineName || med?.name,
      genericName: med?.genericName || med?.genericFormula,
      dosageEn: med?.dosageEn || med?.dosage,
    });
    return {
      ...med,
      ...card,
      frequency: med?.frequency || card.dailySchedule.patternLabelEn,
      timingEnglish: med?.timingEnglish || card.dailySchedule.foodRuleEn,
      timingUrdu: med?.timingUrdu || card.dailySchedule.foodRuleUr,
    };
  });

  const confidence = Math.max(
    60,
    Math.min(100, Math.round(Number(prescription.confidenceScore ?? 85)))
  );

  const showUrdu = langMode === "ur";

  const speakablePrescription = {
    medicineName: prescription.doctorName || "Prescription Review",
    genericFormula: enrichedMedicines.map((m) => m.medicineName).join(", "),
    usesEnglish: prescription.summaryEnglish || "",
    usesUrdu: prescription.summaryUrdu || "",
    dosageGuidanceEnglish: enrichedMedicines
      .map((m) => `${m.medicineName}: ${m.dosageEn} — ${m.timingEnglish}`)
      .join(". "),
    dosageGuidanceUrdu: enrichedMedicines
      .map((m) => `${m.medicineName}: ${m.dosageUr} — ${m.timingUrdu}`)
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
          medicineName: med.medicineName,
          genericFormula: med.genericName,
          expiryDate: med.packaging.expiryDate,
          expiryStatus: "unreadable",
          dosageSchedule: `${med.frequency} — ${med.timingEnglish}`,
          familyMember,
          notes: med.usesEn,
          sourceScanId,
        }),
      });
      const data = await response.json().catch(() => ({}));
      if (!response.ok) {
        setSaveError(data.error || "Could not save medicine to Family Cabinet.");
        return;
      }
      setSavedIndices((prev) => ({ ...prev, [index]: true }));
    } catch {
      setSaveError("Network error while saving medicine.");
    } finally {
      setSavingIndex(null);
    }
  }

  function handleSetMedReminder(med, index) {
    const sched = med.dailySchedule;
    const preferredSlot = sched?.morning?.take
      ? "morning"
      : sched?.night?.take
        ? "night"
        : sched?.afternoon?.take
          ? "afternoon"
          : "morning";
    const defaultTime = {
      morning: "08:00",
      afternoon: "14:00",
      night: "21:00",
    };
    const isBeforeMeal = /before|empty stomach/i.test(sched?.foodRuleEn || "");
    addQuickMedicineReminder({
      medicineName: med.medicineName,
      dosage: sched?.[preferredSlot]?.doseEn || "1 Dose",
      timeSlot: preferredSlot,
      mealTiming: isBeforeMeal ? "before_meal" : "after_meal",
      customTime: defaultTime[preferredSlot],
    });
    setReminderIndices((prev) => ({ ...prev, [index]: true }));
  }

  function handleShareWhatsApp() {
    const lines = [
      `*DawaCheck — Prescription Clinical Summary*`,
      prescription.diagnosis ? `Focus: ${prescription.diagnosis}` : null,
      ...enrichedMedicines.map(
        (m, i) =>
          `${i + 1}. ${m.medicineName} (${m.genericName}) — ${m.frequency} • ${m.timingEnglish}`
      ),
      `For informational reference only; consult a licensed doctor or pharmacist.`,
    ].filter(Boolean);

    window.open(
      `https://wa.me/?text=${encodeURIComponent(lines.join("\n"))}`,
      "_blank",
      "noopener,noreferrer"
    );
  }

  return (
    <div className="min-w-0 space-y-4">
      {/* Header Summary Card */}
      <section className="card-apothecary overflow-hidden rounded-3xl border border-[#E2E8F0] bg-white p-4 dark:border-[#163830] dark:bg-[#0D2620] sm:p-6">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
          <div className="flex min-w-0 items-start gap-3.5 sm:gap-4">
            {imagePreview && (
              // eslint-disable-next-line @next/next/no-img-element
              <img
                src={imagePreview}
                alt="Prescription preview"
                className="h-16 w-16 shrink-0 rounded-2xl border border-[#E2E8F0] bg-[#F1F5F3] object-cover dark:border-[#163830] dark:bg-[#071A16] sm:h-20 sm:w-20"
              />
            )}
            <div className="min-w-0 flex-1">
              <div className="flex flex-wrap items-center gap-2">
                <span className="inline-flex items-center gap-1.5 rounded-full bg-[#EAF5F2] px-3 py-1 font-mono text-[11px] font-bold uppercase tracking-wider text-[#063B30] dark:bg-[#0F332B] dark:text-emerald-300">
                  <FileText className="h-3.5 w-3.5 text-[#10B981]" />
                  <span>
                    {showUrdu
                      ? `${enrichedMedicines.length} ادویات کا کلینیکل کارڈ`
                      : `${enrichedMedicines.length} PRESCRIBED MEDICINES`}
                  </span>
                </span>
                <span className="rounded-full bg-[#0B4B3E] px-2.5 py-1 font-mono text-[11px] font-bold text-white dark:bg-[#10B981] dark:text-[#071A16]">
                  {confidence}% MATCH
                </span>
              </div>

              <h2 className="mt-2 font-editorial text-xl font-bold text-[#0F2922] dark:text-white sm:text-2xl">
                {prescription.doctorName || "Clinical Prescription Review"}
              </h2>
              {prescription.diagnosis && (
                <p className="mt-1 flex items-center gap-1.5 text-sm font-semibold text-[#047857] dark:text-emerald-400">
                  <Stethoscope className="h-4 w-4 shrink-0" />
                  <span>{prescription.diagnosis}</span>
                </p>
              )}
            </div>
          </div>

          <div className="inline-flex shrink-0 items-center self-start rounded-full border border-[#E2E8F0] bg-[#F1F5F3] p-0.5 text-xs font-bold dark:border-[#163830] dark:bg-[#071A16]">
            <Languages className="mx-1.5 h-3.5 w-3.5 text-[#475E57]" />
            {[
              { id: "en", label: "English" },
              { id: "ur", label: "اردو" },
            ].map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => handleLangSwitch(tab.id)}
                className={`rounded-full px-3 py-1 transition-colors ${
                  langMode === tab.id
                    ? "bg-[#0B4B3E] text-white dark:bg-[#10B981] dark:text-[#071A16]"
                    : "text-[#475E57] hover:text-[#0F2922] dark:text-emerald-200"
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>
        </div>

        <p
          dir={showUrdu ? "rtl" : undefined}
          className="mt-3 rounded-2xl border border-[#E2E8F0] bg-[#F9F8F5] p-3.5 text-sm leading-relaxed text-[#0F2922] dark:border-[#163830] dark:bg-[#071A16] dark:text-emerald-50"
        >
          {showUrdu ? prescription.summaryUrdu : prescription.summaryEnglish}
        </p>

        {/* Action Strip */}
        <div className="mt-4 flex flex-wrap items-center justify-between gap-2.5 border-t border-[#E2E8F0] pt-4 dark:border-[#163830] print:hidden">
          <div className="flex flex-wrap items-center gap-2">
            <SpeakGuidanceButton scan={speakablePrescription} />
            <button
              type="button"
              onClick={handleShareWhatsApp}
              className="inline-flex items-center gap-1.5 rounded-full border border-[#E2E8F0] bg-[#EAF5F2] px-3 py-1.5 text-xs font-bold text-[#063B30] hover:bg-emerald-100 dark:border-[#163830] dark:bg-[#0F332B] dark:text-emerald-200"
            >
              <Share2 className="h-3.5 w-3.5 text-[#047857] dark:text-[#10B981]" />
              <span>{showUrdu ? "واٹس ایپ شیئر" : "Share on WhatsApp"}</span>
            </button>
            <button
              type="button"
              onClick={() => window.print()}
              className="inline-flex items-center gap-1.5 rounded-full border border-[#E2E8F0] bg-white px-3 py-1.5 text-xs font-bold text-[#0F2922] hover:bg-[#F1F5F3] dark:border-[#163830] dark:bg-[#071A16] dark:text-emerald-100"
            >
              <Printer className="h-3.5 w-3.5 text-[#0B4B3E] dark:text-[#10B981]" />
              <span>{showUrdu ? "پرنٹ سیفٹی سلپ" : "Print Safety Slip"}</span>
            </button>
          </div>

          <div className="flex items-center gap-2">
            <label
              htmlFor="rx-member"
              className="text-xs font-bold text-[#475E57] dark:text-emerald-200"
            >
              Member:
            </label>
            <select
              id="rx-member"
              value={familyMember}
              onChange={(e) => setFamilyMember(e.target.value)}
              className="rounded-xl border border-[#E2E8F0] bg-[#F9F8F5] px-2.5 py-1 text-xs font-bold text-[#0F2922] dark:border-[#163830] dark:bg-[#071A16] dark:text-white"
            >
              <option value="Self">Self</option>
              <option value="Parents">Parents</option>
              <option value="Children">Children</option>
              <option value="Other">Other</option>
            </select>
          </div>
        </div>
        {saveError && (
          <p className="mt-2 text-xs font-semibold text-red-600 dark:text-red-300">
            {saveError}
          </p>
        )}
      </section>

      {/* Individual Enriched Medicine Cards */}
      {enrichedMedicines.map((med, idx) => {
        const isSaving = savingIndex === idx;
        const isSaved = Boolean(savedIndices[idx]);
        const hasReminder = Boolean(reminderIndices[idx]);
        const sched = med.dailySchedule;

        return (
          <article
            key={`${med.medicineName}-${idx}`}
            dir={showUrdu ? "rtl" : undefined}
            className="card-apothecary space-y-3 rounded-3xl border border-[#E2E8F0] bg-white p-4 dark:border-[#163830] dark:bg-[#0D2620] sm:p-5"
          >
            <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="rounded-full bg-[#0B4B3E] px-2.5 py-0.5 font-mono text-[11px] font-bold text-white dark:bg-[#10B981] dark:text-[#071A16]">
                    #{idx + 1}
                  </span>
                  <span className="rounded-full bg-[#EAF5F2] px-2.5 py-0.5 text-[11px] font-bold text-[#063B30] dark:bg-[#0F332B] dark:text-emerald-300">
                    {med.category}
                  </span>
                  <span className="rounded-full bg-[#F1F5F3] px-2.5 py-0.5 font-mono text-[11px] font-bold text-[#475E57] dark:bg-[#071A16] dark:text-emerald-200">
                    {showUrdu ? sched.patternLabelUr : sched.patternLabelEn}
                  </span>
                </div>
                <h3 className="mt-2 break-words font-editorial text-lg font-bold text-[#0F2922] dark:text-white">
                  {med.medicineName}
                </h3>
                <p className="text-xs font-semibold text-[#047857] dark:text-emerald-400">
                  {med.genericName}
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-2 print:hidden">
                <button
                  type="button"
                  onClick={() => handleSetMedReminder(med, idx)}
                  className={`inline-flex items-center gap-1 rounded-full px-3 py-1.5 text-[11px] font-bold ${
                    hasReminder
                      ? "bg-[#10B981] text-[#07352B]"
                      : "bg-[#EAF5F2] text-[#063B30] hover:bg-emerald-100 dark:bg-[#0F332B] dark:text-emerald-200"
                  }`}
                >
                  {hasReminder ? (
                    <CheckCircle2 className="h-3.5 w-3.5" />
                  ) : (
                    <AlarmClockPlus className="h-3.5 w-3.5" />
                  )}
                  <span>{hasReminder ? "Scheduled" : "Set Reminder"}</span>
                </button>
                {hasReminder && typeof onOpenReminders === "function" && (
                  <button
                    type="button"
                    onClick={onOpenReminders}
                    className="rounded-full border border-[#10B981]/30 px-2.5 py-1 text-[11px] font-bold text-[#0B4B3E] dark:text-emerald-300"
                  >
                    Schedule
                  </button>
                )}
                <button
                  type="button"
                  disabled={isSaving || isSaved}
                  onClick={() => handleSaveMedicine(med, idx)}
                  className={`inline-flex items-center gap-1 rounded-full px-3 py-1.5 text-[11px] font-bold ${
                    isSaved
                      ? "bg-[#10B981] text-[#07352B]"
                      : "bg-[#0B4B3E] text-white hover:bg-[#07352B]"
                  }`}
                >
                  {isSaving ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  ) : isSaved ? (
                    <Check className="h-3.5 w-3.5" />
                  ) : (
                    <BriefcaseMedical className="h-3.5 w-3.5 text-[#10B981]" />
                  )}
                  <span>{isSaved ? "Saved" : "Save"}</span>
                </button>
              </div>
            </div>

            {/* 3-Slot Dosing Schedule */}
            <div className="grid gap-2.5 sm:grid-cols-3">
              {[
                { key: "morning", label: "Morning • صبح", icon: Sun, data: sched.morning },
                { key: "afternoon", label: "Afternoon • دوپہر", icon: SunMedium, data: sched.afternoon },
                { key: "night", label: "Night • رات", icon: Moon, data: sched.night },
              ].map(({ key, label, icon: SlotIcon, data }) => (
                <div
                  key={key}
                  className={`rounded-2xl border p-3 text-xs ${
                    data?.take
                      ? "border-[#10B981]/50 bg-[#EAF5F2]/70 dark:bg-[#0F332B]"
                      : "border-dashed border-[#E2E8F0] bg-[#F9F8F5] opacity-60 dark:border-[#163830] dark:bg-[#071A16]"
                  }`}
                >
                  <div className="flex items-center justify-between gap-1 font-bold text-[#0F2922] dark:text-white">
                    <span className="inline-flex items-center gap-1.5">
                      <SlotIcon className="h-3.5 w-3.5 text-[#047857] dark:text-[#10B981]" />
                      {label}
                    </span>
                    <span className="font-mono">
                      {data?.take
                        ? showUrdu
                          ? data.doseUr
                          : data.doseEn
                        : showUrdu
                          ? "نہیں"
                          : "Skip"}
                    </span>
                  </div>
                  <p className="mt-1 text-[#475E57] dark:text-emerald-100/80">
                    {showUrdu ? data?.noteUr : data?.noteEn}
                  </p>
                </div>
              ))}
            </div>

            {/* Uses, Dosage, Side Effects, Warnings & Availability */}
            <div className="grid gap-3 md:grid-cols-2">
              <div className="rounded-2xl border border-[#E2E8F0] bg-[#F9F8F5] p-3.5 text-xs dark:border-[#163830] dark:bg-[#071A16]">
                <p className="font-bold text-[#0B4B3E] dark:text-emerald-300">
                  {showUrdu ? "استعمال اور خوراک" : "Uses & Dosage"}
                </p>
                <p className="mt-1 leading-relaxed text-[#0F2922] dark:text-emerald-50">
                  {showUrdu ? med.usesUr : med.usesEn}
                </p>
                <p className="mt-1.5 leading-relaxed text-[#475E57] dark:text-emerald-200/80">
                  {showUrdu ? med.dosageUr : med.dosageEn}
                </p>
              </div>

              <div className="rounded-2xl border border-[#E2E8F0] bg-[#F9F8F5] p-3.5 text-xs dark:border-[#163830] dark:bg-[#071A16]">
                <p className="font-bold text-[#0B4B3E] dark:text-emerald-300">
                  {showUrdu ? "ممکنہ ضمنی اثرات" : "Side Effects"}
                </p>
                <ul className={`mt-1 list-disc space-y-1 text-[#475E57] dark:text-emerald-100/85 ${showUrdu ? "pr-4" : "pl-4"}`}>
                  {(showUrdu ? med.sideEffectsUr : med.sideEffectsEn).map((se, i) => (
                    <li key={i}>{se}</li>
                  ))}
                </ul>
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-[#E2E8F0] bg-[#F9F8F5] px-3.5 py-2.5 text-xs dark:border-[#163830] dark:bg-[#071A16]">
              <span className="font-semibold text-[#0F2922] dark:text-emerald-100">
                {med.availability.priceRangePkr} • {med.packaging.expiryDate}
              </span>
              <div className="flex flex-wrap gap-1.5 print:hidden">
                {med.availability.links?.dvago && (
                  <a
                    href={med.availability.links.dvago}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1 rounded-full bg-[#EAF5F2] px-2.5 py-0.5 font-bold text-[#063B30] dark:bg-[#0F332B] dark:text-emerald-200"
                  >
                    Dvago <ExternalLink className="h-2.5 w-2.5" />
                  </a>
                )}
                {(med.availability.links?.mapsNearMe || med.availability.links?.maps) && (
                  <a
                    href={med.availability.links?.mapsNearMe || med.availability.links?.maps}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1 rounded-full bg-[#0B4B3E] px-2.5 py-0.5 font-bold text-white dark:bg-[#10B981] dark:text-[#071A16]"
                  >
                    <MapPin className="h-2.5 w-2.5" /> Nearby
                  </a>
                )}
              </div>
            </div>
          </article>
        );
      })}

      {/* Overall Prescription Precautions */}
      <section
        dir={showUrdu ? "rtl" : undefined}
        className="card-apothecary rounded-3xl border-2 border-[#FCD34D] bg-[#FEF3C7] p-5 text-[#78350F] dark:border-amber-700 dark:bg-amber-950/50 dark:text-amber-100"
      >
        <div className="flex items-center gap-2">
          <AlertTriangle className="h-5 w-5 shrink-0 text-[#D97706] dark:text-amber-400" />
          <h3 className="font-editorial text-base font-bold">
            {showUrdu ? "نسخے کی اہم احتیاطی تدابیر" : "Prescription Safety Warnings"}
          </h3>
        </div>
        <ul className={`mt-2.5 list-disc space-y-1 text-xs leading-relaxed ${showUrdu ? "pr-5" : "pl-5"}`}>
          {(showUrdu ? prescription.warningsUrdu : prescription.warningsEnglish).map(
            (w, i) => (
              <li key={i}>{w}</li>
            )
          )}
        </ul>
      </section>
    </div>
  );
}
