"use client";

import { useEffect, useState } from "react";
import {
  AlarmClockPlus,
  AlertTriangle,
  BriefcaseMedical,
  Check,
  CheckCircle2,
  ExternalLink,
  Languages,
  Loader2,
  MapPin,
  Moon,
  Pencil,
  Printer,
  ScanLine,
  Share2,
  ShieldAlert,
  ShieldCheck,
  Sparkles,
  Sun,
  SunMedium,
} from "lucide-react";
import SpeakGuidanceButton from "@/components/SpeakGuidanceButton";
import {
  buildCompleteClinicalCard,
  normalizeMedicineName,
} from "@/lib/medicineFallback";
import { addQuickMedicineReminder } from "@/lib/preferences";
import {
  formatScanDate,
  getExpiryBadge,
} from "@/lib/scanFormatters";

const EXPIRY_LABELS_UR = {
  safe: "محفوظ",
  expiring_soon: "جلد ختم ہونے والی",
  expired: "میعاد ختم",
  unreadable: "فوائل پر دیکھیں",
};

function RadialConfidenceGauge({ confidence, caption = "DRAP Reference" }) {
  const radius = 24;
  const circumference = 2 * Math.PI * radius;
  const strokeDashoffset =
    circumference - (confidence / 100) * circumference;

  const isModerate = confidence < 70;

  return (
    <div
      className={`flex flex-col items-center rounded-2xl border px-3.5 py-2.5 ${isModerate
        ? "border-[#FCD34D] bg-[#FEF3C7] dark:border-amber-700 dark:bg-amber-950/50"
        : "border-[#10B981]/25 bg-[#EAF5F2] dark:border-[#163830] dark:bg-[#0F332B]"
        }`}
    >
      <div className="relative flex h-14 w-14 items-center justify-center">
        <svg className="h-14 w-14 -rotate-90" viewBox="0 0 60 60" aria-hidden="true">
          <circle
            cx="30"
            cy="30"
            r={radius}
            fill="none"
            stroke="currentColor"
            strokeWidth="5"
            className={
              isModerate
                ? "text-amber-900/15 dark:text-amber-950"
                : "text-[#0B4B3E]/15 dark:text-emerald-950"
            }
          />
          <circle
            cx="30"
            cy="30"
            r={radius}
            fill="none"
            stroke={isModerate ? "#D97706" : "#10B981"}
            strokeWidth="5"
            strokeLinecap="round"
            strokeDasharray={circumference}
            strokeDashoffset={strokeDashoffset}
          />
        </svg>
        <span
          className={`absolute font-mono text-xs font-bold ${isModerate
            ? "text-[#78350F] dark:text-amber-200"
            : "text-[#0B4B3E] dark:text-emerald-300"
            }`}
        >
          {confidence}%
        </span>
      </div>
      <span
        className={`mt-1 font-mono text-[10px] font-bold uppercase tracking-wider ${isModerate
          ? "text-[#78350F] dark:text-amber-300"
          : "text-[#047857] dark:text-emerald-400"
          }`}
      >
        {caption}
      </span>
    </div>
  );
}

