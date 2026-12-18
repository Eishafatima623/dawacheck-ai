"use client";

import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import {
  AlertCircle,
  Camera,
  CheckCircle2,
  FileText,
  Languages,
  Loader2,
  Pill,
  Plus,
  RotateCcw,
  ScanLine,
  Search,
  UploadCloud,
  X,
} from "lucide-react";
import PrescriptionResultCard from "@/components/PrescriptionResultCard";
import ScanResultCard from "@/components/ScanResultCard";

const LANG_STORAGE_KEY = "dawacheck_lang";
const LANG_EVENT = "dawacheck-lang-change";

const STRIP_LOADING_STEPS = [
  "Compressing photo...",
  "Verifying medicine...",
  "Generating English & Urdu guidance...",
];

const RX_LOADING_STEPS = [
  "Compressing photo...",
  "Decoding dosages & timings...",
  "Generating English & Urdu guidance...",
];

function subscribeLang(callback) {
  if (typeof window === "undefined") return () => {};
  window.addEventListener("storage", callback);
  window.addEventListener(LANG_EVENT, callback);
  return () => {
    window.removeEventListener("storage", callback);
    window.removeEventListener(LANG_EVENT, callback);
  };
}

function getLangSnapshot(defaultLang) {
  try {
    const saved = localStorage.getItem(LANG_STORAGE_KEY);
    if (saved === "en" || saved === "ur") return saved;
  } catch {}
  return defaultLang === "ur" ? "ur" : "en";
}

function resizeToJpegDataUrl(img, maxDim, quality) {
  const longestSide = Math.max(img.width, img.height);
  const scale = longestSide > maxDim ? maxDim / longestSide : 1;
  const width = Math.max(1, Math.round(img.width * scale));
  const height = Math.max(1, Math.round(img.height * scale));

  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext("2d");
  if (!ctx) {
    throw new Error("Canvas context is unavailable.");
  }

  ctx.fillStyle = "#ffffff";
  ctx.fillRect(0, 0, width, height);
  ctx.drawImage(img, 0, 0, width, height);

  return canvas.toDataURL("image/jpeg", quality);
}

function compressMedicineImage(file) {
  return new Promise((resolve, reject) => {
    const objectUrl = URL.createObjectURL(file);
    const img = new Image();

    img.onload = () => {
      try {
        let aiDataUrl = resizeToJpegDataUrl(img, 1024, 0.75);
        let base64 = aiDataUrl.split(",")[1] || "";

        if (base64.length > 320_000) {
          aiDataUrl = resizeToJpegDataUrl(img, 800, 0.62);
          base64 = aiDataUrl.split(",")[1] || "";
        }
        if (base64.length > 320_000) {
          aiDataUrl = resizeToJpegDataUrl(img, 640, 0.55);
          base64 = aiDataUrl.split(",")[1] || "";
        }

        const thumbnailDataUrl = resizeToJpegDataUrl(img, 240, 0.7);
        URL.revokeObjectURL(objectUrl);
        resolve({
          imageBase64: base64.trim(),
          mimeType: "image/jpeg",
          thumbnailBase64: thumbnailDataUrl,
          previewUrl: aiDataUrl,
          fileName: file.name || "",
        });
      } catch (err) {
        URL.revokeObjectURL(objectUrl);
        reject(err);
      }
    };

    img.onerror = () => {
      URL.revokeObjectURL(objectUrl);
      reject(new Error("Could not read this image file. Please try a JPEG or PNG photo."));
    };

    img.src = objectUrl;
  });
}

