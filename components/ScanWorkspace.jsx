"use client";

import { useEffect, useRef, useState } from "react";
import {
  AlarmClock,
  AlertCircle,
  Camera,
  CheckCircle2,
  FileText,
  FlaskConical,
  Loader2,
  MapPin,
  Pill,
  Plus,
  RotateCcw,
  ScanLine,
  Search,
  ShieldAlert,
  ShieldCheck,
  UploadCloud,
  X,
} from "lucide-react";
import GenericFinder from "@/components/GenericFinder";
import InteractionChecker from "@/components/InteractionChecker";
import MedicineAvailability from "@/components/MedicineAvailability";
import MedicineReminder from "@/components/MedicineReminder";
import PrescriptionResultCard from "@/components/PrescriptionResultCard";
import ScanResultCard from "@/components/ScanResultCard";
import { useDawaLanguage, useDawaReminders } from "@/lib/preferences";

const STRIP_LOADING_STEPS = [
  "Compressing photo...",
  "High-contrast OCR scan...",
  "Verifying clinical safety...",
  "Preparing English & Urdu slip...",
];

const RX_LOADING_STEPS = [
  "Compressing photo...",
  "High-contrast Rx OCR...",
  "Decoding dosages & timings...",
  "Preparing English & Urdu slip...",
];

const WORKSPACE_TABS = [
  { id: "scan", en: "Scan Medicine", ur: "دوا اسکین", icon: ScanLine },
  { id: "reminders", en: "Medication Schedule", ur: "اوقات", icon: AlarmClock },
  { id: "interactions", en: "Interactions", ur: "تضاد", icon: ShieldAlert },
  { id: "generics", en: "Generic Substitutes", ur: "متبادل دوا", icon: FlaskConical },
  { id: "availability", en: "Stock & Price", ur: "دستیابی", icon: MapPin },
];

const QUICK_CHIPS = ["Diabetrol", "Panadol", "Augmentin", "Risek", "Brufen"];

function applySharpenPass(ctx, width, height) {
  try {
    const src = ctx.getImageData(0, 0, width, height);
    const dst = ctx.createImageData(width, height);
    const s = src.data;
    const d = dst.data;
    // Fast 5-tap unsharp-like center boost (weight 0.25) preserving color & crisp text edges
    for (let y = 1; y < height - 1; y += 1) {
      const rowOffset = y * width;
      for (let x = 1; x < width - 1; x += 1) {
        const idx = (rowOffset + x) * 4;
        const up = idx - width * 4;
        const down = idx + width * 4;
        const left = idx - 4;
        const right = idx + 4;
        for (let c = 0; c < 3; c += 1) {
          const avgNeighbors =
            (s[up + c] + s[down + c] + s[left + c] + s[right + c]) * 0.25;
          const sharpened = s[idx + c] + (s[idx + c] - avgNeighbors) * 0.45;
          d[idx + c] = sharpened < 0 ? 0 : sharpened > 255 ? 255 : sharpened;
        }
        d[idx + 3] = s[idx + 3];
      }
    }
    ctx.putImageData(dst, 0, 0);
  } catch {
    // Skip sharpen if memory/canvas security prevents pixel read
  }
}

function resizeToJpegDataUrl(img, maxDim, quality, { enhance = false } = {}) {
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
  if (enhance) {
    ctx.filter = "contrast(118%) brightness(103%) saturate(95%)";
  }
  ctx.drawImage(img, 0, 0, width, height);
  ctx.filter = "none";

  if (enhance && width * height <= 2_600_000) {
    applySharpenPass(ctx, width, height);
  }

  return canvas.toDataURL("image/jpeg", quality);
}