export default function ScanResultCard({
  scan,
  thumbnailFallback = "",
  initialLanguage = "en",
  activeLanguage = null,
  onLanguageChange = null,
  onOpenReminders = null,
  onScanUpdated = null,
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

  const [overrideScan, setOverrideScan] = useState(null);
  const [thumbFailed, setThumbFailed] = useState(false);
  const activeScan = overrideScan || scan;
  const resolvedThumbnail =
    !thumbFailed && (activeScan?.imagePreview || thumbnailFallback || "");

  const [editOpen, setEditOpen] = useState(false);
  const [editedName, setEditedName] = useState(() =>
    normalizeMedicineName(scan?.medicineName || "")
  );
  const [confirmingName, setConfirmingName] = useState(false);
  const [confirmError, setConfirmError] = useState("");
  const [manuallyConfirmed, setManuallyConfirmed] = useState(false);

  const [familyMember, setFamilyMember] = useState("Self");
  const [savingCabinet, setSavingCabinet] = useState(false);
  const [savedToCabinet, setSavedToCabinet] = useState(false);
  const [cabinetError, setCabinetError] = useState("");
  const [reminderStatus, setReminderStatus] = useState("");

  const [interactionResult, setInteractionResult] = useState(null);
  const [checkingInteractions, setCheckingInteractions] = useState(false);
  const [interactionError, setInteractionError] = useState("");

  useEffect(() => {
    if (!activeScan) {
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
            medicineName: activeScan.medicineName || "",
            genericFormula: activeScan.genericFormula || activeScan.genericName || "",
            familyMember: "All",
            useAi: false,
          }),
        });
        const data = await response.json().catch(() => null);
        if (response.ok && data) {
          setInteractionResult(data);
        }
      } catch {
        // Silent passive check
      }
    }

    checkLocalDuplicateSalts();
    return () => controller.abort();
  }, [activeScan]);

  if (!activeScan) return null;

  // Always normalize and guarantee complete clinical card (zero empty fields or dead-end strings)
  const card = buildCompleteClinicalCard(
    activeScan.medicineName || activeScan.brandName || "Medicine Strip",
    activeScan
  );

  const expiryBadge = getExpiryBadge(card.expiryStatus);
  const confidence = manuallyConfirmed
    ? 100
    : Math.max(0, Math.min(100, Math.round(Number(card.confidenceScore ?? 84))));

  const showUrdu = langMode === "ur";
  const duplicateSalts = interactionResult?.duplicateSalts || [];
  const aiInteractions = interactionResult?.aiInteractions || [];

  async function handleConfirmMedicineName(event) {
    event.preventDefault();
    const clean = normalizeMedicineName(editedName);
    if (clean.length < 2 || confirmingName) {
      setConfirmError("Enter at least 2 characters.");
      return;
    }

    setConfirmError("");
    setConfirmingName(true);
    try {
      const response = await fetch("/api/scan", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          scanMode: "strip",
          medicineName: clean,
        }),
      });
      const data = await response.json().catch(() => ({}));
      if (!response.ok || !data?.scan) {
        setConfirmError(data?.error || "Unable to verify entered medicine name.");
        return;
      }

      const mergedScan = {
        ...data.scan,
        imagePreview: activeScan.imagePreview || data.scan.imagePreview || "",
        expiryDate:
          activeScan.expiryDate &&
            activeScan.expiryDate !== "Check foil print" &&
            activeScan.expiryDate !== "Unreadable"
            ? activeScan.expiryDate
            : data.scan.expiryDate,
        expiryStatus:
          activeScan.expiryStatus && activeScan.expiryStatus !== "unreadable"
            ? activeScan.expiryStatus
            : data.scan.expiryStatus,
        confidenceScore: 100,
        authenticityStatus: "looks_authentic",
      };

      setOverrideScan(mergedScan);
      setManuallyConfirmed(true);
      setEditOpen(false);
      setEditedName(mergedScan.medicineName);
      if (typeof onScanUpdated === "function") {
        onScanUpdated(mergedScan);
      }
    } catch {
      setConfirmError("Network error while confirming medicine name.");
    } finally {
      setConfirmingName(false);
    }
  }

  async function handleRunAiInteractionCheck() {
    setCheckingInteractions(true);
    setInteractionError("");
    try {
      const response = await fetch("/api/cabinet/interactions", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          medicineName: card.medicineName,
          genericFormula: card.genericName,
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
          medicineName: card.medicineName,
          genericFormula: card.genericName,
          expiryDate: card.expiryDate || "Check foil print",
          expiryStatus: card.expiryStatus || "unreadable",
          dosageSchedule: card.dosageEn,
          familyMember,
          notes: card.authenticityNotes,
          sourceScanId: activeScan._id ? String(activeScan._id) : null,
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
    const schedule = card.dailySchedule;
    const preferredSlot = schedule?.morning?.take
      ? "morning"
      : schedule?.night?.take
        ? "night"
        : schedule?.afternoon?.take
          ? "afternoon"
          : "morning";
    const defaultTimeBySlot = {
      morning: "08:00",
      afternoon: "14:00",
      night: "21:00",
    };
    const isBeforeMeal = /before|empty stomach/i.test(schedule?.foodRuleEn || "");
    const preferredDose =
      schedule?.[preferredSlot]?.dose && schedule[preferredSlot].dose !== "Skip"
        ? schedule[preferredSlot].dose
        : "1 Tablet";

    const res = addQuickMedicineReminder({
      medicineName: card.medicineName,
      dosage: preferredDose,
      timeSlot: preferredSlot,
      mealTiming: isBeforeMeal ? "before_meal" : "after_meal",
      customTime: defaultTimeBySlot[preferredSlot],
    });
    if (res?.duplicate) {
      setReminderStatus("exists");
    } else if (res?.added) {
      setReminderStatus("added");
    }
  }

  function handleShareWhatsApp() {
    const lines = [
      `*DawaCheck — AI Clinical Pharmacy Guard*`,
      `Medicine: ${card.medicineName}`,
      `Active Salt: ${card.genericName}`,
      `Class: ${card.category}`,
      `Expiry: ${card.expiryDate}`,
      `Uses: ${card.usesEn}`,
      `اردو رہنمائی: ${card.usesUr}`,
      `For informational reference only; consult a licensed doctor or pharmacist.`,
    ].filter(Boolean);

    window.open(
      `https://wa.me/?text=${encodeURIComponent(lines.join("\n"))}`,
      "_blank",
      "noopener,noreferrer"
    );
  }

  const isSuspicious = card.authenticityStatus === "suspicious";
  const primaryStatusBadge = manuallyConfirmed
    ? {
      label: showUrdu ? "تصدیق شدہ (دستی)" : "MANUALLY CONFIRMED",
      classes:
        "bg-[#EAF5F2] text-[#063B30] dark:bg-[#0F332B] dark:text-emerald-300",
      gaugeCaption: "Confirmed",
    }
    : isSuspicious
      ? {
        label: showUrdu ? "مشکوک پیکنگ — احتیاط" : "SUSPICIOUS PACKAGING",
        classes:
          "bg-red-100 text-red-900 dark:bg-red-950/70 dark:text-red-200",
        gaugeCaption: "Inspect Pack",
      }
      : {
        label: showUrdu ? "کلینیکل حوالہ تصدیق شدہ" : card.verificationStatus.toUpperCase(),
        classes:
          "bg-[#EAF5F2] text-[#063B30] dark:bg-[#0F332B] dark:text-emerald-300",
        gaugeCaption: "DRAP Reference",
      };

  const expiryKnown = card.expiryStatus && card.expiryStatus !== "unreadable";
  const expiryPillLabel = showUrdu
    ? expiryKnown
      ? EXPIRY_LABELS_UR[card.expiryStatus]
      : "فوائل پر تاریخ دیکھیں"
    : expiryKnown
      ? expiryBadge.label
      : "Check foil print";

  const schedule = card.dailySchedule;
  const traySlots = [
    {
      key: "morning",
      titleEn: "Morning",
      titleUr: "صبح",
      icon: Sun,
      data: schedule.morning,
    },
    {
      key: "afternoon",
      titleEn: "Afternoon",
      titleUr: "دوپہر",
      icon: SunMedium,
      data: schedule.afternoon,
    },
    {
      key: "night",
      titleEn: "Night",
      titleUr: "رات",
      icon: Moon,
      data: schedule.night,
    },
  ];

  const speakableScan = {
    medicineName: card.medicineName,
    genericFormula: card.genericName,
    usesEnglish: card.usesEn,
    usesUrdu: card.usesUr,
    dosageGuidanceEnglish: card.dosageEn,
    dosageGuidanceUrdu: card.dosageUr,
    warningsEnglish: card.warningsEn,
    warningsUrdu: card.warningsUr,
  };

  return (
    <div className="min-w-0 space-y-4">
      {/* 4A. Diagnostic Medicine Profile Header Card */}
      <section className="card-apothecary overflow-hidden rounded-3xl border border-[#E2E8F0] bg-white p-4 dark:border-[#163830] dark:bg-[#0D2620] sm:p-6">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
          <div className="flex min-w-0 items-start gap-3.5 sm:gap-4">
            {resolvedThumbnail ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img
                src={resolvedThumbnail}
                alt={card.medicineName}
                onError={() => setThumbFailed(true)}
                className="h-16 w-16 shrink-0 rounded-2xl border border-[#E2E8F0] bg-[#F1F5F3] object-cover dark:border-[#163830] dark:bg-[#071A16] sm:h-20 sm:w-20"
              />
            ) : (
              <div className="flex h-16 w-16 shrink-0 items-center justify-center rounded-2xl border border-[#E2E8F0] bg-[#EAF5F2] text-[#0B4B3E] dark:border-[#163830] dark:bg-[#0F332B] dark:text-[#10B981] sm:h-20 sm:w-20">
                <ScanLine className="h-6 w-6" />
              </div>
            )}
            <div className="min-w-0 flex-1">
              <div className="flex flex-wrap items-center gap-2">
                <span
                  className={`inline-flex max-w-full items-center gap-1.5 rounded-full px-3 py-1 font-mono text-[11px] font-bold uppercase tracking-wider ${primaryStatusBadge.classes}`}
                >
                  {isSuspicious ? (
                    <ShieldAlert className="h-3.5 w-3.5 shrink-0 text-red-600" />
                  ) : (
                    <ShieldCheck className="h-3.5 w-3.5 shrink-0 text-[#10B981]" />
                  )}
                  <span className="truncate">{primaryStatusBadge.label}</span>
                </span>

                <span
                  className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-semibold ${expiryKnown
                    ? expiryBadge.classes
                    : "bg-[#EAF5F2] text-[#063B30] dark:bg-[#0F332B] dark:text-emerald-200"
                    }`}
                >
                  <span
                    className={`h-1.5 w-1.5 rounded-full ${expiryKnown ? expiryBadge.dot : "bg-[#10B981]"
                      }`}
                  />
                  <span>{expiryPillLabel}</span>
                </span>
              </div>

              <div className="mt-2.5 flex flex-wrap items-center gap-2">
                <h2 className="min-w-0 break-words font-editorial text-xl font-bold tracking-tight text-[#0F2922] dark:text-white sm:text-2xl">
                  {card.medicineName}
                </h2>
                <button
                  type="button"
                  onClick={() => setEditOpen((prev) => !prev)}
                  className="inline-flex shrink-0 items-center gap-1 rounded-full border border-[#E2E8F0] bg-[#F9F8F5] px-2.5 py-1 text-[11px] font-bold text-[#0B4B3E] hover:bg-[#EAF5F2] dark:border-[#163830] dark:bg-[#071A16] dark:text-emerald-300 print:hidden"
                >
                  <Pencil className="h-3 w-3" />
                  <span>{showUrdu ? "ترمیم / تصدیق" : "Edit / Confirm Name"}</span>
                </button>
              </div>

              <div className="mt-1 flex flex-wrap items-center gap-2">
                <p className="min-w-0 break-words text-sm font-semibold text-[#047857] dark:text-emerald-400">
                  {card.genericName}
                </p>
                <span className="rounded-full bg-[#EAF5F2] px-2.5 py-0.5 text-[11px] font-bold text-[#063B30] dark:bg-[#0F332B] dark:text-emerald-300">
                  {card.category}
                </span>
              </div>

              <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 font-mono text-xs text-[#475E57] dark:text-emerald-200/75">
                <span>
                  EXP:{" "}
                  <strong className="text-[#0F2922] dark:text-white">
                    {card.packaging.expiryDate}
                  </strong>
                </span>
                <span>MFG: {card.packaging.manufacturer}</span>
                <span>BATCH: {card.packaging.batchNumber}</span>
                {activeScan.createdAt && <span>{formatScanDate(activeScan.createdAt)}</span>}
              </div>
            </div>
          </div>

          <div className="flex shrink-0 items-center gap-3 self-start sm:flex-col sm:items-end">
            <RadialConfidenceGauge
              confidence={confidence}
              caption={primaryStatusBadge.gaugeCaption}
            />
          </div>
        </div>

        {/* Optional Inline Edit / Confirm Name Bar */}
        {editOpen && (
          <form
            onSubmit={handleConfirmMedicineName}
            className="mt-4 rounded-2xl border border-[#10B981]/30 bg-[#EAF5F2]/75 p-3.5 dark:border-[#163830] dark:bg-[#0F332B] print:hidden"
          >
            <div className="flex flex-col gap-2.5 sm:flex-row sm:items-center">
              <div className="flex-1">
                <label
                  htmlFor={`confirm-med-${activeScan._id || "current"}`}
                  className="block text-xs font-bold text-[#063B30] dark:text-emerald-200"
                >
                  {showUrdu
                    ? "اگر او سی آر میں املا کی غلطی ہو تو دوا کا صحیح نام درج کریں:"
                    : "Correct medicine brand or salt name if needed:"}
                </label>
                <input
                  id={`confirm-med-${activeScan._id || "current"}`}
                  type="text"
                  value={editedName}
                  disabled={confirmingName}
                  onChange={(e) => setEditedName(e.target.value)}
                  placeholder="e.g., Pantil 40mg, Femidol, Augmentin 625mg..."
                  className="mt-1.5 w-full rounded-xl border border-[#E2E8F0] bg-white px-3 py-2 text-sm font-semibold text-[#0F2922] focus:border-[#0B4B3E] focus:outline-none dark:border-[#163830] dark:bg-[#0D2620] dark:text-white"
                />
              </div>

              <button
                type="submit"
                disabled={confirmingName || editedName.trim().length < 2}
                className="inline-flex shrink-0 items-center justify-center gap-1.5 self-end rounded-xl bg-[#0B4B3E] px-4 py-2.5 text-xs font-bold text-white transition-colors hover:bg-[#07352B] disabled:opacity-50 dark:bg-[#10B981] dark:text-[#071A16]"
              >
                {confirmingName ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : (
                  <CheckCircle2 className="h-3.5 w-3.5 text-[#10B981] dark:text-[#071A16]" />
                )}
                <span>{showUrdu ? "تصدیق کریں" : "Update & Verify"}</span>
              </button>
            </div>
            {confirmError && (
              <p className="mt-1.5 text-xs font-semibold text-red-700 dark:text-red-300">
                {confirmError}
              </p>
            )}
          </form>
        )}

        {/* Utility Action Strip: Listen, Set Reminder, WhatsApp Share, Print Safety Slip */}
        <div
          dir="ltr"
          className="mt-5 flex flex-wrap items-center justify-between gap-2.5 border-t border-[#E2E8F0] pt-4 dark:border-[#163830] print:hidden"
        >
          <div className="flex flex-wrap items-center gap-2">
            <SpeakGuidanceButton scan={speakableScan} />

            <button
              type="button"
              dir={showUrdu ? "rtl" : "ltr"}
              lang={showUrdu ? "ur" : "en"}
              onClick={handleSetReminder}
              className={`inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-full px-3 py-1.5 text-xs font-bold transition-colors ${
                reminderStatus
                  ? "bg-[#10B981] text-[#07352B]"
                  : "bg-[#0B4B3E] text-white hover:bg-[#07352B]"
              }`}
            >
              {reminderStatus ? (
                <CheckCircle2 className="h-3.5 w-3.5 shrink-0" />
              ) : (
                <AlarmClockPlus className="h-3.5 w-3.5 shrink-0 text-[#10B981]" />
              )}
              <span>
                {reminderStatus === "added"
                  ? showUrdu
                    ? "یاددہانی محفوظ"
                    : "Added to Reminders"
                  : reminderStatus === "exists"
                    ? showUrdu
                      ? "پہلے سے محفوظ"
                      : "Already Scheduled"
                    : showUrdu
                      ? "یاددہانی سیٹ کریں"
                      : "Set Reminder"}
              </span>
            </button>

            {reminderStatus && typeof onOpenReminders === "function" && (
              <button
                type="button"
                dir={showUrdu ? "rtl" : "ltr"}
                lang={showUrdu ? "ur" : "en"}
                onClick={onOpenReminders}
                className="inline-flex shrink-0 whitespace-nowrap rounded-full border border-[#10B981]/40 bg-[#EAF5F2] px-3 py-1.5 text-xs font-bold text-[#063B30] hover:bg-emerald-100 dark:bg-[#0F332B] dark:text-emerald-200"
              >
                {showUrdu ? "شیڈول دیکھیں" : "Open Schedule"}
              </button>
            )}

            <button
              type="button"
              dir={showUrdu ? "rtl" : "ltr"}
              lang={showUrdu ? "ur" : "en"}
              onClick={handleShareWhatsApp}
              className="inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-full border border-[#E2E8F0] bg-[#EAF5F2] px-3 py-1.5 text-xs font-bold text-[#063B30] hover:bg-emerald-100 dark:border-[#163830] dark:bg-[#0F332B] dark:text-emerald-200"
            >
              <Share2 className="h-3.5 w-3.5 shrink-0 text-[#047857] dark:text-[#10B981]" />
              <span>{showUrdu ? "واٹس ایپ شیئر" : "Share on WhatsApp"}</span>
            </button>

            <button
              type="button"
              dir={showUrdu ? "rtl" : "ltr"}
              lang={showUrdu ? "ur" : "en"}
              onClick={() => window.print()}
              className="inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-full border border-[#E2E8F0] bg-white px-3 py-1.5 text-xs font-bold text-[#0F2922] hover:bg-[#F1F5F3] dark:border-[#163830] dark:bg-[#071A16] dark:text-emerald-100"
            >
              <Printer className="h-3.5 w-3.5 shrink-0 text-[#0B4B3E] dark:text-[#10B981]" />
              <span>{showUrdu ? "پرنٹ سیفٹی سلپ" : "Print Safety Slip"}</span>
            </button>
          </div>

          <div className="inline-flex shrink-0 items-center rounded-full border border-[#E2E8F0] bg-[#F1F5F3] p-0.5 text-xs font-bold dark:border-[#163830] dark:bg-[#071A16]">
            <Languages className="mx-1.5 h-3.5 w-3.5 text-[#475E57]" />
            {[
              { id: "en", label: "English" },
              { id: "ur", label: "اردو" },
            ].map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => handleLangSwitch(tab.id)}
                className={`rounded-full px-3 py-1 transition-colors ${langMode === tab.id
                  ? "bg-[#0B4B3E] text-white dark:bg-[#10B981] dark:text-[#071A16]"
                  : "text-[#475E57] hover:text-[#0F2922] dark:text-emerald-200"
                  }`}
              >
                {tab.label}
              </button>
            ))}
          </div>
        </div>
      </section>

      {/* 4B. Dynamic Daily Pill Compartment Schedule Card (Always Rendered) */}
      <section
        dir={showUrdu ? "rtl" : undefined}
        className="card-apothecary rounded-3xl border border-[#E2E8F0] bg-white p-4 dark:border-[#163830] dark:bg-[#0D2620] sm:p-5"
      >
        <div className="mb-3.5 flex flex-wrap items-center justify-between gap-2">
          <div>
            <p className="text-[11px] font-bold uppercase tracking-wider text-[#047857] dark:text-emerald-400">
              {showUrdu ? "دوا کے مطابق خوراک کا شیڈول" : "Dynamic Medicine Dosing Schedule"}
            </p>
            <h3 className="font-editorial text-lg font-bold text-[#0F2922] dark:text-white">
              {showUrdu ? "فعال اوقات اور کھانے کی ترتیب" : "Active Timing & Meal Rule"}
            </h3>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <span className="rounded-full bg-[#0B4B3E] px-3 py-1 font-mono text-xs font-bold text-white dark:bg-[#10B981] dark:text-[#071A16]">
              {showUrdu ? schedule.patternLabelUr : schedule.patternLabelEn}
            </span>
            <span className="rounded-full bg-[#EAF5F2] px-3 py-1 text-xs font-semibold text-[#063B30] dark:bg-[#0F332B] dark:text-emerald-200">
              {showUrdu ? schedule.foodRuleUr : schedule.foodRuleEn}
            </span>
          </div>
        </div>

        <div className="grid gap-3 sm:grid-cols-3">
          {traySlots.map(({ key, titleEn, titleUr, icon: SlotIcon, data }) => {
            const isActiveSlot = Boolean(data?.take);
            return (
              <div
                key={key}
                dir={showUrdu ? "rtl" : "ltr"}
                className={`min-w-0 rounded-2xl border p-4 transition-all ${
                  isActiveSlot
                    ? "pill-tray-well border-[#10B981]/60 bg-[#EAF5F2]/75 ring-1 ring-[#10B981]/30 dark:border-[#10B981]/50 dark:bg-[#0F332B]"
                    : "border-dashed border-[#E2E8F0] bg-[#F1F5F3]/50 opacity-65 dark:border-[#163830] dark:bg-[#071A16]/60"
                }`}
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex min-w-0 items-center gap-2">
                    <div
                      className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-full shadow-xs ${isActiveSlot
                        ? "bg-[#0B4B3E] text-[#10B981] dark:bg-[#10B981] dark:text-[#071A16]"
                        : "bg-white text-[#475E57] dark:bg-[#0D2620] dark:text-emerald-200/50"
                        }`}
                    >
                      <SlotIcon className="h-4 w-4" />
                    </div>
                    <div className="min-w-0 leading-tight">
                      <span
                        dir="auto"
                        className="block truncate text-sm font-bold text-[#0F2922] dark:text-white"
                      >
                        {showUrdu ? titleUr : titleEn}
                      </span>
                      <span
                        dir={showUrdu ? "ltr" : "rtl"}
                        className="block text-[10px] font-semibold text-[#475E57] dark:text-emerald-200/70"
                      >
                        {showUrdu ? titleEn : titleUr}
                      </span>
                    </div>
                  </div>
                  <span
                    dir="auto"
                    className={`shrink-0 whitespace-nowrap rounded-full px-2.5 py-0.5 font-mono text-[11px] font-bold ${
                      isActiveSlot
                        ? "bg-[#0B4B3E] text-white dark:bg-[#10B981] dark:text-[#071A16]"
                        : "bg-slate-200 text-slate-500 dark:bg-slate-800 dark:text-slate-400"
                    }`}
                  >
                    {isActiveSlot
                      ? showUrdu
                        ? data?.doseUr || data?.dose || "1 خوراک"
                        : data?.doseEn || data?.dose || "1 Dose"
                      : showUrdu
                        ? "نہیں"
                        : "Skip"}
                  </span>
                </div>
                <p
                  dir="auto"
                  className="mt-2.5 text-xs leading-relaxed text-[#475E57] dark:text-emerald-100/80"
                >
                  {showUrdu ? data?.noteUr || data?.timingUr : data?.noteEn || data?.timingEn}
                </p>
              </div>
            );
          })}
        </div>

        <p className="mt-3 rounded-xl border border-[#E2E8F0] bg-[#F9F8F5] px-3.5 py-2.5 text-xs leading-relaxed text-[#475E57] dark:border-[#163830] dark:bg-[#071A16] dark:text-emerald-100/85">
          <strong className="text-[#0F2922] dark:text-white">
            {showUrdu ? "خوراک کی رہنمائی: " : "Dosage Guidance: "}
          </strong>
          {showUrdu ? card.dosageUr : card.dosageEn}
        </p>
      </section>

      {/* 4C. Clinical Safety Bento Grid */}
      <div
        dir={showUrdu ? "rtl" : undefined}
        className="grid gap-4 md:grid-cols-2"
      >
        {/* Card 1: Primary Uses */}
        <section className="card-apothecary rounded-3xl border border-[#E2E8F0] bg-white p-5 dark:border-[#163830] dark:bg-[#0D2620]">
          <p className="text-[11px] font-bold uppercase tracking-wider text-[#047857] dark:text-emerald-400">
            {showUrdu ? "طبی فوائد" : "Clinical Indication"}
          </p>
          <h3 className="mt-1 font-editorial text-lg font-bold text-[#0F2922] dark:text-white">
            {showUrdu ? "بنیادی استعمال (Primary Uses)" : "Primary Uses"}
          </h3>
          <p className="mt-2.5 text-sm leading-relaxed text-[#0F2922] dark:text-emerald-50">
            {showUrdu ? card.usesUr : card.usesEn}
          </p>
        </section>

        {/* Card 2: Side Effects (Always 3 Concrete Items) */}
        <section className="card-apothecary rounded-3xl border border-[#E2E8F0] bg-white p-5 dark:border-[#163830] dark:bg-[#0D2620]">
          <p className="text-[11px] font-bold uppercase tracking-wider text-[#047857] dark:text-emerald-400">
            {showUrdu ? "علامات پر نظر رکھیں" : "Tolerability Profile"}
          </p>
          <h3 className="mt-1 font-editorial text-lg font-bold text-[#0F2922] dark:text-white">
            {showUrdu ? "ممکنہ ضمنی اثرات (Side Effects)" : "Side Effects"}
          </h3>
          <ul
            className={`mt-2.5 list-disc space-y-1.5 text-sm leading-relaxed text-[#475E57] dark:text-emerald-100/85 ${showUrdu ? "pr-5" : "pl-5"
              }`}
          >
            {(showUrdu ? card.sideEffectsUr : card.sideEffectsEn).map((item, idx) => (
              <li key={idx}>{item}</li>
            ))}
          </ul>
        </section>

        {/* Card 3: Generic Alternatives in Pakistan */}
        <section className="card-apothecary rounded-3xl border border-[#E2E8F0] bg-white p-5 dark:border-[#163830] dark:bg-[#0D2620]">
          <p className="text-[11px] font-bold uppercase tracking-wider text-[#047857] dark:text-emerald-400">
            {showUrdu ? "پاکستانی متبادل برانڈز" : "Pakistani Generic Equivalents"}
          </p>
          <h3 className="mt-1 font-editorial text-lg font-bold text-[#0F2922] dark:text-white">
            {showUrdu ? "متبادل دوائیں (Generic Alternatives)" : "Generic Alternatives"}
          </h3>
          <div className="mt-3 grid gap-2 sm:grid-cols-2">
            {card.genericAlternatives.map((alt, idx) => {
              const label =
                typeof alt === "string"
                  ? alt
                  : alt?.brandName || "DRAP Equivalent";
              const meta =
                typeof alt === "string"
                  ? ""
                  : [alt?.manufacturer, alt?.strength, alt?.packPricePkr]
                    .filter(Boolean)
                    .join(" • ");
              return (
                <div
                  key={`${label}-${idx}`}
                  className="rounded-2xl border border-[#E2E8F0] bg-[#F9F8F5] px-3 py-2 dark:border-[#163830] dark:bg-[#071A16]"
                >
                  <p className="text-xs font-bold text-[#0B4B3E] dark:text-emerald-300">
                    {label}
                  </p>
                  {meta && (
                    <p className="mt-0.5 text-[11px] text-[#475E57] dark:text-emerald-200/75">
                      {meta}
                    </p>
                  )}
                </div>
              );
            })}
          </div>
        </section>

        {/* Card 4: Pharmacy Availability & Price Range */}
        <section className="card-apothecary rounded-3xl border border-[#E2E8F0] bg-white p-5 dark:border-[#163830] dark:bg-[#0D2620]">
          <p className="text-[11px] font-bold uppercase tracking-wider text-[#047857] dark:text-emerald-400">
            {showUrdu ? "پاکستان میں دستیابی اور قیمت" : "Availability & Retail Estimate"}
          </p>
          <h3 className="mt-1 font-editorial text-lg font-bold text-[#0F2922] dark:text-white">
            {showUrdu ? "تخمینی قیمت اور فارمیسی لنکس" : "Stock & Pharmacy Finder"}
          </h3>
          <p className="mt-2 text-sm font-bold text-[#0B4B3E] dark:text-emerald-300">
            {card.availability.priceRangePkr}
          </p>
          <p className="mt-1 text-xs text-[#475E57] dark:text-emerald-200/80">
            {showUrdu ? card.availability.statusUrdu : card.availability.status}
          </p>
          <div className="mt-3 flex flex-wrap gap-2 print:hidden">
            {[
              { label: "Dvago", href: card.availability.links?.dvago },
              { label: "Dawaai.pk", href: card.availability.links?.dawaai },
              { label: "Servaid", href: card.availability.links?.servaid },
            ]
              .filter((item) => item.href)
              .map((item) => (
                <a
                  key={item.label}
                  href={item.href}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1 rounded-full border border-[#E2E8F0] bg-[#EAF5F2] px-3 py-1 text-[11px] font-bold text-[#063B30] hover:bg-emerald-100 dark:border-[#163830] dark:bg-[#0F332B] dark:text-emerald-200"
                >
                  <span>{item.label}</span>
                  <ExternalLink className="h-3 w-3" />
                </a>
              ))}
            {(card.availability.links?.mapsNearMe || card.availability.links?.maps) && (
              <a
                href={card.availability.links?.mapsNearMe || card.availability.links?.maps}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1 rounded-full bg-[#0B4B3E] px-3 py-1 text-[11px] font-bold text-white hover:bg-[#07352B] dark:bg-[#10B981] dark:text-[#071A16]"
              >
                <MapPin className="h-3 w-3" />
                <span>{showUrdu ? "قریبی فارمیسی" : "Pharmacies Near Me"}</span>
              </a>
            )}
          </div>
        </section>

        {/* Card 5 (Full Width): Amber-Bordered Drug Interactions & Precautions */}
        <section className="card-apothecary md:col-span-2 rounded-3xl border-2 border-[#FCD34D] bg-[#FEF3C7] p-5 text-[#78350F] dark:border-amber-700 dark:bg-amber-950/50 dark:text-amber-100">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <AlertTriangle className="h-5 w-5 shrink-0 text-[#D97706] dark:text-amber-400" />
              <h3 className="font-editorial text-lg font-bold">
                {showUrdu
                  ? "ادویات کے تضاد اور احتیاطی تدابیر"
                  : "Drug Interactions & Precautions"}
              </h3>
            </div>

            {interactionResult?.checkedCount > 0 && (
              <button
                type="button"
                onClick={handleRunAiInteractionCheck}
                disabled={checkingInteractions}
                className="inline-flex items-center gap-1.5 rounded-full border border-[#FCD34D] bg-white px-3 py-1.5 text-xs font-bold text-[#78350F] hover:bg-amber-100 disabled:opacity-60 dark:border-amber-700 dark:bg-[#0D2620] dark:text-amber-200 print:hidden"
              >
                {checkingInteractions ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : (
                  <Sparkles className="h-3.5 w-3.5 text-[#D97706]" />
                )}
                <span>
                  {interactionResult?.aiChecked
                    ? showUrdu
                      ? "دوبارہ چیک کریں"
                      : "Re-check Cabinet"
                    : showUrdu
                      ? `فیملی کیبنٹ چیک (${interactionResult.checkedCount})`
                      : `Check Against Cabinet (${interactionResult.checkedCount})`}
                </span>
              </button>
            )}
          </div>

          {interactionError && (
            <p className="mt-2 text-xs font-semibold text-red-700 dark:text-red-300">
              {interactionError}
            </p>
          )}

          <ul
            className={`mt-3 list-disc space-y-1.5 text-sm leading-relaxed ${showUrdu ? "pr-5" : "pl-5"
              }`}
          >
            {(showUrdu ? card.warningsUr : card.warningsEn).map((warning, idx) => (
              <li key={idx}>{warning}</li>
            ))}
          </ul>

          {card.interactions.length > 0 && (
            <div className="mt-3 rounded-2xl border border-[#FCD34D] bg-white/80 p-3 text-xs dark:border-amber-800 dark:bg-[#0D2620]/80">
              <p className="font-bold">
                {showUrdu ? "اہم تعامل اور احتیاط (Interactions):" : "Key Interaction Notes:"}
              </p>
              <ul
                className={`mt-1 list-disc space-y-1 ${showUrdu ? "pr-4" : "pl-4"}`}
              >
                {card.interactions.map((note, idx) => (
                  <li key={idx}>{note}</li>
                ))}
              </ul>
            </div>
          )}

          {duplicateSalts.map((dup, idx) => (
            <div
              key={`dup-${idx}`}
              className="mt-3 rounded-2xl border border-red-300 bg-white/90 p-3 text-xs text-red-900 dark:border-red-800 dark:bg-[#0D2620] dark:text-red-200"
            >
              <p className="flex items-center gap-1.5 font-bold">
                <ShieldAlert className="h-4 w-4 text-red-600" />
                <span>Duplicate Salt Warning: {dup.salt}</span>
              </p>
              <p className="mt-1">{showUrdu ? dup.summaryUrdu : dup.summaryEnglish}</p>
            </div>
          ))}

          {aiInteractions.map((entry, idx) => (
            <div
              key={`ai-int-${idx}`}
              className="mt-3 rounded-2xl border border-[#FCD34D] bg-white/90 p-3 text-xs text-[#78350F] dark:border-amber-800 dark:bg-[#0D2620] dark:text-amber-200"
            >
              <p className="font-bold">
                {entry.medicineA} + {entry.medicineB}
              </p>
              <p className="mt-1">{showUrdu ? entry.summaryUrdu : entry.summaryEnglish}</p>
            </div>
          ))}
        </section>
      </div>

      {/* Save to Family Cabinet Footer */}
      <div className="card-apothecary flex flex-col gap-3 rounded-2xl border border-[#E2E8F0] bg-white p-4 dark:border-[#163830] dark:bg-[#0D2620] sm:flex-row sm:items-center sm:justify-between print:hidden">
        <div className="flex flex-wrap items-center gap-2.5">
          <label
            htmlFor={`member-${activeScan._id || "current"}`}
            className="text-xs font-bold text-[#0F2922] dark:text-emerald-200"
          >
            Assign to Family Member:
          </label>
          <select
            id={`member-${activeScan._id || "current"}`}
            value={familyMember}
            disabled={savingCabinet || savedToCabinet}
            onChange={(e) => setFamilyMember(e.target.value)}
            className="rounded-xl border border-[#E2E8F0] bg-[#F9F8F5] px-3 py-1.5 text-xs font-bold text-[#0F2922] focus:border-[#0B4B3E] focus:outline-none dark:border-[#163830] dark:bg-[#071A16] dark:text-white"
          >
            <option value="Self">Self</option>
            <option value="Parents">Parents</option>
            <option value="Children">Children</option>
            <option value="Other">Other</option>
          </select>
          {cabinetError && (
            <span className="text-xs font-semibold text-red-600 dark:text-red-300">
              {cabinetError}
            </span>
          )}
        </div>

        <button
          type="button"
          onClick={handleSaveToCabinet}
          disabled={savingCabinet || savedToCabinet}
          className={`inline-flex items-center justify-center gap-2 rounded-full px-5 py-2.5 text-xs font-bold transition-colors ${savedToCabinet
            ? "bg-[#10B981] text-[#07352B]"
            : "bg-[#0B4B3E] text-white hover:bg-[#07352B] disabled:opacity-60"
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
              <BriefcaseMedical className="h-4 w-4 text-[#10B981]" />
              <span>Save to Family Cabinet</span>
            </>
          )}
        </button>
      </div>
    </div>
  );
}