export default function ScanWorkspace({ preferredLanguage = "en" }) {
  const fileInputRef = useRef(null);
  const cameraInputRef = useRef(null);
  const secondaryFileInputRef = useRef(null);
  const secondaryCameraInputRef = useRef(null);

  const fallbackLang = preferredLanguage === "ur" ? "ur" : "en";
  const activeLang = useSyncExternalStore(
    subscribeLang,
    () => getLangSnapshot(fallbackLang),
    () => fallbackLang
  );

  const [scanMode, setScanMode] = useState("strip"); // "strip" | "prescription"
  const [dragActive, setDragActive] = useState(false);
  const [compressing, setCompressing] = useState(false);
  const [analyzing, setAnalyzing] = useState(false);
  const [stepIndex, setStepIndex] = useState(0);

  const [previewData, setPreviewData] = useState(null);
  const [secondaryData, setSecondaryData] = useState(null);
  const [medicineQuery, setMedicineQuery] = useState("");
  const [error, setError] = useState("");
  const [scanResponse, setScanResponse] = useState(null);

  const loadingSteps =
    scanMode === "prescription" ? RX_LOADING_STEPS : STRIP_LOADING_STEPS;

  function handleLanguageSelect(nextLang) {
    const resolved = nextLang === "ur" ? "ur" : "en";
    try {
      localStorage.setItem(LANG_STORAGE_KEY, resolved);
    } catch {}
    window.dispatchEvent(new Event(LANG_EVENT));
  }

  useEffect(() => {
    if (!analyzing) {
      return;
    }
    const timer = setInterval(() => {
      setStepIndex((prev) =>
        prev < loadingSteps.length - 1 ? prev + 1 : prev
      );
    }, 1200);
    return () => clearInterval(timer);
  }, [analyzing, loadingSteps.length]);

  async function processFile(file, isSecondary = false) {
    if (!file) return;
    if (!file.type.startsWith("image/")) {
      setError("Please select an image file (JPEG, PNG, or WebP).");
      return;
    }

    setError("");
    setScanResponse(null);
    setCompressing(true);

    try {
      const compressed = await compressMedicineImage(file);
      if (isSecondary) {
        setSecondaryData(compressed);
      } else {
        setPreviewData(compressed);
      }
    } catch (err) {
      setError(err?.message || "Failed to prepare image for scanning.");
      if (isSecondary) {
        setSecondaryData(null);
      } else {
        setPreviewData(null);
      }
    } finally {
      setCompressing(false);
    }
  }

  function handleModeChange(nextMode) {
    if (analyzing || nextMode === scanMode) return;
    setScanMode(nextMode);
    setSecondaryData(null);
    setScanResponse(null);
    setError("");
  }

  async function handleAnalyze() {
    if (!previewData || analyzing) return;

    setError("");
    setAnalyzing(true);
    setStepIndex(1);

    try {
      const response = await fetch("/api/scan", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          scanMode,
          imageBase64: previewData.imageBase64,
          mimeType: previewData.mimeType,
          secondaryImageBase64:
            scanMode === "strip" && secondaryData
              ? secondaryData.imageBase64
              : null,
          secondaryMimeType:
            scanMode === "strip" && secondaryData
              ? secondaryData.mimeType
              : null,
          thumbnailBase64: previewData.thumbnailBase64,
          medicineName: medicineQuery.trim(),
          fileName: previewData.fileName || "",
        }),
      });

      const data = await response.json().catch(() => ({}));

      if (!response.ok) {
        setError(data.error || "Unable to analyze this image. Please try another photo.");
        return;
      }

      setScanResponse(data);
    } catch {
      setError("Network error while contacting DawaCheck AI. Please try again.");
    } finally {
      setAnalyzing(false);
    }
  }

  async function handleNameLookup(event) {
    event.preventDefault();
    const cleanName = medicineQuery.trim();
    if (cleanName.length < 2 || analyzing) {
      setError("Please type at least 2 characters of a medicine name.");
      return;
    }

    setError("");
    setScanResponse(null);
    setAnalyzing(true);
    setStepIndex(1);

    try {
      const response = await fetch("/api/scan", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          scanMode: "strip",
          medicineName: cleanName,
        }),
      });

      const data = await response.json().catch(() => ({}));
      if (!response.ok) {
        setError(data.error || "Could not verify this medicine name.");
        return;
      }

      setScanResponse(data);
    } catch {
      setError("Network error while looking up medicine name.");
    } finally {
      setAnalyzing(false);
    }
  }

  function handleReset() {
    setPreviewData(null);
    setSecondaryData(null);
    setScanResponse(null);
    setMedicineQuery("");
    setError("");
    if (fileInputRef.current) fileInputRef.current.value = "";
    if (cameraInputRef.current) cameraInputRef.current.value = "";
    if (secondaryFileInputRef.current) secondaryFileInputRef.current.value = "";
    if (secondaryCameraInputRef.current) secondaryCameraInputRef.current.value = "";
  }

  const isPrescriptionResult =
    scanResponse?.mode === "prescription" ||
    scanResponse?.scan?.scanType === "prescription";
  const isUrdu = activeLang === "ur";

  return (
    <div className="space-y-5">
      {/* Prominent Top-of-Page Language Selector */}
      <div className="flex flex-col gap-3 rounded-2xl border border-teal-200/80 bg-gradient-to-r from-teal-50/70 via-white to-white p-3.5 shadow-xs sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-center gap-2.5">
          <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-teal-600 text-white">
            <Languages className="h-4 w-4" />
          </div>
          <div>
            <p className="text-xs font-bold uppercase tracking-wider text-teal-800">
              {isUrdu ? "رہنمائی کی زبان منتخب کریں" : "Report Guidance Language"}
            </p>
            <p
              dir={isUrdu ? "rtl" : undefined}
              className="text-xs text-slate-600"
            >
              {isUrdu
                ? "آپ انگریزی اور اردو کے درمیان فوری طور پر تبدیل کر سکتے ہیں"
                : "Switch instantly between English and Urdu anytime"}
            </p>
          </div>
        </div>

        <div
          role="group"
          aria-label="Guidance language selector"
          className="grid grid-cols-2 gap-1 rounded-xl border border-slate-200 bg-slate-100 p-1 sm:inline-flex"
        >
          <button
            type="button"
            onClick={() => handleLanguageSelect("en")}
            className={`rounded-lg px-4 py-2 text-xs font-bold transition-all sm:text-sm ${
              activeLang === "en"
                ? "bg-teal-600 text-white shadow-xs"
                : "text-slate-700 hover:bg-white/70 hover:text-slate-900"
            }`}
          >
            English
          </button>
          <button
            type="button"
            dir="rtl"
            lang="ur"
            onClick={() => handleLanguageSelect("ur")}
            className={`rounded-lg px-4 py-2 text-xs font-bold transition-all sm:text-sm ${
              activeLang === "ur"
                ? "bg-teal-600 text-white shadow-xs"
                : "text-slate-700 hover:bg-white/70 hover:text-slate-900"
            }`}
          >
            اردو
          </button>
        </div>
      </div>

      {/* Mode Switcher */}
      <div className="flex flex-col gap-3 rounded-2xl border border-slate-200 bg-white p-3 shadow-xs sm:flex-row sm:items-center sm:justify-between">
        <div className="grid grid-cols-2 gap-2 sm:inline-flex">
          <button
            type="button"
            disabled={analyzing}
            onClick={() => handleModeChange("strip")}
            className={`inline-flex items-center justify-center gap-2 rounded-xl px-4 py-2.5 text-sm font-semibold transition-colors ${
              scanMode === "strip"
                ? "bg-teal-600 text-white shadow-xs"
                : "bg-slate-100 text-slate-700 hover:bg-slate-200"
            }`}
          >
            <Pill className="h-4 w-4" />
            <span>{isUrdu ? "دوا کی پٹی" : "Medicine Strip"}</span>
          </button>

          <button
            type="button"
            disabled={analyzing}
            onClick={() => handleModeChange("prescription")}
            className={`inline-flex items-center justify-center gap-2 rounded-xl px-4 py-2.5 text-sm font-semibold transition-colors ${
              scanMode === "prescription"
                ? "bg-teal-600 text-white shadow-xs"
                : "bg-slate-100 text-slate-700 hover:bg-slate-200"
            }`}
          >
            <FileText className="h-4 w-4" />
            <span>{isUrdu ? "ڈاکٹر کا نسخہ" : "Doctor's Prescription (نسخہ)"}</span>
          </button>
        </div>

        <p dir={isUrdu ? "rtl" : undefined} className="px-2 text-xs text-slate-500">
          {scanMode === "strip"
            ? isUrdu
              ? "آگے اور پیچھے دونوں اطراف کی تصویر کی تصدیق کی سہولت"
              : "Supports dual-side verification (printed label + front blister)"
            : isUrdu
              ? "نسخے کی ادویات اور انگریزی/اردو اوقات کار نکالتا ہے"
              : "Extracts prescribed medicines & bilingual English/Urdu timing"}
        </p>
      </div>

      {!scanResponse && (
        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs sm:p-6">
          <div
            onDragOver={(e) => {
              e.preventDefault();
              setDragActive(true);
            }}
            onDragLeave={(e) => {
              e.preventDefault();
              setDragActive(false);
            }}
            onDrop={(e) => {
              e.preventDefault();
              setDragActive(false);
              const droppedFile = e.dataTransfer?.files?.[0];
              if (droppedFile) processFile(droppedFile, false);
            }}
            className={`rounded-2xl border-2 border-dashed p-6 text-center transition-colors sm:p-10 ${
              dragActive
                ? "border-teal-500 bg-teal-50/60"
                : "border-slate-300 bg-slate-50/70 hover:border-teal-400"
            }`}
          >
            {previewData ? (
              <div className="mx-auto max-w-2xl space-y-5">
                <div
                  className={`grid gap-4 ${
                    scanMode === "strip"
                      ? "sm:grid-cols-2"
                      : "grid-cols-1 max-w-md mx-auto"
                  }`}
                >
                  {/* Primary Photo Card */}
                  <div className="rounded-xl border border-slate-200 bg-white p-3 shadow-xs">
                    <p className="mb-2 text-xs font-semibold text-slate-700">
                      {scanMode === "strip"
                        ? "Printed Label / Back Side (Primary)"
                        : "Prescription Photo"}
                    </p>
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img
                      src={previewData.previewUrl}
                      alt="Primary upload preview"
                      className="mx-auto max-h-60 w-auto rounded-lg object-contain"
                    />
                  </div>

                  {/* Optional Front / Tablet Side Slot (Strip mode only) */}
                  {scanMode === "strip" && (
                    <div className="flex flex-col justify-center rounded-xl border border-dashed border-slate-300 bg-slate-50/80 p-3">
                      {secondaryData ? (
                        <div className="relative">
                          <div className="mb-2 flex items-center justify-between">
                            <span className="text-xs font-semibold text-teal-800">
                              Front / Tablet Side (Attached)
                            </span>
                            <button
                              type="button"
                              disabled={analyzing}
                              onClick={() => setSecondaryData(null)}
                              aria-label="Remove front side photo"
                              className="rounded-md p-1 text-slate-500 hover:bg-slate-200 hover:text-slate-800"
                            >
                              <X className="h-3.5 w-3.5" />
                            </button>
                          </div>
                          {/* eslint-disable-next-line @next/next/no-img-element */}
                          <img
                            src={secondaryData.previewUrl}
                            alt="Front tablet side preview"
                            className="mx-auto max-h-60 w-auto rounded-lg object-contain"
                          />
                        </div>
                      ) : (
                        <div className="py-6 text-center">
                          <div className="mx-auto flex h-10 w-10 items-center justify-center rounded-xl bg-teal-50 text-teal-700">
                            <Plus className="h-5 w-5" />
                          </div>
                          <p className="mt-2.5 text-xs font-bold text-slate-800">
                            Add Front / Tablet Side (Optional)
                          </p>
                          <p className="mt-1 text-[11px] text-slate-500">
                            Cross-checks tablet blister &amp; packaging authenticity
                          </p>
                          <div className="mt-3 flex flex-wrap justify-center gap-2">
                            <button
                              type="button"
                              disabled={analyzing || compressing}
                              onClick={() => secondaryFileInputRef.current?.click()}
                              className="inline-flex items-center gap-1 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-100"
                            >
                              <UploadCloud className="h-3.5 w-3.5" />
                              <span>Upload Front</span>
                            </button>
                            <button
                              type="button"
                              disabled={analyzing || compressing}
                              onClick={() => secondaryCameraInputRef.current?.click()}
                              className="inline-flex items-center gap-1 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-100"
                            >
                              <Camera className="h-3.5 w-3.5" />
                              <span>Camera</span>
                            </button>
                          </div>
                        </div>
                      )}
                    </div>
                  )}
                </div>

                <div className="flex flex-wrap items-center justify-center gap-3">
                  <button
                    type="button"
                    onClick={handleAnalyze}
                    disabled={analyzing || compressing}
                    className="inline-flex items-center gap-2 rounded-xl bg-teal-600 px-5 py-2.5 text-sm font-semibold text-white shadow-sm transition-colors hover:bg-teal-700 disabled:opacity-60"
                  >
                    {analyzing ? (
                      <>
                        <Loader2 className="h-4 w-4 animate-spin" />
                        <span>
                          {scanMode === "prescription"
                            ? "Reading Prescription..."
                            : "Verifying medicine..."}
                        </span>
                      </>
                    ) : (
                      <>
                        <ScanLine className="h-4 w-4" />
                        <span>
                          {scanMode === "prescription"
                            ? "Read Prescription with AI"
                            : "Verify with Gemini Vision"}
                        </span>
                      </>
                    )}
                  </button>

                  <button
                    type="button"
                    onClick={handleReset}
                    disabled={analyzing}
                    className="inline-flex items-center gap-2 rounded-xl border border-slate-300 bg-white px-4 py-2.5 text-sm font-semibold text-slate-700 hover:bg-slate-100 disabled:opacity-50"
                  >
                    <RotateCcw className="h-4 w-4" />
                    <span>Choose Different Photo</span>
                  </button>
                </div>
              </div>
            ) : (
              <div className="mx-auto max-w-md">
                <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-teal-50 text-teal-700">
                  {compressing ? (
                    <Loader2 className="h-7 w-7 animate-spin" />
                  ) : scanMode === "prescription" ? (
                    <FileText className="h-7 w-7" />
                  ) : (
                    <UploadCloud className="h-7 w-7" />
                  )}
                </div>

                <h2 className="mt-4 text-lg font-bold text-slate-900">
                  {compressing
                    ? "Compressing photo..."
                    : scanMode === "prescription"
                      ? isUrdu
                        ? "ڈاکٹر کا نسخہ اپ لوڈ کریں"
                        : "Upload a doctor's prescription (نسخہ)"
                      : isUrdu
                        ? "دوا کی پٹی کی تصویر اپ لوڈ کریں"
                        : "Drop a medicine strip photo here"}
                </h2>
                <p
                  dir={isUrdu ? "rtl" : undefined}
                  className="mt-1.5 text-sm text-slate-600"
                >
                  {scanMode === "prescription"
                    ? isUrdu
                      ? "نسخے کی صاف اور روشن تصویر لیں، دوا چیک ادویات اور اردو اوقات کار نکال دے گا۔"
                      : "Take a bright, flat photo of the handwritten or printed Rx slip. DawaCheck extracts medicines, timings, and Urdu instructions."
                    : isUrdu
                      ? "دوا کا نام، فارمولا، بیچ اور تاریخِ تنسیخ واضح طور پر تصویر میں دکھائیں۔"
                      : "Photograph the printed medicine name, salt, batch code, and expiry date clearly. You can add the front tablet side next."}
                </p>

                <div className="mt-6 flex flex-wrap items-center justify-center gap-3">
                  <button
                    type="button"
                    onClick={() => fileInputRef.current?.click()}
                    disabled={compressing || analyzing}
                    className="inline-flex items-center gap-2 rounded-xl bg-teal-600 px-4 py-2.5 text-sm font-semibold text-white shadow-sm transition-colors hover:bg-teal-700 disabled:opacity-60"
                  >
                    <UploadCloud className="h-4 w-4" />
                    <span>{isUrdu ? "تصویر اپ لوڈ کریں" : "Upload Photo"}</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => cameraInputRef.current?.click()}
                    disabled={compressing || analyzing}
                    className="inline-flex items-center gap-2 rounded-xl border border-slate-300 bg-white px-4 py-2.5 text-sm font-semibold text-slate-700 transition-colors hover:bg-slate-100 disabled:opacity-60"
                  >
                    <Camera className="h-4 w-4" />
                    <span>{isUrdu ? "کیمرہ استعمال کریں" : "Take Photo"}</span>
                  </button>
                </div>
              </div>
            )}

            {/* Hidden File Inputs */}
            <input
              ref={fileInputRef}
              type="file"
              accept="image/*"
              onChange={(e) => processFile(e.target.files?.[0], false)}
              className="hidden"
            />
            <input
              ref={cameraInputRef}
              type="file"
              accept="image/*"
              capture="environment"
              onChange={(e) => processFile(e.target.files?.[0], false)}
              className="hidden"
            />
            <input
              ref={secondaryFileInputRef}
              type="file"
              accept="image/*"
              onChange={(e) => processFile(e.target.files?.[0], true)}
              className="hidden"
            />
            <input
              ref={secondaryCameraInputRef}
              type="file"
              accept="image/*"
              capture="environment"
              onChange={(e) => processFile(e.target.files?.[0], true)}
              className="hidden"
            />
          </div>

          {/* Optional "Or type medicine name" Quick Input */}
          {scanMode === "strip" && (
            <form
              onSubmit={handleNameLookup}
              className="mt-4 flex flex-col gap-2.5 rounded-xl border border-slate-200 bg-slate-50/70 p-3.5 sm:flex-row sm:items-center"
            >
              <label
                htmlFor="quick-medicine-name"
                className="shrink-0 text-xs font-bold text-slate-700"
              >
                {isUrdu ? "یا دوا کا نام لکھیں:" : "Or type medicine name:"}
              </label>
              <div className="relative flex-1">
                <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                <input
                  id="quick-medicine-name"
                  type="text"
                  value={medicineQuery}
                  disabled={analyzing}
                  onChange={(e) => setMedicineQuery(e.target.value)}
                  placeholder="e.g., Panadol Extra, Augmentin 625mg, Risek 20mg, Brufen..."
                  className="w-full rounded-xl border border-slate-300 bg-white py-2 pl-9 pr-3 text-sm text-slate-900 placeholder:text-slate-400 focus:border-teal-600 focus:outline-none"
                />
              </div>
              <button
                type="submit"
                disabled={analyzing || compressing || medicineQuery.trim().length < 2}
                className="inline-flex shrink-0 items-center justify-center gap-1.5 rounded-xl bg-slate-900 px-4 py-2 text-xs font-semibold text-white transition-colors hover:bg-slate-800 disabled:opacity-50"
              >
                {analyzing ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : (
                  <Search className="h-3.5 w-3.5" />
                )}
                <span>{isUrdu ? "نام سے چیک کریں" : "Verify Name"}</span>
              </button>
            </form>
          )}

          {(compressing || analyzing) && (
            <div className="mt-5 rounded-xl border border-teal-200 bg-teal-50/70 p-4">
              <div className="flex items-center gap-2.5 text-sm font-semibold text-teal-900">
                <Loader2 className="h-4 w-4 animate-spin text-teal-700" />
                <span>
                  {compressing ? "Compressing photo..." : loadingSteps[stepIndex]}
                </span>
              </div>
              <div className="mt-3 grid gap-2 sm:grid-cols-3">
                {loadingSteps.map((label, idx) => {
                  const activeIdx = compressing ? 0 : stepIndex;
                  const done = !compressing && idx < activeIdx;
                  const current = idx === activeIdx;
                  return (
                    <div
                      key={label}
                      className={`flex items-center gap-2 rounded-lg px-3 py-2 text-xs font-medium ${
                        done
                          ? "bg-emerald-100/80 text-emerald-900"
                          : current
                            ? "bg-white text-teal-900 ring-1 ring-teal-300"
                            : "bg-white/60 text-slate-500"
                      }`}
                    >
                      {done ? (
                        <CheckCircle2 className="h-3.5 w-3.5 shrink-0 text-emerald-600" />
                      ) : current ? (
                        <Loader2 className="h-3.5 w-3.5 shrink-0 animate-spin text-teal-600" />
                      ) : (
                        <span className="h-2 w-2 shrink-0 rounded-full bg-slate-300" />
                      )}
                      <span>{label}</span>
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {error && (
            <div
              role="alert"
              className="mt-5 flex items-start gap-2.5 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800"
            >
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-red-600" />
              <span>{error}</span>
            </div>
          )}
        </div>
      )}

      {scanResponse && (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <p className="inline-flex items-center gap-2 text-sm font-semibold text-emerald-700">
              <CheckCircle2 className="h-4 w-4" />
              <span>
                {scanResponse.cached
                  ? "Loaded instantly from your SHA-256 Scan Cache"
                  : isPrescriptionResult
                    ? "Prescription extracted and saved to History"
                    : "Verification saved to your Scan History"}
              </span>
            </p>
            <button
              type="button"
              onClick={handleReset}
              className="inline-flex items-center gap-2 rounded-xl border border-slate-300 bg-white px-4 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-100"
            >
              <RotateCcw className="h-4 w-4" />
              <span>
                {isPrescriptionResult
                  ? "Scan Another Prescription"
                  : "Scan Another Medicine"}
              </span>
            </button>
          </div>

          {isPrescriptionResult ? (
            <PrescriptionResultCard
              prescription={
                scanResponse.prescription || scanResponse.scan?.prescriptionData
              }
              imagePreview={scanResponse.scan?.imagePreview || ""}
              sourceScanId={scanResponse.scan?._id}
              initialLanguage={activeLang}
              activeLanguage={activeLang}
              onLanguageChange={handleLanguageSelect}
            />
          ) : (
            <ScanResultCard
              scan={scanResponse.scan}
              initialLanguage={activeLang}
              activeLanguage={activeLang}
              onLanguageChange={handleLanguageSelect}
            />
          )}
        </div>
      )}
    </div>
  );
}
