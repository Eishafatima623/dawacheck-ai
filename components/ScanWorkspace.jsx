"use client";

import { useEffect, useRef, useState } from "react";
import {
  AlertCircle,
  Camera,
  CheckCircle2,
  FileText,
  Loader2,
  Pill,
  Plus,
  RotateCcw,
  ScanLine,
  UploadCloud,
  X,
} from "lucide-react";
import PrescriptionResultCard from "@/components/PrescriptionResultCard";
import ScanResultCard from "@/components/ScanResultCard";

const STRIP_LOADING_STEPS = [
  "Reading packaging text...",
  "Checking expiry & batch...",
  "Generating English & Urdu guidance...",
];

const RX_LOADING_STEPS = [
  "Reading prescription handwriting...",
  "Decoding dosages & timings...",
  "Translating schedule into English & Urdu...",
];

function resizeToJpegDataUrl(img, maxWidth, quality) {
  const scale = img.width > maxWidth ? maxWidth / img.width : 1;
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
        const aiDataUrl = resizeToJpegDataUrl(img, 1024, 0.8);
        const thumbnailDataUrl = resizeToJpegDataUrl(img, 240, 0.7);
        const commaIndex = aiDataUrl.indexOf(",");
        const base64 = commaIndex !== -1 ? aiDataUrl.slice(commaIndex + 1) : aiDataUrl;
        URL.revokeObjectURL(objectUrl);
        resolve({
          imageBase64: base64,
          mimeType: "image/jpeg",
          thumbnailBase64: thumbnailDataUrl,
          previewUrl: aiDataUrl,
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

  const [scanMode, setScanMode] = useState("strip"); // "strip" | "prescription"
  const [dragActive, setDragActive] = useState(false);
  const [compressing, setCompressing] = useState(false);
  const [analyzing, setAnalyzing] = useState(false);
  const [stepIndex, setStepIndex] = useState(0);

  const [previewData, setPreviewData] = useState(null);
  const [secondaryData, setSecondaryData] = useState(null);
  const [error, setError] = useState("");
  const [scanResponse, setScanResponse] = useState(null);

  const loadingSteps =
    scanMode === "prescription" ? RX_LOADING_STEPS : STRIP_LOADING_STEPS;

  useEffect(() => {
    if (!analyzing) {
      return;
    }
    const timer = setInterval(() => {
      setStepIndex((prev) =>
        prev < loadingSteps.length - 1 ? prev + 1 : prev
      );
    }, 1800);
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
    setStepIndex(0);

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

  function handleReset() {
    setPreviewData(null);
    setSecondaryData(null);
    setScanResponse(null);
    setError("");
    if (fileInputRef.current) fileInputRef.current.value = "";
    if (cameraInputRef.current) cameraInputRef.current.value = "";
    if (secondaryFileInputRef.current) secondaryFileInputRef.current.value = "";
    if (secondaryCameraInputRef.current) secondaryCameraInputRef.current.value = "";
  }

  const isPrescriptionResult =
    scanResponse?.mode === "prescription" ||
    scanResponse?.scan?.scanType === "prescription";

  return (
    <div className="space-y-6">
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
            <span>Medicine Strip</span>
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
            <span>Doctor&apos;s Prescription (نسخہ)</span>
          </button>
        </div>

        <p className="px-2 text-xs text-slate-500">
          {scanMode === "strip"
            ? "Supports dual-side verification (printed label + front blister)"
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
                    scanMode === "strip" ? "sm:grid-cols-2" : "grid-cols-1 max-w-md mx-auto"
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
                            : "Analyzing Strip..."}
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
                  {scanMode === "prescription"
                    ? "Upload a doctor's prescription (نسخہ)"
                    : "Drop a medicine strip photo here"}
                </h2>
                <p className="mt-1.5 text-sm text-slate-600">
                  {scanMode === "prescription"
                    ? "Take a bright, flat photo of the handwritten or printed Rx slip. DawaCheck extracts medicines, timings, and Urdu instructions."
                    : "Photograph the printed medicine name, salt, batch code, and expiry date clearly. You can add the front tablet side next."}
                </p>

                <div className="mt-6 flex flex-wrap items-center justify-center gap-3">
                  <button
                    type="button"
                    onClick={() => fileInputRef.current?.click()}
                    disabled={compressing}
                    className="inline-flex items-center gap-2 rounded-xl bg-teal-600 px-4 py-2.5 text-sm font-semibold text-white shadow-sm transition-colors hover:bg-teal-700"
                  >
                    <UploadCloud className="h-4 w-4" />
                    <span>Upload Photo</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => cameraInputRef.current?.click()}
                    disabled={compressing}
                    className="inline-flex items-center gap-2 rounded-xl border border-slate-300 bg-white px-4 py-2.5 text-sm font-semibold text-slate-700 transition-colors hover:bg-slate-100"
                  >
                    <Camera className="h-4 w-4" />
                    <span>Take Photo</span>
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

          {analyzing && (
            <div className="mt-5 rounded-xl border border-teal-200 bg-teal-50/70 p-4">
              <div className="flex items-center gap-2.5 text-sm font-semibold text-teal-900">
                <Loader2 className="h-4 w-4 animate-spin text-teal-700" />
                <span>{loadingSteps[stepIndex]}</span>
              </div>
              <div className="mt-3 grid gap-2 sm:grid-cols-3">
                {loadingSteps.map((label, idx) => {
                  const done = idx < stepIndex;
                  const current = idx === stepIndex;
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
              initialLanguage={preferredLanguage}
            />
          ) : (
            <ScanResultCard
              scan={scanResponse.scan}
              initialLanguage={preferredLanguage}
            />
          )}
        </div>
      )}
    </div>
  );
}