function compressMedicineImage(file) {
  return new Promise((resolve, reject) => {
    const objectUrl = URL.createObjectURL(file);
    const img = new Image();

    img.onload = () => {
      try {
        let aiDataUrl = resizeToJpegDataUrl(img, 1600, 0.8, { enhance: true });
        let base64 = aiDataUrl.split(",")[1] || "";

        if (base64.length > 480_000) {
          aiDataUrl = resizeToJpegDataUrl(img, 1280, 0.72, { enhance: true });
          base64 = aiDataUrl.split(",")[1] || "";
        }
        if (base64.length > 480_000) {
          aiDataUrl = resizeToJpegDataUrl(img, 960, 0.62, { enhance: true });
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

/**
 * Upscales small packaging text up to 1600px, converts to grayscale, and boosts contrast
 * before running browser Tesseract OCR so small foil stamps read reliably.
 */
function preprocessForOcr(imageUrl) {
  return new Promise((resolve) => {
    const img = new Image();
    img.onload = () => {
      try {
        const maxSide = Math.max(img.width, img.height);
        const scale =
          maxSide < 1200
            ? Math.min(2.2, 1600 / Math.max(1, maxSide))
            : maxSide > 1600
              ? 1600 / maxSide
              : 1;
        const w = Math.max(1, Math.round(img.width * scale));
        const h = Math.max(1, Math.round(img.height * scale));

        const canvas = document.createElement("canvas");
        canvas.width = w;
        canvas.height = h;
        const ctx = canvas.getContext("2d");
        if (!ctx) {
          resolve(imageUrl);
          return;
        }

        ctx.fillStyle = "#ffffff";
        ctx.fillRect(0, 0, w, h);
        ctx.filter = "grayscale(100%) contrast(155%) brightness(105%)";
        ctx.drawImage(img, 0, 0, w, h);
        ctx.filter = "none";

        resolve(canvas.toDataURL("image/png"));
      } catch {
        resolve(imageUrl);
      }
    };
    img.onerror = () => resolve(imageUrl);
    img.src = imageUrl;
  });
}

async function runClientOcrWithTimeout(imageSource, timeoutMs = 8000) {
  if (!imageSource) return "";

  let timeoutId;
  try {
    const enhancedDataUrl = await preprocessForOcr(imageSource);
    const tesseractModule = await import("tesseract.js");
    const Tesseract = tesseractModule.default || tesseractModule;

    const ocrPromise = Tesseract.recognize(enhancedDataUrl, "eng").then((res) =>
      String(res?.data?.text || "")
        .replace(/\r\n/g, "\n")
        .replace(/[^\S\n]+/g, " ")
        .replace(/\n{3,}/g, "\n\n")
        .trim()
    );

    const timeoutPromise = new Promise((resolve) => {
      timeoutId = setTimeout(() => resolve(""), timeoutMs);
    });

    const text = await Promise.race([ocrPromise, timeoutPromise]);
    return String(text || "").slice(0, 4500);
  } catch {
    return "";
  } finally {
    if (timeoutId) clearTimeout(timeoutId);
  }
}

export default function ScanWorkspace({ preferredLanguage = "en" }) {
  const fileInputRef = useRef(null);
  const cameraInputRef = useRef(null);
  const secondaryFileInputRef = useRef(null);
  const secondaryCameraInputRef = useRef(null);

  const [activeLang, handleLanguageSelect] = useDawaLanguage(
    preferredLanguage === "ur" ? "ur" : "en"
  );
  const [reminders] = useDawaReminders();

  const [activeTab, setActiveTab] = useState("scan");
  const [scanMode, setScanMode] = useState("strip"); // "strip" | "prescription"
  const [dragActive, setDragActive] = useState(false);
  const [compressing, setCompressing] = useState(false);
  const [analyzing, setAnalyzing] = useState(false);
  const [stepIndex, setStepIndex] = useState(0);

  const [previewData, setPreviewData] = useState(null);
  const [secondaryData, setSecondaryData] = useState(null);
  const [medicineQuery, setMedicineQuery] = useState("");
  const [ocrSnippet, setOcrSnippet] = useState("");
  const [error, setError] = useState("");
  const [scanResponse, setScanResponse] = useState(null);

  const loadingSteps =
    scanMode === "prescription" ? RX_LOADING_STEPS : STRIP_LOADING_STEPS;

  useEffect(() => {
    if (!analyzing) return;
    const timer = setInterval(() => {
      setStepIndex((prev) =>
        prev < loadingSteps.length - 1 ? prev + 1 : prev
      );
    }, 1400);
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
    setOcrSnippet("");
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
    setOcrSnippet("");
    setError("");
  }

  async function handleAnalyze() {
    if (!previewData || analyzing) return;

    setError("");
    setAnalyzing(true);
    setStepIndex(1); // High-contrast OCR scan

    try {
      const extractedOcr = await runClientOcrWithTimeout(
        previewData.previewUrl,
        8000
      );
      if (extractedOcr) {
        setOcrSnippet(extractedOcr);
      }

      setStepIndex(2); // Verifying clinical safety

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
          ocrText: extractedOcr,
        }),
      });

      const data = await response.json().catch(() => ({}));

      if (!response.ok) {
        setError(
          data.error ||
            "Please try a clearer photo or type the medicine name below for instant guidance."
        );
        return;
      }

      setScanResponse(data);
    } catch {
      setError("Connection interrupted. Please type the medicine name below for offline guidance.");
    } finally {
      setAnalyzing(false);
    }
  }

  async function runNameLookup(rawName) {
    const cleanName = String(rawName || "").trim();
    if (cleanName.length < 2 || analyzing) {
      setError("Please type at least 2 characters of a medicine name.");
      return;
    }

    setError("");
    setScanResponse(null);
    setOcrSnippet("");
    setAnalyzing(true);
    setStepIndex(2);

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

  function handleNameLookup(event) {
    event.preventDefault();
    runNameLookup(medicineQuery);
  }

  function handleReset() {
    setPreviewData(null);
    setSecondaryData(null);
    setScanResponse(null);
    setMedicineQuery("");
    setOcrSnippet("");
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
  const activeRemindersCount = reminders.filter((r) => r.active).length;

  const hudBrand =
    scanResponse?.scan?.medicineName ||
    medicineQuery.trim() ||
    (previewData?.fileName ? previewData.fileName.replace(/\.[^.]+$/, "") : "Pending Scan");
  const hudSalt =
    scanResponse?.scan?.genericFormula ||
    (scanMode === "prescription" ? "Multi-Drug Rx" : "Auto-Detect");
  const hudPackExp =
    scanResponse?.scan?.expiryDate ||
    (previewData ? "Ready for OCR" : "Verify EXP");

  return (
    <div className="space-y-5">
      {/* 2. Horizontal Pharmacy Navigation Pill Bar */}
      <div
        role="tablist"
        aria-label="DawaCheck clinical workspace tabs"
        className="no-scrollbar flex items-center gap-2 overflow-x-auto pb-1 print:hidden"
      >
        {WORKSPACE_TABS.map(({ id, en, ur, icon: Icon }) => {
          const isActive = activeTab === id;
          return (
            <button
              key={id}
              type="button"
              role="tab"
              aria-selected={isActive}
              onClick={() => setActiveTab(id)}
              className={`inline-flex shrink-0 items-center gap-2 rounded-full border px-4 py-2 text-xs font-bold transition-all sm:text-sm ${
                isActive
                  ? "border-[#0B4B3E] bg-[#0B4B3E] text-white shadow-xs dark:border-[#10B981] dark:bg-[#0B4B3E]"
                  : "border-[#E2E8F0] bg-white text-[#0F2922] hover:bg-[#EAF5F2] dark:border-[#163830] dark:bg-[#0D2620] dark:text-emerald-100 dark:hover:bg-[#14352D]"
              }`}
            >
              <Icon
                className={`h-4 w-4 shrink-0 ${
                  isActive
                    ? "text-[#10B981]"
                    : "text-[#0B4B3E] dark:text-emerald-400"
                }`}
              />
              <span>{isUrdu ? `${en} • ${ur}` : `${en} / ${ur}`}</span>
              {id === "reminders" && activeRemindersCount > 0 && (
                <span className="rounded-full bg-[#10B981] px-1.5 py-0.5 font-mono text-[10px] font-bold text-[#07352B]">
                  {activeRemindersCount}
                </span>
              )}
            </button>
          );
        })}
      </div>

      {/* TAB 1: Scan Medicine / Viewfinder Dock */}
      {activeTab === "scan" && (
        <div className="space-y-5">
          {!scanResponse && (
            <section className="card-apothecary overflow-hidden rounded-3xl border border-[#E2E8F0] bg-white dark:border-[#163830] dark:bg-[#0D2620]">
              {/* Mode Sub-Toggle Header */}
              <div className="flex flex-col gap-3 border-b border-[#E2E8F0] px-4 py-3.5 dark:border-[#163830] sm:flex-row sm:items-center sm:justify-between sm:px-6">
                <div className="grid grid-cols-2 gap-2 sm:inline-flex">
                  <button
                    type="button"
                    disabled={analyzing}
                    onClick={() => handleModeChange("strip")}
                    className={`inline-flex items-center justify-center gap-2 rounded-full px-4 py-2 text-xs font-bold transition-colors sm:text-sm ${
                      scanMode === "strip"
                        ? "bg-[#0B4B3E] text-white"
                        : "bg-[#F1F5F3] text-[#475E57] hover:bg-[#EAF5F2] dark:bg-[#071A16] dark:text-emerald-200"
                    }`}
                  >
                    <Pill className="h-3.5 w-3.5 text-[#10B981]" />
                    <span>{isUrdu ? "دوا کی پٹی / باکس" : "Medicine Strip / Box"}</span>
                  </button>

                  <button
                    type="button"
                    disabled={analyzing}
                    onClick={() => handleModeChange("prescription")}
                    className={`inline-flex items-center justify-center gap-2 rounded-full px-4 py-2 text-xs font-bold transition-colors sm:text-sm ${
                      scanMode === "prescription"
                        ? "bg-[#0B4B3E] text-white"
                        : "bg-[#F1F5F3] text-[#475E57] hover:bg-[#EAF5F2] dark:bg-[#071A16] dark:text-emerald-200"
                    }`}
                  >
                    <FileText className="h-3.5 w-3.5 text-[#10B981]" />
                    <span>{isUrdu ? "ڈاکٹر کا نسخہ" : "Doctor Prescription"}</span>
                  </button>
                </div>

                <span className="font-mono text-[11px] font-semibold uppercase tracking-wider text-[#047857] dark:text-emerald-400">
                  {isUrdu ? "آف لائن OCR + کلاؤڈ وژن فعال" : "HIGH-CONTRAST OCR + VISION READY"}
                </span>
              </div>

              <div className="p-4 sm:p-6">
                {/* 3. Medicine Inspection Viewfinder */}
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
                  className={`grid gap-4 ${
                    scanMode === "strip" ? "md:grid-cols-12" : "grid-cols-1"
                  }`}
                >
                  {/* Primary Curved Diagnostic Viewport */}
                  <div
                    className={`relative overflow-hidden rounded-2xl border-2 p-4 transition-colors ${
                      scanMode === "strip" ? "md:col-span-8" : "w-full"
                    } ${
                      dragActive
                        ? "border-[#10B981] bg-[#0B4B3E]"
                        : "border-[#0B4B3E]/30 bg-[#07352B]"
                    }`}
                  >
                    {/* Emerald Corner Alignment Brackets */}
                    <span className="pointer-events-none absolute left-3 top-3 h-5 w-5 rounded-tl-md border-l-2 border-t-2 border-[#10B981]" />
                    <span className="pointer-events-none absolute right-3 top-3 h-5 w-5 rounded-tr-md border-r-2 border-t-2 border-[#10B981]" />
                    <span className="pointer-events-none absolute bottom-3 left-3 h-5 w-5 rounded-bl-md border-b-2 border-l-2 border-[#10B981]" />
                    <span className="pointer-events-none absolute bottom-3 right-3 h-5 w-5 rounded-br-md border-b-2 border-r-2 border-[#10B981]" />

                    {/* Top Viewfinder Status Pills */}
                    <div className="relative z-10 mb-3 flex flex-wrap items-center justify-between gap-2">
                      <span className="inline-flex items-center gap-1.5 rounded-full bg-[#EAF5F2]/95 px-2.5 py-1 text-[11px] font-bold text-[#063B30]">
                        <ShieldCheck className="h-3.5 w-3.5 text-[#047857]" />
                        <span>DRAP Clinical Vision</span>
                      </span>
                      <span className="rounded-full bg-[#0B4B3E] px-2.5 py-1 font-mono text-[11px] font-semibold text-[#10B981] ring-1 ring-[#10B981]/40">
                        {previewData ? "READY • 1600PX CONTRAST+" : "VISION + SHARPEN READY"}
                      </span>
                    </div>

                    {previewData ? (
                      <div className="relative mx-auto flex min-h-[210px] items-center justify-center overflow-hidden rounded-xl bg-black/25 p-2">
                        {/* Sweeping Emerald Laser Line */}
                        <div className="laser-line pointer-events-none absolute inset-x-4 h-0.5 bg-gradient-to-r from-transparent via-[#10B981] to-transparent shadow-[0_0_12px_#10B981]" />
                        {/* eslint-disable-next-line @next/next/no-img-element */}
                        <img
                          src={previewData.previewUrl}
                          alt="Medicine diagnostic preview"
                          className="relative z-10 max-h-56 w-auto rounded-lg object-contain"
                        />
                        <button
                          type="button"
                          disabled={analyzing}
                          onClick={handleReset}
                          aria-label="Clear uploaded photo"
                          className="absolute right-2 top-2 z-20 inline-flex h-8 w-8 items-center justify-center rounded-full bg-black/60 text-white hover:bg-black/80"
                        >
                          <RotateCcw className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    ) : (
                      <div className="relative flex min-h-[210px] flex-col items-center justify-center px-3 py-6 text-center">
                        <div className="laser-line pointer-events-none absolute inset-x-6 h-0.5 bg-gradient-to-r from-transparent via-[#10B981]/70 to-transparent" />
                        <div className="relative z-10 flex h-12 w-12 items-center justify-center rounded-2xl bg-[#0B4B3E] text-[#10B981] ring-1 ring-[#10B981]/30">
                          {compressing ? (
                            <Loader2 className="h-6 w-6 animate-spin" />
                          ) : scanMode === "prescription" ? (
                            <FileText className="h-6 w-6" />
                          ) : (
                            <ScanLine className="h-6 w-6" />
                          )}
                        </div>
                        <h2 className="relative z-10 mt-3 font-editorial text-lg font-bold text-white">
                          {compressing
                            ? "Compressing photo..."
                            : scanMode === "prescription"
                              ? isUrdu
                                ? "ڈاکٹر کا نسخہ اسکین کریں"
                                : "Scan Handwritten or Printed Prescription"
                              : isUrdu
                                ? "دوا کی پٹی یا باکس کی تصویر لیں"
                                : "Align Medicine Strip or Box Label"}
                        </h2>
                        <p
                          dir={isUrdu ? "rtl" : undefined}
                          className="relative z-10 mt-1 max-w-sm text-xs text-emerald-100/80"
                        >
                          {scanMode === "prescription"
                            ? isUrdu
                              ? "صاف روشنی میں تصویر اپ لوڈ کریں؛ خودکار OCR اور انگریزی/اردو رہنمائی فوری تیار ہوگی۔"
                              : "Capture clinic Rx slip in bright light for automatic medicine & schedule extraction."
                            : isUrdu
                              ? "نام، فارمولا، بیچ اور میعاد کی تاریخ واضح رکھیں۔"
                              : "Center brand name, active salt, and EXP stamp inside the emerald brackets."}
                        </p>

                        <div className="relative z-10 mt-4 flex flex-wrap justify-center gap-2.5">
                          <button
                            type="button"
                            onClick={() => fileInputRef.current?.click()}
                            disabled={compressing || analyzing}
                            className="inline-flex items-center gap-1.5 rounded-full bg-[#10B981] px-4 py-2 text-xs font-bold text-[#07352B] shadow-xs transition-colors hover:bg-emerald-300 disabled:opacity-60"
                          >
                            <UploadCloud className="h-3.5 w-3.5" />
                            <span>{isUrdu ? "تصویر اپ لوڈ" : "Upload Photo"}</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => cameraInputRef.current?.click()}
                            disabled={compressing || analyzing}
                            className="inline-flex items-center gap-1.5 rounded-full border border-emerald-400/50 bg-[#0B4B3E] px-4 py-2 text-xs font-bold text-white transition-colors hover:bg-emerald-900 disabled:opacity-60"
                          >
                            <Camera className="h-3.5 w-3.5 text-[#10B981]" />
                            <span>{isUrdu ? "کیمرہ" : "Take Photo"}</span>
                          </button>
                        </div>
                      </div>
                    )}
                  </div>

                  {/* Secondary Slot: Add Tablet / Box Back (Optional) */}
                  {scanMode === "strip" && (
                    <div className="md:col-span-4 flex flex-col justify-center rounded-2xl border-2 border-dashed border-[#E2E8F0] bg-[#F1F5F3] p-4 text-center dark:border-[#163830] dark:bg-[#09201B]">
                      {secondaryData ? (
                        <div className="relative">
                          <div className="mb-2 flex items-center justify-between">
                            <span className="text-[11px] font-bold text-[#0B4B3E] dark:text-emerald-300">
                              Tablet / Box Back Attached
                            </span>
                            <button
                              type="button"
                              disabled={analyzing}
                              onClick={() => setSecondaryData(null)}
                              aria-label="Remove secondary side"
                              className="rounded-full p-1 text-[#475E57] hover:bg-white dark:text-emerald-200 dark:hover:bg-[#0D2620]"
                            >
                              <X className="h-3.5 w-3.5" />
                            </button>
                          </div>
                          {/* eslint-disable-next-line @next/next/no-img-element */}
                          <img
                            src={secondaryData.previewUrl}
                            alt="Secondary medicine box side"
                            className="mx-auto max-h-44 w-auto rounded-lg object-contain"
                          />
                        </div>
                      ) : (
                        <div className="py-4">
                          <div className="mx-auto flex h-10 w-10 items-center justify-center rounded-full bg-[#EAF5F2] text-[#0B4B3E] dark:bg-[#0D2620] dark:text-[#10B981]">
                            <Plus className="h-5 w-5" />
                          </div>
                          <p className="mt-2.5 text-xs font-bold text-[#0F2922] dark:text-white">
                            {isUrdu ? "دوسری طرف (اختیاری)" : "Add Tablet / Box Back (Optional)"}
                          </p>
                          <p className="mt-1 text-[11px] leading-relaxed text-[#475E57] dark:text-emerald-200/75">
                            {isUrdu
                              ? "فوائل اور گولی کی اصل تصدیق کے لیے"
                              : "Cross-check foil embossing and front blister"}
                          </p>
                          <div className="mt-3 flex flex-wrap justify-center gap-2">
                            <button
                              type="button"
                              disabled={analyzing || compressing}
                              onClick={() => secondaryFileInputRef.current?.click()}
                              className="inline-flex items-center gap-1 rounded-full border border-[#E2E8F0] bg-white px-3 py-1.5 text-[11px] font-bold text-[#0F2922] hover:bg-[#EAF5F2] dark:border-[#163830] dark:bg-[#0D2620] dark:text-emerald-100"
                            >
                              <UploadCloud className="h-3 w-3 text-[#0B4B3E] dark:text-[#10B981]" />
                              <span>Upload</span>
                            </button>
                            <button
                              type="button"
                              disabled={analyzing || compressing}
                              onClick={() => secondaryCameraInputRef.current?.click()}
                              className="inline-flex items-center gap-1 rounded-full border border-[#E2E8F0] bg-white px-3 py-1.5 text-[11px] font-bold text-[#0F2922] hover:bg-[#EAF5F2] dark:border-[#163830] dark:bg-[#0D2620] dark:text-emerald-100"
                            >
                              <Camera className="h-3 w-3 text-[#0B4B3E] dark:text-[#10B981]" />
                              <span>Camera</span>
                            </button>
                          </div>
                        </div>
                      )}
                    </div>
                  )}
                </div>

                {/* Connected 3-Column Clinical HUD Strip */}
                <div className="mt-4 grid grid-cols-3 gap-2 rounded-2xl border border-[#10B981]/25 bg-[#EAF5F2] p-3 text-left dark:border-[#163830] dark:bg-[#0F332B]">
                  <div className="min-w-0">
                    <p className="text-[10px] font-bold uppercase tracking-wider text-[#047857] dark:text-emerald-400">
                      {isUrdu ? "برانڈ" : "Brand"}
                    </p>
                    <p className="mt-0.5 truncate text-xs font-bold text-[#063B30] dark:text-white">
                      {hudBrand}
                    </p>
                  </div>
                  <div className="min-w-0 border-x border-[#0B4B3E]/15 px-2 dark:border-emerald-500/20">
                    <p className="text-[10px] font-bold uppercase tracking-wider text-[#047857] dark:text-emerald-400">
                      {isUrdu ? "فعال فارمولا" : "Active Salt"}
                    </p>
                    <p className="mt-0.5 truncate text-xs font-bold text-[#063B30] dark:text-white">
                      {hudSalt}
                    </p>
                  </div>
                  <div className="min-w-0 pl-1">
                    <p className="text-[10px] font-bold uppercase tracking-wider text-[#047857] dark:text-emerald-400">
                      {isUrdu ? "پیک اور میعاد" : "Pack & Exp"}
                    </p>
                    <p className="mt-0.5 truncate font-mono text-xs font-bold text-[#063B30] dark:text-white">
                      {hudPackExp}
                    </p>
                  </div>
                </div>

                {/* Primary CTA Button */}
                {previewData && (
                  <button
                    type="button"
                    onClick={handleAnalyze}
                    disabled={analyzing || compressing}
                    className="mt-4 flex w-full items-center justify-center gap-2 rounded-2xl bg-[#0B4B3E] px-5 py-3.5 text-sm font-bold tracking-wide text-white shadow-sm transition-colors hover:bg-[#07352B] disabled:opacity-60 dark:bg-[#10B981] dark:text-[#071A16] dark:hover:bg-emerald-400"
                  >
                    {analyzing ? (
                      <>
                        <Loader2 className="h-4 w-4 animate-spin" />
                        <span>{loadingSteps[stepIndex]}</span>
                      </>
                    ) : (
                      <>
                        <ShieldCheck className="h-4 w-4 text-[#10B981] dark:text-[#071A16]" />
                        <span>
                          {scanMode === "prescription"
                            ? isUrdu
                              ? "نسخہ پڑھیں اور محفوظ بنائیں"
                              : "DECODE PRESCRIPTION & DRUG SAFETY"
                            : isUrdu
                              ? "دوا اور حفاظت کی تصدیق کریں"
                              : "VERIFY MEDICINE & DRUG SAFETY"}
                        </span>
                      </>
                    )}
                  </button>
                )}

                {/* Quick Text Lookup Bar & 1-Tap Chips */}
                <div className="mt-4 rounded-2xl border border-[#E2E8F0] bg-[#F9F8F5] p-3.5 dark:border-[#163830] dark:bg-[#071A16]">
                  <form
                    onSubmit={handleNameLookup}
                    className="flex flex-col gap-2 sm:flex-row sm:items-center"
                  >
                    <div className="relative flex-1">
                      <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[#475E57]" />
                      <input
                        id="quick-medicine-name"
                        type="text"
                        value={medicineQuery}
                        disabled={analyzing}
                        onChange={(e) => setMedicineQuery(e.target.value)}
                        placeholder={
                          isUrdu
                            ? "یا براہِ راست دوا کا نام لکھیں (مثلاً Diabetrol, Panadol, Risek)..."
                            : "Or type medicine / Rx name directly (e.g., Diabetrol, Panadol, Augmentin)..."
                        }
                        className="w-full rounded-xl border border-[#E2E8F0] bg-white py-2.5 pl-10 pr-3 text-sm text-[#0F2922] placeholder:text-[#475E57]/70 focus:border-[#0B4B3E] focus:outline-none dark:border-[#163830] dark:bg-[#0D2620] dark:text-white"
                      />
                    </div>
                    <button
                      type="submit"
                      disabled={
                        analyzing || compressing || medicineQuery.trim().length < 2
                      }
                      className="inline-flex shrink-0 items-center justify-center gap-1.5 rounded-xl bg-[#0B4B3E] px-4 py-2.5 text-xs font-bold text-white transition-colors hover:bg-[#07352B] disabled:opacity-50 dark:bg-[#10B981] dark:text-[#071A16]"
                    >
                      {analyzing ? (
                        <Loader2 className="h-3.5 w-3.5 animate-spin" />
                      ) : (
                        <Search className="h-3.5 w-3.5" />
                      )}
                      <span>{isUrdu ? "فوری چیک کریں" : "Instant Lookup"}</span>
                    </button>
                  </form>

                  <div className="mt-2.5 flex flex-wrap items-center gap-1.5">
                    <span className="text-[11px] font-bold text-[#475E57] dark:text-emerald-200/75">
                      {isUrdu ? "فوری نمونے:" : "Quick samples:"}
                    </span>
                    {QUICK_CHIPS.map((chip) => (
                      <button
                        key={chip}
                        type="button"
                        disabled={analyzing || compressing}
                        onClick={() => {
                          setMedicineQuery(chip);
                          runNameLookup(chip);
                        }}
                        className="rounded-full border border-[#E2E8F0] bg-white px-3 py-1 text-[11px] font-bold text-[#0B4B3E] transition-colors hover:bg-[#EAF5F2] dark:border-[#163830] dark:bg-[#0D2620] dark:text-emerald-300"
                      >
                        {chip}
                      </button>
                    ))}
                  </div>
                </div>

                {/* Progress Steps */}
                {(compressing || analyzing) && (
                  <div className="mt-4 rounded-2xl border border-[#10B981]/30 bg-[#EAF5F2] p-4 dark:border-[#163830] dark:bg-[#0F332B]">
                    <div className="flex items-center gap-2 text-sm font-bold text-[#063B30] dark:text-emerald-200">
                      <Loader2 className="h-4 w-4 animate-spin text-[#0B4B3E] dark:text-[#10B981]" />
                      <span>
                        {compressing ? "Compressing photo..." : loadingSteps[stepIndex]}
                      </span>
                    </div>
                    <div className="mt-3 grid gap-2 sm:grid-cols-2 lg:grid-cols-4">
                      {loadingSteps.map((label, idx) => {
                        const activeIdx = compressing ? 0 : stepIndex;
                        const done = !compressing && idx < activeIdx;
                        const current = idx === activeIdx;
                        return (
                          <div
                            key={label}
                            className={`flex items-center gap-2 rounded-xl px-3 py-2 text-xs font-semibold ${
                              done
                                ? "bg-white text-[#047857] dark:bg-[#071A16] dark:text-emerald-300"
                                : current
                                  ? "bg-white text-[#0B4B3E] ring-1 ring-[#10B981] dark:bg-[#0D2620] dark:text-white"
                                  : "bg-white/60 text-[#475E57] dark:bg-[#071A16]/50 dark:text-emerald-200/60"
                            }`}
                          >
                            {done ? (
                              <CheckCircle2 className="h-3.5 w-3.5 shrink-0 text-[#10B981]" />
                            ) : current ? (
                              <Loader2 className="h-3.5 w-3.5 shrink-0 animate-spin text-[#0B4B3E] dark:text-[#10B981]" />
                            ) : (
                              <span className="h-2 w-2 shrink-0 rounded-full bg-[#475E57]/40" />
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
                    className="mt-4 flex items-start gap-2.5 rounded-2xl border border-[#FCD34D] bg-[#FEF3C7] px-4 py-3 text-sm font-medium text-[#78350F] dark:border-amber-800 dark:bg-amber-950/50 dark:text-amber-200"
                  >
                    <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-[#D97706]" />
                    <span>{error}</span>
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
            </section>
          )}

          {scanResponse && (
            <div className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3 print:hidden">
                <div className="space-y-0.5">
                  <p className="inline-flex items-center gap-2 text-sm font-bold text-[#047857] dark:text-emerald-400">
                    <CheckCircle2 className="h-4 w-4" />
                    <span>
                      {scanResponse.cached
                        ? "Loaded instantly from SHA-256 Clinical Cache"
                        : isPrescriptionResult
                          ? "Prescription schedule decoded and saved"
                          : "Clinical verification saved to History"}
                    </span>
                  </p>
                  {ocrSnippet && (
                    <p className="font-mono text-[11px] text-[#475E57] dark:text-emerald-200/70">
                      OCR text captured ({ocrSnippet.slice(0, 52)}
                      {ocrSnippet.length > 52 ? "..." : ""})
                    </p>
                  )}
                </div>
                <button
                  type="button"
                  onClick={handleReset}
                  className="inline-flex items-center gap-2 rounded-full border border-[#E2E8F0] bg-white px-4 py-2 text-xs font-bold text-[#0B4B3E] hover:bg-[#EAF5F2] dark:border-[#163830] dark:bg-[#0D2620] dark:text-emerald-200"
                >
                  <RotateCcw className="h-3.5 w-3.5" />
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
                  key={scanResponse.scan?._id || scanResponse.scan?.medicineName}
                  scan={scanResponse.scan}
                  initialLanguage={activeLang}
                  activeLanguage={activeLang}
                  onLanguageChange={handleLanguageSelect}
                  onOpenReminders={() => setActiveTab("reminders")}
                  onScanUpdated={(nextScan) =>
                    setScanResponse((prev) =>
                      prev ? { ...prev, scan: nextScan } : prev
                    )
                  }
                />
              )}
            </div>
          )}
        </div>
      )}

      {/* TAB 2: Medication Schedule */}
      {activeTab === "reminders" && (
        <MedicineReminder
          activeLanguage={activeLang}
          prefillMedicine={scanResponse?.scan?.medicineName || ""}
        />
      )}

      {/* TAB 3: Interactions */}
      {activeTab === "interactions" && (
        <InteractionChecker activeLanguage={activeLang} />
      )}

      {/* TAB 4: Generic Substitutes */}
      {activeTab === "generics" && (
        <GenericFinder activeLanguage={activeLang} />
      )}

      {/* TAB 5: Stock & Price */}
      {activeTab === "availability" && (
        <MedicineAvailability activeLanguage={activeLang} />
      )}
    </div>
  );
}
