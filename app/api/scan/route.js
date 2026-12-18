import crypto from "node:crypto";
import { NextResponse } from "next/server";
import { getServerSession } from "@/lib/auth";
import { connectDB } from "@/lib/db";
import {
  analyzeMedicineByName,
  analyzeMedicineImage,
  GeminiAnalysisError,
} from "@/lib/gemini";
import {
  UNCLEAR_MEDICINE_MESSAGE,
  isGarbageMedicineText,
  isUnclearMedicineLabel,
} from "@/lib/medicineFallback";
import { scanRequestSchema } from "@/lib/validators";
import Scan from "@/models/Scan";

export const maxDuration = 60;

const MAX_REQUEST_BYTES = 8_500_000;

function stripDataUrlPrefix(base64Input) {
  const trimmed = String(base64Input || "").trim();
  const match = trimmed.match(/^data:image\/[a-zA-Z0-9.+-]+;base64,([\s\S]+)$/i);
  if (match) {
    return match[1].trim();
  }
  const commaIdx = trimmed.indexOf(",");
  if (trimmed.startsWith("data:") && commaIdx !== -1) {
    return trimmed.slice(commaIdx + 1).trim();
  }
  return trimmed;
}

export async function POST(request) {
  const session = await getServerSession();
  if (!session) {
    return NextResponse.json({ error: "Authentication required." }, { status: 401 });
  }

  const contentLength = Number(request.headers.get("content-length") || 0);
  if (contentLength > MAX_REQUEST_BYTES) {
    return NextResponse.json(
      { error: "Image payload is too large. Please upload a smaller image." },
      { status: 400 }
    );
  }

  let body;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON payload." }, { status: 400 });
  }

  const parsed = scanRequestSchema.safeParse(body);
  if (!parsed.success) {
    const firstIssue = parsed.error.issues[0];
    return NextResponse.json(
      {
        error: firstIssue?.message || "Invalid scan upload payload.",
        details: parsed.error.flatten().fieldErrors,
      },
      { status: 400 }
    );
  }

  const {
    scanMode,
    imageBase64,
    mimeType,
    secondaryImageBase64,
    secondaryMimeType,
    thumbnailBase64,
    medicineName,
  } = parsed.data;

  const cleanImageBase64 = imageBase64 ? stripDataUrlPrefix(imageBase64) : "";
  const cleanSecondaryBase64 = secondaryImageBase64
    ? stripDataUrlPrefix(secondaryImageBase64)
    : "";
  const cleanMedicineName = String(medicineName || "").trim();
  const isNameOnlyLookup =
    (!cleanImageBase64 || cleanImageBase64.length < 50) &&
    cleanMedicineName.length >= 2;

  const hashInput = isNameOnlyLookup
    ? `name:${cleanMedicineName.toLowerCase()}`
    : `${scanMode}:${cleanImageBase64}${
        cleanSecondaryBase64 ? `:front:${cleanSecondaryBase64}` : ""
      }`;
  const imageHash = crypto
    .createHash("sha256")
    .update(hashInput)
    .digest("hex");

  try {
    await connectDB();

    const cachedScan = await Scan.findOne({
      userId: session.userId,
      imageHash,
    })
      .sort({ createdAt: -1 })
      .lean();

    if (
      cachedScan &&
      Number(cachedScan.confidenceScore || 0) >= 60 &&
      !isGarbageMedicineText(cachedScan.medicineName) &&
      !isUnclearMedicineLabel(cachedScan.medicineName)
    ) {
      return NextResponse.json(
        {
          scan: cachedScan,
          mode: "strip",
          cached: true,
        },
        { status: 200 }
      );
    }

    if (isNameOnlyLookup) {
      const analysis = await analyzeMedicineByName({
        medicineName: cleanMedicineName,
      });

      const createdScan = await Scan.create({
        userId: session.userId,
        scanType: "strip",
        brandName: analysis.brandName || analysis.medicineName,
        unreadable: Boolean(analysis.unreadable),
        medicineName: analysis.medicineName,
        genericFormula: analysis.genericFormula,
        drugClass: analysis.drugClass || "",
        genericAlternatives: analysis.genericAlternatives || [],
        manufacturer: analysis.manufacturer,
        batchNumber: analysis.batchNumber,
        expiryDate: analysis.expiryDate,
        expiryStatus: analysis.expiryStatus,
        authenticityStatus: analysis.authenticityStatus,
        authenticityNotes: analysis.authenticityNotes,
        usesEnglish: analysis.usesEnglish,
        usesUrdu: analysis.usesUrdu,
        dosageGuidanceEnglish: analysis.dosageGuidanceEnglish,
        dosageGuidanceUrdu: analysis.dosageGuidanceUrdu,
        warningsEnglish: analysis.warningsEnglish,
        warningsUrdu: analysis.warningsUrdu,
        dailySchedule: analysis.dailySchedule || null,
        sideEffectsEnglish: analysis.sideEffectsEnglish || [],
        sideEffectsUrdu: analysis.sideEffectsUrdu || [],
        confidenceScore: Math.round(analysis.confidenceScore),
        imagePreview: "",
        imageHash,
      });

      return NextResponse.json(
        {
          scan: {
            ...createdScan.toObject(),
            packPricePkr: analysis.packPricePkr || "",
          },
          mode: "strip",
          cached: false,
        },
        { status: 200 }
      );
    }

    const analysis = await analyzeMedicineImage({
      imageBase64: cleanImageBase64,
      mimeType,
      secondaryImageBase64: cleanSecondaryBase64 || null,
      secondaryMimeType: secondaryMimeType || null,
      medicineNameHint: cleanMedicineName,
    });

    const sanitizedScanName = isGarbageMedicineText(analysis.medicineName)
      ? UNCLEAR_MEDICINE_MESSAGE
      : analysis.medicineName;
    const isCleanUnclear =
      Boolean(analysis.unreadable) || sanitizedScanName === UNCLEAR_MEDICINE_MESSAGE;

    const createdScan = await Scan.create({
      userId: session.userId,
      scanType: "strip",
      brandName: isCleanUnclear ? "" : analysis.brandName || sanitizedScanName,
      unreadable: isCleanUnclear,
      medicineName: sanitizedScanName,
      genericFormula: isCleanUnclear ? "" : analysis.genericFormula,
      drugClass: isCleanUnclear ? "" : analysis.drugClass || "",
      genericAlternatives: isCleanUnclear ? [] : analysis.genericAlternatives || [],
      manufacturer: analysis.manufacturer,
      batchNumber: analysis.batchNumber,
      expiryDate: analysis.expiryDate,
      expiryStatus: analysis.expiryStatus,
      authenticityStatus: isCleanUnclear ? "unverified" : analysis.authenticityStatus,
      authenticityNotes: analysis.authenticityNotes,
      usesEnglish: analysis.usesEnglish,
      usesUrdu: analysis.usesUrdu,
      dosageGuidanceEnglish: analysis.dosageGuidanceEnglish,
      dosageGuidanceUrdu: analysis.dosageGuidanceUrdu,
      warningsEnglish: analysis.warningsEnglish,
      warningsUrdu: analysis.warningsUrdu,
      dailySchedule: isCleanUnclear ? null : analysis.dailySchedule || null,
      sideEffectsEnglish: analysis.sideEffectsEnglish || [],
      sideEffectsUrdu: analysis.sideEffectsUrdu || [],
      confidenceScore: isCleanUnclear
        ? Math.min(38, Math.round(analysis.confidenceScore || 38))
        : Math.round(analysis.confidenceScore),
      imagePreview: thumbnailBase64 || "",
      imageHash,
    });

    return NextResponse.json(
      {
        scan: {
          ...createdScan.toObject(),
          packPricePkr: analysis.packPricePkr || "",
        },
        mode: "strip",
        cached: false,
      },
      { status: 200 }
    );
  } catch (error) {
    if (error instanceof GeminiAnalysisError) {
      return NextResponse.json(
        { error: error.message, code: error.code },
        { status: error.status }
      );
    }

    console.error("Scan route error:", error);
    return NextResponse.json(
      {
        error:
          error?.message ||
          "Unable to complete medicine scan right now. Please try again.",
      },
      { status: 500 }
    );
  }
}
