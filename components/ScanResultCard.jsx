"use client";

import { useEffect, useState } from "react";
import {
  AlarmClockPlus,
  AlertTriangle,
  BriefcaseMedical,
  Check,
  CheckCircle2,
  Languages,
  Loader2,
  Printer,
  Share2,
  ShieldAlert,
  ShieldCheck,
  Sparkles,
} from "lucide-react";
import DisclaimerBanner from "@/components/DisclaimerBanner";
import PrescriptionResultCard from "@/components/PrescriptionResultCard";
import SpeakGuidanceButton from "@/components/SpeakGuidanceButton";
import { addQuickMedicineReminder } from "@/lib/preferences";
import {
  formatScanDate,
  getAuthenticityBadge,
  getExpiryBadge,
} from "@/lib/scanFormatters";

const EXPIRY_LABELS_UR = {
  safe: "محفوظ",
  expiring_soon: "جلد ختم ہونے والی",
  expired: "میعاد ختم",
  unreadable: "غیر واضح",
};

const AUTH_LABELS_UR = {
  looks_authentic: "پیکنگ درست معلوم ہوتی ہے",
  suspicious: "مشکوک پیکنگ",
  unverified: "تصدیق طلب",
};

export default function ScanResultCard({
  scan,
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
  const [savingCabinet, setSavingCabinet] = useState(false);
  const [savedToCabinet, setSavedToCabinet] = useState(false);
  const [cabinetError, setCabinetError] = useState("");
  const [reminderStatus, setReminderStatus] = useState(""); // "" | "added" | "exists"

  const [interactionResult, setInteractionResult] = useState(null);
  const [checkingInteractions, setCheckingInteractions] = useState(false);
  const [interactionError, setInteractionError] = useState("");

  useEffect(() => {
    if (!scan || scan.scanType === "prescription") {
      return;
    }

    const controller = new AbortController();

    async function checkLocalDuplicateSalts() {
      try {
        const response = await fetch("/api/cabinet/interactions", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          signal: controller.signal,
          body: JSON.stringify({
            medicineName: scan.medicineName || "",
            genericFormula: scan.genericFormula || "",
            familyMember: "All",
            useAi: false,
          }),
        });
        const data = await response.json().catch(() => null);
        if (response.ok && data) {
          setInteractionResult(data);
        }
      } catch {
        // Silent fallback for passive local duplicate-salt check
      }
    }

    checkLocalDuplicateSalts();
    return () => controller.abort();
  }, [scan]);

  if (!scan) return null;

  if (scan.scanType === "prescription" && scan.prescriptionData) {
    return (
      <PrescriptionResultCard
        prescription={scan.prescriptionData}
        imagePreview={scan.imagePreview || ""}
        sourceScanId={scan._id}
        initialLanguage={initialLanguage}
        activeLanguage={activeLanguage}
        onLanguageChange={onLanguageChange}
      />
    );
  }

  const expiryBadge = getExpiryBadge(scan.expiryStatus);
  const authBadge = getAuthenticityBadge(scan.authenticityStatus);
  const confidence = Math.max(
    0,
    Math.min(100, Math.round(Number(scan.confidenceScore ?? 80)))
  );

  async function handleRunAiInteractionCheck() {
    setCheckingInteractions(true);
    setInteractionError("");
    try {
      const response = await fetch("/api/cabinet/interactions", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          medicineName: scan.medicineName || "",
          genericFormula: scan.genericFormula || "",
          familyMember: "All",
          useAi: true,
        }),
      });
      const data = await response.json().catch(() => ({}));
      if (!response.ok) {
        setInteractionError(data.error || "Unable to run interaction check.");
        return;
      }
      setInteractionResult(data);
    } catch {
      setInteractionError("Network error while checking interactions.");
    } finally {
      setCheckingInteractions(false);
    }
  }

  async function handleSaveToCabinet() {
    setSavingCabinet(true);
    setCabinetError("");
    try {
      const response = await fetch("/api/cabinet", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          medicineName: scan.medicineName,
          genericFormula: scan.genericFormula || "",
          expiryDate: scan.expiryDate || "Unreadable",
          expiryStatus: scan.expiryStatus || "unreadable",
          dosageSchedule: scan.dosageGuidanceEnglish || "",
          familyMember,
          notes: scan.authenticityNotes || "",
          sourceScanId: scan._id ? String(scan._id) : null,
        }),
      });
      const data = await response.json().catch(() => ({}));
      if (!response.ok) {
        setCabinetError(data.error || "Could not save to Family Cabinet.");
        return;
      }
      setSavedToCabinet(true);
    } catch {
      setCabinetError("Network error while saving to Family Cabinet.");
    } finally {
      setSavingCabinet(false);
    }
  }

  function handleSetReminder() {
    const res = addQuickMedicineReminder({
      medicineName: scan.medicineName,
      dosage: "1 Tablet",
      timeSlot: "morning",
      mealTiming: "after_meal",
      customTime: "08:00",
    });
    if (res?.duplicate) {
      setReminderStatus("exists");
    } else if (res?.added) {
      setReminderStatus("added");
    }
  }

  function handleShareWhatsApp() {
    const lines = [
      `*DawaCheck AI Safety Verification*`,
      `Medicine: ${scan.medicineName}`,
      scan.genericFormula ? `Active Salt: ${scan.genericFormula}` : null,
      `Expiry: ${scan.expiryDate || "Verify on Strip"} (${expiryBadge.label})`,
      scan.usesEnglish ? `Uses: ${scan.usesEnglish}` : null,
      scan.usesUrdu ? `اردو رہنمائی: ${scan.usesUrdu}` : null,
      `Note: For informational reference only; consult a licensed doctor or pharmacist.`,
    ].filter(Boolean);

    const url = `https://wa.me/?text=${encodeURIComponent(lines.join("\n"))}`;
    window.open(url, "_blank", "noopener,noreferrer");
  }

  function handlePrintCard() {
    window.print();
  }

  const showEnglish = langMode === "en";
  const showUrdu = langMode === "ur";
  const duplicateSalts = interactionResult?.duplicateSalts || [];
  const aiInteractions = interactionResult?.aiInteractions || [];
  const expiryLabel = showUrdu
    ? EXPIRY_LABELS_UR[scan.expiryStatus] || EXPIRY_LABELS_UR.unreadable
    : expiryBadge.label;
  const authLabel = showUrdu
    ? AUTH_LABELS_UR[scan.authenticityStatus] || AUTH_LABELS_UR.unverified
    : authBadge.label;

  return (
    <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm dark:border-slate-800 dark:bg-slate-900">
      {/* Header */}
      <div className="border-b border-slate-100 bg-gradient-to-r from-white to-teal-50/40 p-5 dark:border-slate-800 dark:from-slate-900 dark:to-teal-950/30 sm:p-6">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
          <div className="flex items-start gap-4">
            {scan.imagePreview && (
              // eslint-disable-next-line @next/next/no-img-element
              <img
                src={scan.imagePreview}
                alt={scan.medicineName}
                className="h-20 w-20 shrink-0 rounded-xl border border-slate-200 bg-slate-100 object-cover dark:border-slate-700 dark:bg-slate-800"
              />
            )}
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <span
                  className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-semibold ${expiryBadge.classes}`}
                >
                  <span className={`h-1.5 w-1.5 rounded-full ${expiryBadge.dot}`} />
                  {expiryLabel}
                </span>
                <span
                  className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-semibold ${authBadge.classes}`}
                >
                  {scan.authenticityStatus === "suspicious" ? (
                    <ShieldAlert className="h-3.5 w-3.5" />
                  ) : (
                    <ShieldCheck className="h-3.5 w-3.5" />
                  )}
                  {authLabel}
                </span>
              </div>

              <h2 className="mt-2.5 text-xl font-bold tracking-tight text-slate-900 dark:text-white sm:text-2xl">
                {scan.medicineName}
              </h2>
              {scan.genericFormula && (
                <p className="mt-0.5 text-sm font-medium text-teal-700 dark:text-teal-400">
                  {scan.genericFormula}
                </p>
              )}
              {scan.createdAt && (
                <p className="mt-1 text-xs text-slate-400 dark:text-slate-500">
                  Scanned {formatScanDate(scan.createdAt)}
                </p>
              )}
            </div>
          </div>

          {/* Language Switcher & Voice Read-Aloud */}
          <div className="flex flex-col items-start gap-2.5 sm:items-end print:hidden">
            <div className="inline-flex items-center rounded-xl border border-slate-200 bg-slate-50 p-1 text-xs font-semibold dark:border-slate-700 dark:bg-slate-800">
              <Languages className="mx-2 h-3.5 w-3.5 text-slate-500 dark:text-slate-400" />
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
                      : "text-slate-600 hover:text-slate-900 dark:text-slate-300 dark:hover:text-white"
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>
            <SpeakGuidanceButton scan={scan} />
          </div>
        </div>

        {/* Quick Actions Strip: 1-Tap Set Reminder, Share on WhatsApp, Print Safety Card */}
        <div className="mt-4 flex flex-wrap items-center gap-2 print:hidden">
          <button
            type="button"
            onClick={handleSetReminder}
            className={`inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-bold transition-colors ${
              reminderStatus === "added" || reminderStatus === "exists"
                ? "bg-emerald-600 text-white"
                : "bg-[#062825] text-white hover:bg-teal-900 dark:bg-teal-500 dark:text-slate-950 dark:hover:bg-teal-400"
            }`}
          >
            {reminderStatus === "added" || reminderStatus === "exists" ? (
              <CheckCircle2 className="h-3.5 w-3.5" />
            ) : (
              <AlarmClockPlus className="h-3.5 w-3.5" />
            )}
            <span>
              {reminderStatus === "added"
                ? showUrdu
                  ? "یاددہانی شامل ہو گئی"
                  : "Added to Reminders"
                : reminderStatus === "exists"
                  ? showUrdu
                    ? "پہلے سے محفوظ"
                    : "Already in Reminders"
                  : showUrdu
                    ? "یاددہانی سیٹ کریں"
                    : "Set Reminder"}
            </span>
          </button>

          {reminderStatus && typeof onOpenReminders === "function" && (
            <button
              type="button"
              onClick={onOpenReminders}
              className="rounded-xl border border-teal-300 bg-teal-50 px-3 py-2 text-xs font-semibold text-teal-800 hover:bg-teal-100 dark:border-teal-800 dark:bg-teal-950 dark:text-teal-200"
            >
              {showUrdu ? "یاددہانیاں دیکھیں" : "Open Reminders"}
            </button>
          )}

          <button
            type="button"
            onClick={handleShareWhatsApp}
            className="inline-flex items-center gap-1.5 rounded-xl border border-emerald-300 bg-emerald-50 px-3.5 py-2 text-xs font-bold text-emerald-800 transition-colors hover:bg-emerald-100 dark:border-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-200"
          >
            <Share2 className="h-3.5 w-3.5" />
            <span>{showUrdu ? "واٹس ایپ شیئر" : "Share on WhatsApp"}</span>
          </button>

          <button
            type="button"
            onClick={handlePrintCard}
            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-300 bg-white px-3.5 py-2 text-xs font-bold text-slate-700 transition-colors hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
          >
            <Printer className="h-3.5 w-3.5" />
            <span>{showUrdu ? "پرنٹ سیفٹی کارڈ" : "Print Safety Card"}</span>
          </button>
        </div>

        {/* 2x2 Clinical Bento Metadata Grid */}
        <dl
          dir={showUrdu ? "rtl" : undefined}
          className="mt-5 grid grid-cols-2 gap-3"
        >
          <div className="rounded-xl border border-slate-200/80 bg-white p-3.5 dark:border-slate-800 dark:bg-slate-950/70">
            <dt className="text-[11px] font-medium uppercase tracking-wider text-slate-500 dark:text-slate-400">
              {showUrdu ? "کمپنی" : "Manufacturer"}
            </dt>
            <dd className="mt-1 text-sm font-semibold text-slate-900 dark:text-white">
              {scan.manufacturer || (showUrdu ? "واضح نہیں" : "Not visible")}
            </dd>
          </div>
          <div className="rounded-xl border border-slate-200/80 bg-white p-3.5 dark:border-slate-800 dark:bg-slate-950/70">
            <dt className="text-[11px] font-medium uppercase tracking-wider text-slate-500 dark:text-slate-400">
              {showUrdu ? "بیچ نمبر" : "Batch #"}
            </dt>
            <dd className="mt-1 font-mono text-sm font-semibold text-slate-900 dark:text-white">
              {scan.batchNumber || (showUrdu ? "واضح نہیں" : "Not visible")}
            </dd>
          </div>
          <div className="rounded-xl border border-slate-200/80 bg-white p-3.5 dark:border-slate-800 dark:bg-slate-950/70">
            <dt className="text-[11px] font-medium uppercase tracking-wider text-slate-500 dark:text-slate-400">
              {showUrdu ? "میعادِ استعمال" : "Printed Expiry"}
            </dt>
            <dd className="mt-1 font-mono text-sm font-semibold text-slate-900 dark:text-white">
              {scan.expiryDate || (showUrdu ? "غیر واضح" : "Unreadable")}
            </dd>
          </div>
          <div className="rounded-xl border border-slate-200/80 bg-white p-3.5 dark:border-slate-800 dark:bg-slate-950/70">
            <dt className="flex items-center justify-between text-[11px] font-medium uppercase tracking-wider text-slate-500 dark:text-slate-400">
              <span>{showUrdu ? "اے آئی اعتماد" : "AI Confidence"}</span>
              <span className="font-mono text-slate-800 dark:text-slate-200">
                {confidence}%
              </span>
            </dt>
            <dd className="mt-2">
              <div className="h-2 w-full overflow-hidden rounded-full bg-slate-100 dark:bg-slate-800">
                <div
                  className={`h-full rounded-full transition-all ${
                    confidence >= 75
                      ? "bg-teal-600"
                      : confidence >= 50
                        ? "bg-amber-500"
                        : "bg-red-500"
                  }`}
                  style={{ width: `${confidence}%` }}
                />
              </div>
            </dd>
          </div>
        </dl>

        {scan.authenticityNotes && (
          <div className="mt-4 rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-xs text-slate-700 dark:border-slate-800 dark:bg-slate-950/80 dark:text-slate-300">
            <span className="font-semibold text-slate-900 dark:text-white">
              Packaging Check:{" "}
            </span>
            {scan.authenticityNotes}
          </div>
        )}
      </div>

      {/* Bilingual Body */}
      <div className="space-y-5 p-5 sm:p-6">
        {/* Cabinet Interaction & Duplicate Salt Checker */}
        {(interactionResult?.checkedCount > 0 || duplicateSalts.length > 0) && (
          <div
            className={`rounded-xl border p-4 ${
              duplicateSalts.length > 0 || aiInteractions.length > 0
                ? "border-red-200 bg-red-50/70 dark:border-red-900 dark:bg-red-950/30"
                : "border-slate-200 bg-slate-50/80 dark:border-slate-800 dark:bg-slate-950/60"
            }`}
          >
            <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
              <div className="flex items-center gap-2">
                {duplicateSalts.length > 0 || aiInteractions.length > 0 ? (
                  <ShieldAlert className="h-4 w-4 shrink-0 text-red-600 dark:text-red-400" />
                ) : (
                  <ShieldCheck className="h-4 w-4 shrink-0 text-teal-700 dark:text-teal-400" />
                )}
                <h3 className="text-xs font-bold uppercase tracking-wider text-slate-800 dark:text-slate-200">
                  Family Cabinet Safety Check ({interactionResult.checkedCount}{" "}
                  stored{" "}
                  {interactionResult.checkedCount === 1 ? "medicine" : "medicines"}
                  )
                </h3>
              </div>

              <button
                type="button"
                onClick={handleRunAiInteractionCheck}
                disabled={checkingInteractions}
                className="inline-flex items-center gap-1.5 self-start rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-100 disabled:opacity-60 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700 print:hidden"
              >
                {checkingInteractions ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : (
                  <Sparkles className="h-3.5 w-3.5 text-teal-700 dark:text-teal-400" />
                )}
                <span>
                  {interactionResult?.aiChecked
                    ? "Re-check AI Interactions"
                    : "Check AI Drug Interactions"}
                </span>
              </button>
            </div>

            {interactionError && (
              <p className="mt-2 text-xs text-red-700 dark:text-red-300">
                {interactionError}
              </p>
            )}

            {duplicateSalts.length === 0 &&
              aiInteractions.length === 0 &&
              !interactionResult?.aiChecked && (
                <p className="mt-2 text-xs text-slate-600 dark:text-slate-400">
                  No duplicate active ingredients detected against your Family
                  Cabinet. Tap &ldquo;Check AI Drug Interactions&rdquo; to
                  screen for cross-drug interactions.
                </p>
              )}

            {duplicateSalts.length === 0 &&
              aiInteractions.length === 0 &&
              interactionResult?.aiChecked && (
                <p className="mt-2 text-xs font-medium text-emerald-700 dark:text-emerald-400">
                  No duplicate salts or major drug interactions flagged across
                  your saved cabinet medicines.
                </p>
              )}

            {duplicateSalts.map((dup, idx) => (
              <div
                key={`dup-${idx}`}
                className="mt-3 rounded-lg border border-red-200 bg-white p-3 text-xs dark:border-red-900 dark:bg-slate-900"
              >
                <p className="font-bold text-red-700 dark:text-red-300">
                  Duplicate Salt Warning: {dup.salt}
                </p>
                {showEnglish && (
                  <p className="mt-1 text-slate-700 dark:text-slate-300">
                    {dup.summaryEnglish}
                  </p>
                )}
                {showUrdu && (
                  <p
                    dir="rtl"
                    lang="ur"
                    className="mt-1.5 text-right text-sm leading-relaxed text-slate-900 dark:text-slate-100"
                  >
                    {dup.summaryUrdu}
                  </p>
                )}
              </div>
            ))}

            {aiInteractions.map((entry, idx) => (
              <div
                key={`ai-int-${idx}`}
                className="mt-3 rounded-lg border border-amber-200 bg-white p-3 text-xs dark:border-amber-800 dark:bg-slate-900"
              >
                <p className="font-bold text-amber-900 dark:text-amber-300">
                  Interaction Note: {entry.medicineA} + {entry.medicineB}
                </p>
                {showEnglish && (
                  <p className="mt-1 text-slate-700 dark:text-slate-300">
                    {entry.summaryEnglish}
                  </p>
                )}
                {showUrdu && (
                  <p
                    dir="rtl"
                    lang="ur"
                    className="mt-1.5 text-right text-sm leading-relaxed text-slate-900 dark:text-slate-100"
                  >
                    {entry.summaryUrdu}
                  </p>
                )}
              </div>
            ))}

            {interactionResult?.aiNote && (
              <p className="mt-2 text-[11px] text-slate-500 dark:text-slate-400">
                {interactionResult.aiNote}
              </p>
            )}
          </div>
        )}

        {/* English or Urdu Guidance Card */}
        <div className="grid grid-cols-1 gap-5">
          {showEnglish && (
            <div className="space-y-4 rounded-xl border border-slate-200/90 bg-slate-50/60 p-4 dark:border-slate-800 dark:bg-slate-950/60">
              <div className="flex items-center justify-between border-b border-slate-200 pb-2 dark:border-slate-800">
                <span className="text-xs font-bold uppercase tracking-wider text-teal-700 dark:text-teal-400">
                  English Guidance
                </span>
              </div>

              <div className="grid gap-4 sm:grid-cols-2">
                <div className="rounded-xl border border-slate-200/80 bg-white p-3.5 dark:border-slate-800 dark:bg-slate-900">
                  <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                    Common Uses
                  </h3>
                  <p className="mt-1.5 text-sm leading-relaxed text-slate-800 dark:text-slate-200">
                    {scan.usesEnglish}
                  </p>
                </div>

                <div className="rounded-xl border border-slate-200/80 bg-white p-3.5 dark:border-slate-800 dark:bg-slate-900">
                  <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                    General Dosage Reference
                  </h3>
                  <p className="mt-1.5 text-sm leading-relaxed text-slate-800 dark:text-slate-200">
                    {scan.dosageGuidanceEnglish}
                  </p>
                </div>
              </div>

              {Array.isArray(scan.warningsEnglish) &&
                scan.warningsEnglish.length > 0 && (
                  <div className="rounded-xl border border-amber-200/80 bg-white p-3.5 dark:border-amber-900/60 dark:bg-slate-900">
                    <h3 className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-amber-800 dark:text-amber-300">
                      <AlertTriangle className="h-3.5 w-3.5 text-amber-600 dark:text-amber-400" />
                      Safety Warnings &amp; Side-Effect Cautions
                    </h3>
                    <ul className="mt-1.5 list-disc space-y-1 pl-5 text-sm text-slate-700 dark:text-slate-300">
                      {scan.warningsEnglish.map((warning, idx) => (
                        <li key={idx}>{warning}</li>
                      ))}
                    </ul>
                  </div>
                )}

              <div className="rounded-lg border border-slate-200 bg-white p-3 text-xs text-slate-700 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-300">
                <p className="font-semibold text-slate-900 dark:text-white">
                  Safety Checklist
                </p>
                <p className="mt-1">
                  1. Verify expiry stamp on the physical blister strip. 2. Confirm active salt ({scan.genericFormula || "printed formula"}) against current medicines. 3. Consult a licensed pharmacist if unsure.
                </p>
              </div>
            </div>
          )}

          {showUrdu && (
            <div
              dir="rtl"
              lang="ur"
              className="space-y-4 rounded-xl border border-teal-200/80 bg-teal-50/30 p-4 text-right dark:border-teal-900 dark:bg-teal-950/20"
            >
              <div className="flex items-center justify-between border-b border-teal-200/70 pb-2 dark:border-teal-900">
                <span className="text-sm font-bold text-teal-800 dark:text-teal-300">
                  اردو رہنمائی
                </span>
              </div>

              <div className="grid gap-4 sm:grid-cols-2">
                <div className="rounded-xl border border-teal-200/70 bg-white p-3.5 dark:border-slate-800 dark:bg-slate-900">
                  <h3 className="text-xs font-semibold text-slate-500 dark:text-slate-400">
                    عام استعمال
                  </h3>
                  <p className="mt-1.5 text-base leading-relaxed text-slate-900 dark:text-slate-100">
                    {scan.usesUrdu}
                  </p>
                </div>

                <div className="rounded-xl border border-teal-200/70 bg-white p-3.5 dark:border-slate-800 dark:bg-slate-900">
                  <h3 className="text-xs font-semibold text-slate-500 dark:text-slate-400">
                    خوراک سے متعلق عمومی معلومات
                  </h3>
                  <p className="mt-1.5 text-base leading-relaxed text-slate-900 dark:text-slate-100">
                    {scan.dosageGuidanceUrdu}
                  </p>
                </div>
              </div>

              {Array.isArray(scan.warningsUrdu) && scan.warningsUrdu.length > 0 && (
                <div className="rounded-xl border border-amber-200/80 bg-white p-3.5 dark:border-amber-900/60 dark:bg-slate-900">
                  <h3 className="flex items-center gap-1.5 text-xs font-semibold text-amber-800 dark:text-amber-300">
                    <AlertTriangle className="h-3.5 w-3.5 text-amber-600 dark:text-amber-400" />
                    <span>اہم احتیاطی تدابیر</span>
                  </h3>
                  <ul className="mt-2 list-disc space-y-1.5 pr-5 text-base leading-relaxed text-slate-800 dark:text-slate-200">
                    {scan.warningsUrdu.map((warning, idx) => (
                      <li key={idx}>{warning}</li>
                    ))}
                  </ul>
                </div>
              )}

              <div className="rounded-lg border border-teal-200/80 bg-white p-3 text-sm leading-relaxed text-slate-800 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-200">
                <p className="font-bold text-teal-900 dark:text-teal-300">
                  حفاظتی چیک لسٹ
                </p>
                <p className="mt-1">
                  1۔ پٹی پر درج تاریخِ تنسیخ خود چیک کریں۔ 2۔ فعال فارمولا ({scan.genericFormula || "پٹی پر درج فارمولا"}) اپنی دیگر ادویات سے ملا کر دیکھیں۔ 3۔ شک کی صورت میں مستند فارماسسٹ سے مشورہ کریں۔
                </p>
              </div>
            </div>
          )}
        </div>

        {/* Save to Family Cabinet Action */}
        <div className="flex flex-col gap-3 rounded-xl border border-slate-200 bg-slate-50 p-4 dark:border-slate-800 dark:bg-slate-950 sm:flex-row sm:items-center sm:justify-between print:hidden">
          <div className="flex flex-wrap items-center gap-2.5">
            <label
              htmlFor={`member-${scan._id || "current"}`}
              className="text-xs font-semibold text-slate-700 dark:text-slate-300"
            >
              Assign to:
            </label>
            <select
              id={`member-${scan._id || "current"}`}
              value={familyMember}
              disabled={savingCabinet || savedToCabinet}
              onChange={(e) => setFamilyMember(e.target.value)}
              className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-800 focus:border-teal-600 focus:outline-none dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
            >
              <option value="Self">Self</option>
              <option value="Parents">Parents</option>
              <option value="Children">Children</option>
              <option value="Other">Other</option>
            </select>
            {cabinetError && (
              <span className="text-xs font-medium text-red-600 dark:text-red-400">
                {cabinetError}
              </span>
            )}
          </div>

          <button
            type="button"
            onClick={handleSaveToCabinet}
            disabled={savingCabinet || savedToCabinet}
            className={`inline-flex items-center justify-center gap-2 rounded-xl px-4 py-2.5 text-sm font-semibold transition-colors ${
              savedToCabinet
                ? "bg-emerald-600 text-white"
                : "bg-teal-600 text-white hover:bg-teal-700 disabled:opacity-60"
            }`}
          >
            {savingCabinet ? (
              <>
                <Loader2 className="h-4 w-4 animate-spin" />
                <span>Saving...</span>
              </>
            ) : savedToCabinet ? (
              <>
                <Check className="h-4 w-4" />
                <span>Saved to Family Cabinet</span>
              </>
            ) : (
              <>
                <BriefcaseMedical className="h-4 w-4" />
                <span>Save to Family Cabinet</span>
              </>
            )}
          </button>
        </div>

        <DisclaimerBanner />
      </div>
    </div>
  );
}
