"use client";

import { useEffect, useRef, useState } from "react";
import {
  AlertCircle,
  Camera,
  CheckCircle2,
  Loader2,
  RotateCcw,
  ScanLine,
  UploadCloud,
} from "lucide-react";
import ScanResultCard from "@/components/ScanResultCard";

const LOADING_STEPS = [
  "Reading packaging text...",
  "Checking expiry & batch...",
  "Generating English & Urdu guidance...",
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

  const [dragActive, setDragActive] = useState(false);
  const [compressing, setCompressing] = useState(false);
  const [analyzing, setAnalyzing] = useState(false);
  const [stepIndex, setStepIndex] = useState(0);
  const [previewData, setPreviewData] = useState(null);
  const [error, setError] = useState("");
  const [scanResult, setScanResult] = useState(null);

  useEffect(() => {
    if (!analyzing) {
      return;
    }
    const timer = setInterval(() => {
      setStepIndex((prev) =>
        prev < LOADING_STEPS.length - 1 ? prev + 1 : prev
      );
    }, 1800);
    return () => clearInterval(timer);
  }, [analyzing]);

  async function processFile(file) {
    if (!file) return;
    if (!file.type.startsWith("image/")) {
      setError("Please select an image file (JPEG, PNG, or WebP).");
      return;
    }

    setError("");
    setScanResult(null);
    setCompressing(true);

    try {
      const compressed = await compressMedicineImage(file);
      setPreviewData(compressed);
    } catch (err) {
      setError(err?.message || "Failed to prepare image for scanning.");
      setPreviewData(null);
    } finally {
      setCompressing(false);
    }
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
          imageBase64: previewData.imageBase64,
          mimeType: previewData.mimeType,
          thumbnailBase64: previewData.thumbnailBase64,
        }),
      });

      const data = await response.json().catch(() => ({}));

      if (!response.ok) {
        setError(data.error || "Unable to analyze this image. Please try another photo.");
        return;
      }

      setScanResult(data.scan);
    } catch {
      setError("Network error while contacting DawaCheck AI. Please try again.");
    } finally {
      setAnalyzing(false);
    }
  }

  function handleReset() {
    setPreviewData(null);
    setScanResult(null);
    setError("");
    if (fileInputRef.current) fileInputRef.current.value = "";
    if (cameraInputRef.current) cameraInputRef.current.value = "";
  }

  return (
    <div className="space-y-6">
      {!scanResult && (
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
              if (droppedFile) processFile(droppedFile);
            }}
            className={`rounded-2xl border-2 border-dashed p-6 text-center transition-colors sm:p-10 ${
              dragActive
                ? "border-teal-500 bg-teal-50/60"
                : "border-slate-300 bg-slate-50/70 hover:border-teal-400"
            }`}
          >
            {previewData ? (
              <div className="mx-auto max-w-md space-y-4">
                <div className="overflow-hidden rounded-xl border border-slate-200 bg-white p-2 shadow-xs">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={previewData.previewUrl}
                    alt="Selected medicine strip preview"
                    className="mx-auto max-h-72 w-auto rounded-lg object-contain"
                  />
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
                        <span>Analyzing Strip...</span>
                      </>
                    ) : (
                      <>
                        <ScanLine className="h-4 w-4" />
                        <span>Verify with Gemini Vision</span>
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
                  ) : (
                    <UploadCloud className="h-7 w-7" />
                  )}
                </div>

                <h2 className="mt-4 text-lg font-bold text-slate-900">
                  Drop a medicine strip photo here
                </h2>
                <p className="mt-1.5 text-sm text-slate-600">
                  Photograph the printed medicine name, salt, batch code, and
                  expiry date clearly. Images are compressed automatically before
                  upload.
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

                <input
                  ref={fileInputRef}
                  type="file"
                  accept="image/*"
                  onChange={(e) => processFile(e.target.files?.[0])}
                  className="hidden"
                />
                <input
                  ref={cameraInputRef}
                  type="file"
                  accept="image/*"
                  capture="environment"
                  onChange={(e) => processFile(e.target.files?.[0])}
                  className="hidden"
                />
              </div>
            )}
          </div>

          {analyzing && (
            <div className="mt-5 rounded-xl border border-teal-200 bg-teal-50/70 p-4">
              <div className="flex items-center gap-2.5 text-sm font-semibold text-teal-900">
                <Loader2 className="h-4 w-4 animate-spin text-teal-700" />
                <span>{LOADING_STEPS[stepIndex]}</span>
              </div>
              <div className="mt-3 grid gap-2 sm:grid-cols-3">
                {LOADING_STEPS.map((label, idx) => {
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

      {scanResult && (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <p className="inline-flex items-center gap-2 text-sm font-semibold text-emerald-700">
              <CheckCircle2 className="h-4 w-4" />
              <span>Verification saved to your Scan History</span>
            </p>
            <button
              type="button"
              onClick={handleReset}
              className="inline-flex items-center gap-2 rounded-xl border border-slate-300 bg-white px-4 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-100"
            >
              <RotateCcw className="h-4 w-4" />
              <span>Scan Another Medicine</span>
            </button>
          </div>

          <ScanResultCard
            scan={scanResult}
            initialLanguage={preferredLanguage}
          />
        </div>
      )}
    </div>
  );
}
