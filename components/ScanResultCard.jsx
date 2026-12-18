"use client";

import { useEffect, useState } from "react";
import {
  AlertTriangle,
  BriefcaseMedical,
  Check,
  Languages,
  Loader2,
  ShieldAlert,
  ShieldCheck,
  Sparkles,
} from "lucide-react";
import DisclaimerBanner from "@/components/DisclaimerBanner";
import PrescriptionResultCard from "@/components/PrescriptionResultCard";
import SpeakGuidanceButton from "@/components/SpeakGuidanceButton";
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
    <div className="rounded-2xl border border-slate-200 bg-white shadow-sm overflow-hidden">
      {/* Header */}
      <div className="border-b border-slate-100 bg-gradient-to-r from-white to-teal-50/40 p-5 sm:p-6">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
          <div className="flex items-start gap-4">
            {scan.imagePreview && (
              // eslint-disable-next-line @next/next/no-img-element
              <img
                src={scan.imagePreview}
                alt={scan.medicineName}
                className="h-20 w-20 shrink-0 rounded-xl border border-slate-200 object-cover bg-slate-100"
              />
            )}
            <div>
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

              <h2 className="mt-2.5 text-xl font-bold tracking-tight text-slate-900 sm:text-2xl">
                {scan.medicineName}
              </h2>
              {scan.genericFormula && (
                <p className="mt-0.5 text-sm font-medium text-teal-700">
                  {scan.genericFormula}
                </p>
              )}
              {scan.createdAt && (
                <p className="mt-1 text-xs text-slate-400">
                  Scanned {formatScanDate(scan.createdAt)}
                </p>
              )}
            </div>
          </div>

          {/* Language Switcher & Voice Read-Aloud */}
          <div className="flex flex-col items-start gap-2.5 sm:items-end">
            <div className="inline-flex items-center rounded-xl border border-slate-200 bg-slate-50 p-1 text-xs font-semibold">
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
            <SpeakGuidanceButton scan={scan} />
          </div>
        </div>

        {/* Metadata Grid */}
        <dl
          dir={showUrdu ? "rtl" : undefined}
          className="mt-5 grid grid-cols-2 gap-3 sm:grid-cols-4"
        >
          <div className="rounded-xl border border-slate-200/80 bg-white p-3">
            <dt className="text-[11px] font-medium uppercase tracking-wider text-slate-500">
              {showUrdu ? "کمپنی" : "Manufacturer"}
            </dt>
            <dd className="mt-1 text-sm font-semibold text-slate-900">
              {scan.manufacturer || (showUrdu ? "واضح نہیں" : "Not visible")}
            </dd>
          </div>
          <div className="rounded-xl border border-slate-200/80 bg-white p-3">
            <dt className="text-[11px] font-medium uppercase tracking-wider text-slate-500">
              {showUrdu ? "بیچ نمبر" : "Batch #"}
            </dt>
            <dd className="mt-1 font-mono text-sm font-semibold text-slate-900">
              {scan.batchNumber || (showUrdu ? "واضح نہیں" : "Not visible")}
            </dd>
          </div>
          <div className="rounded-xl border border-slate-200/80 bg-white p-3">
            <dt className="text-[11px] font-medium uppercase tracking-wider text-slate-500">
              {showUrdu ? "میعادِ استعمال" : "Printed Expiry"}
            </dt>
            <dd className="mt-1 font-mono text-sm font-semibold text-slate-900">
              {scan.expiryDate || (showUrdu ? "غیر واضح" : "Unreadable")}
            </dd>
          </div>
          <div className="rounded-xl border border-slate-200/80 bg-white p-3">
            <dt className="flex items-center justify-between text-[11px] font-medium uppercase tracking-wider text-slate-500">
              <span>{showUrdu ? "اے آئی اعتماد" : "AI Confidence"}</span>
              <span className="font-mono text-slate-800">{confidence}%</span>
            </dt>
            <dd className="mt-2">
              <div className="h-2 w-full overflow-hidden rounded-full bg-slate-100">
                <div
                  className={`h-full rounded-full transition-all ${confidence >= 75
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
          <div className="mt-4 rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-xs text-slate-700">
            <span className="font-semibold text-slate-900">Packaging Check: </span>
            {scan.authenticityNotes}
          </div>
        )}
      </div>

      {/* Bilingual Body */}
      <div className="p-5 sm:p-6 space-y-5">
        {/* Cabinet Interaction & Duplicate Salt Checker */}
        {(interactionResult?.checkedCount > 0 || duplicateSalts.length > 0) && (
          <div
            className={`rounded-xl border p-4 ${duplicateSalts.length > 0 || aiInteractions.length > 0
              ? "border-red-200 bg-red-50/70"
              : "border-slate-200 bg-slate-50/80"
              }`}
          >
            <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
              <div className="flex items-center gap-2">
                {duplicateSalts.length > 0 || aiInteractions.length > 0 ? (
                  <ShieldAlert className="h-4 w-4 shrink-0 text-red-600" />
                ) : (
                  <ShieldCheck className="h-4 w-4 shrink-0 text-teal-700" />
                )}
                <h3 className="text-xs font-bold uppercase tracking-wider text-slate-800">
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
                className="inline-flex items-center gap-1.5 self-start rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-100 disabled:opacity-60"
              >
                {checkingInteractions ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : (
                  <Sparkles className="h-3.5 w-3.5 text-teal-700" />
                )}
                <span>
                  {interactionResult?.aiChecked
                    ? "Re-check AI Interactions"
                    : "Check AI Drug Interactions"}
                </span>
              </button>
            </div>

            {interactionError && (
              <p className="mt-2 text-xs text-red-700">{interactionError}</p>
            )}

            {duplicateSalts.length === 0 &&
              aiInteractions.length === 0 &&
              !interactionResult?.aiChecked && (
                <p className="mt-2 text-xs text-slate-600">
                  No duplicate active ingredients detected against your Family
                  Cabinet. Tap &ldquo;Check AI Drug Interactions&rdquo; to
                  screen for cross-drug interactions.
                </p>
              )}

            {duplicateSalts.length === 0 &&
              aiInteractions.length === 0 &&
              interactionResult?.aiChecked && (
                <p className="mt-2 text-xs font-medium text-emerald-700">
                  No duplicate salts or major drug interactions flagged across
                  your saved cabinet medicines.
                </p>
              )}

            {duplicateSalts.map((dup, idx) => (
              <div
                key={`dup-${idx}`}
                className="mt-3 rounded-lg border border-red-200 bg-white p-3 text-xs"
              >
                <p className="font-bold text-red-700">
                  Duplicate Salt Warning: {dup.salt}
                </p>
                {showEnglish && (
                  <p className="mt-1 text-slate-700">{dup.summaryEnglish}</p>
                )}
                {showUrdu && (
                  <p
                    dir="rtl"
                    lang="ur"
                    className="mt-1.5 text-right text-sm leading-7 text-slate-900"
                  >
                    {dup.summaryUrdu}
                  </p>
                )}
              </div>
            ))}

            {aiInteractions.map((entry, idx) => (
              <div
                key={`ai-int-${idx}`}
                className="mt-3 rounded-lg border border-amber-200 bg-white p-3 text-xs"
              >
                <p className="font-bold text-amber-900">
                  Interaction Note: {entry.medicineA} + {entry.medicineB}
                </p>
                {showEnglish && (
                  <p className="mt-1 text-slate-700">{entry.summaryEnglish}</p>
                )}
                {showUrdu && (
                  <p
                    dir="rtl"
                    lang="ur"
                    className="mt-1.5 text-right text-sm leading-7 text-slate-900"
                  >
                    {entry.summaryUrdu}
                  </p>
                )}
              </div>
            ))}

            {interactionResult?.aiNote && (
              <p className="mt-2 text-[11px] text-slate-500">
                {interactionResult.aiNote}
              </p>
            )}
          </div>
        )}

        <div className="grid grid-cols-1 gap-5">
          {showEnglish && (
            <div className="space-y-4 rounded-xl border border-slate-200/90 bg-slate-50/60 p-4">
              <div className="flex items-center justify-between border-b border-slate-200 pb-2">
                <span className="text-xs font-bold uppercase tracking-wider text-teal-700">
                  English Guidance
                </span>
              </div>

              <div>
                <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-500">
                  Common Uses
                </h3>
                <p className="mt-1 text-sm leading-relaxed text-slate-800">
                  {scan.usesEnglish}
                </p>
              </div>

              <div>
                <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-500">
                  General Dosage Reference
                </h3>
                <p className="mt-1 text-sm leading-relaxed text-slate-800">
                  {scan.dosageGuidanceEnglish}
                </p>
              </div>

              {Array.isArray(scan.warningsEnglish) &&
                scan.warningsEnglish.length > 0 && (
                  <div>
                    <h3 className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-amber-800">
                      <AlertTriangle className="h-3.5 w-3.5 text-amber-600" />
                      Safety Warnings &amp; Side-Effect Cautions
                    </h3>
                    <ul className="mt-1.5 list-disc space-y-1 pl-5 text-sm text-slate-700">
                      {scan.warningsEnglish.map((warning, idx) => (
                        <li key={idx}>{warning}</li>
                      ))}
                    </ul>
                  </div>
                )}

              <div className="rounded-lg border border-slate-200 bg-white p-3 text-xs text-slate-700">
                <p className="font-semibold text-slate-900">Safety Checklist</p>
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
              className="space-y-4 rounded-xl border border-teal-200/80 bg-teal-50/30 p-4 text-right"
            >
              <div className="flex items-center justify-between border-b border-teal-200/70 pb-2">
                <span className="text-sm font-bold text-teal-800">
                  اردو رہنمائی
                </span>
              </div>

              <div>
                <h3 className="text-xs font-semibold text-slate-500">
                  عام استعمال
                </h3>
                <p className="mt-1.5 text-base leading-8 text-slate-900">
                  {scan.usesUrdu}
                </p>
              </div>

              <div>
                <h3 className="text-xs font-semibold text-slate-500">
                  خوراک سے متعلق عمومی معلومات
                </h3>
                <p className="mt-1.5 text-base leading-8 text-slate-900">
                  {scan.dosageGuidanceUrdu}
                </p>
              </div>

              {Array.isArray(scan.warningsUrdu) && scan.warningsUrdu.length > 0 && (
                <div>
                  <h3 className="flex items-center gap-1.5 text-xs font-semibold text-amber-800">
                    <AlertTriangle className="h-3.5 w-3.5 text-amber-600" />
                    <span>اہم احتیاطی تدابیر</span>
                  </h3>
                  <ul className="mt-2 list-disc space-y-1.5 pr-5 text-base leading-8 text-slate-800">
                    {scan.warningsUrdu.map((warning, idx) => (
                      <li key={idx}>{warning}</li>
                    ))}
                  </ul>
                </div>
              )}

              <div className="rounded-lg border border-teal-200/80 bg-white p-3 text-sm leading-7 text-slate-800">
                <p className="font-bold text-teal-900">حفاظتی چیک لسٹ</p>
                <p className="mt-1">
                  1۔ پٹی پر درج تاریخِ تنسیخ خود چیک کریں۔ 2۔ فعال فارمولا ({scan.genericFormula || "پٹی پر درج فارمولا"}) اپنی دیگر ادویات سے ملا کر دیکھیں۔ 3۔ شک کی صورت میں مستند فارماسسٹ سے مشورہ کریں۔
                </p>
              </div>
            </div>
          )}
        </div>

        {/* Save to Family Cabinet Action */}
        <div className="flex flex-col gap-3 rounded-xl border border-slate-200 bg-slate-50 p-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex flex-wrap items-center gap-2.5">
            <label
              htmlFor={`member-${scan._id || "current"}`}
              className="text-xs font-semibold text-slate-700"
            >
              Assign to:
            </label>
            <select
              id={`member-${scan._id || "current"}`}
              value={familyMember}
              disabled={savingCabinet || savedToCabinet}
              onChange={(e) => setFamilyMember(e.target.value)}
              className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-800 focus:border-teal-600 focus:outline-none"
            >
              <option value="Self">Self</option>
              <option value="Parents">Parents</option>
              <option value="Children">Children</option>
              <option value="Other">Other</option>
            </select>
            {cabinetError && (
              <span className="text-xs font-medium text-red-600">
                {cabinetError}
              </span>
            )}
          </div>

          <button
            type="button"
            onClick={handleSaveToCabinet}
            disabled={savingCabinet || savedToCabinet}
            className={`inline-flex items-center justify-center gap-2 rounded-xl px-4 py-2.5 text-sm font-semibold transition-colors ${savedToCabinet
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
