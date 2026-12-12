"use client";

import { useState } from "react";
import {
  AlertTriangle,
  BriefcaseMedical,
  Check,
  Languages,
  Loader2,
  ShieldAlert,
  ShieldCheck,
} from "lucide-react";
import DisclaimerBanner from "@/components/DisclaimerBanner";
import SpeakGuidanceButton from "@/components/SpeakGuidanceButton";
import {
  formatScanDate,
  getAuthenticityBadge,
  getExpiryBadge,
} from "@/lib/scanFormatters";

export default function ScanResultCard({ scan, initialLanguage = "en" }) {
  const [langMode, setLangMode] = useState(
    initialLanguage === "ur" ? "ur" : "en"
  );
  const [familyMember, setFamilyMember] = useState("Self");
  const [savingCabinet, setSavingCabinet] = useState(false);
  const [savedToCabinet, setSavedToCabinet] = useState(false);
  const [cabinetError, setCabinetError] = useState("");

  if (!scan) return null;

  const expiryBadge = getExpiryBadge(scan.expiryStatus);
  const authBadge = getAuthenticityBadge(scan.authenticityStatus);
  const confidence = Math.max(
    0,
    Math.min(100, Math.round(Number(scan.confidenceScore ?? 80)))
  );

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

  const showEnglish = langMode === "en" || langMode === "both";
  const showUrdu = langMode === "ur" || langMode === "both";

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
                  {expiryBadge.label}
                </span>
                <span
                  className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-semibold ${authBadge.classes}`}
                >
                  {scan.authenticityStatus === "suspicious" ? (
                    <ShieldAlert className="h-3.5 w-3.5" />
                  ) : (
                    <ShieldCheck className="h-3.5 w-3.5" />
                  )}
                  {authBadge.label}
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
                { id: "both", label: "Side-by-Side" },
              ].map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setLangMode(tab.id)}
                  className={`rounded-lg px-2.5 py-1.5 transition-colors ${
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
        <dl className="mt-5 grid grid-cols-2 gap-3 sm:grid-cols-4">
          <div className="rounded-xl border border-slate-200/80 bg-white p-3">
            <dt className="text-[11px] font-medium uppercase tracking-wider text-slate-500">
              Manufacturer
            </dt>
            <dd className="mt-1 text-sm font-semibold text-slate-900">
              {scan.manufacturer || "Not visible"}
            </dd>
          </div>
          <div className="rounded-xl border border-slate-200/80 bg-white p-3">
            <dt className="text-[11px] font-medium uppercase tracking-wider text-slate-500">
              Batch #
            </dt>
            <dd className="mt-1 font-mono text-sm font-semibold text-slate-900">
              {scan.batchNumber || "Not visible"}
            </dd>
          </div>
          <div className="rounded-xl border border-slate-200/80 bg-white p-3">
            <dt className="text-[11px] font-medium uppercase tracking-wider text-slate-500">
              Printed Expiry
            </dt>
            <dd className="mt-1 font-mono text-sm font-semibold text-slate-900">
              {scan.expiryDate || "Unreadable"}
            </dd>
          </div>
          <div className="rounded-xl border border-slate-200/80 bg-white p-3">
            <dt className="flex items-center justify-between text-[11px] font-medium uppercase tracking-wider text-slate-500">
              <span>AI Confidence</span>
              <span className="font-mono text-slate-800">{confidence}%</span>
            </dt>
            <dd className="mt-2">
              <div className="h-2 w-full overflow-hidden rounded-full bg-slate-100">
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
          <div className="mt-4 rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-xs text-slate-700">
            <span className="font-semibold text-slate-900">Packaging Check: </span>
            {scan.authenticityNotes}
          </div>
        )}
      </div>

      {/* Bilingual Body */}
      <div className="p-5 sm:p-6 space-y-5">
        <div
          className={`grid gap-5 ${
            langMode === "both" ? "md:grid-cols-2" : "grid-cols-1"
          }`}
        >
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
                      Safety Warnings
                    </h3>
                    <ul className="mt-1.5 list-disc space-y-1 pl-5 text-sm text-slate-700">
                      {scan.warningsEnglish.map((warning, idx) => (
                        <li key={idx}>{warning}</li>
                      ))}
                    </ul>
                  </div>
                )}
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
                  <ul className="mt-2 list-disc space-y-1.5 pr-5 text-base leading-7 text-slate-800">
                    {scan.warningsUrdu.map((warning, idx) => (
                      <li key={idx}>{warning}</li>
                    ))}
                  </ul>
                </div>
              )}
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
