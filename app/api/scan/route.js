import crypto from "node:crypto";
import { NextResponse } from "next/server";
import { getServerSession } from "@/lib/auth";
import { connectDB } from "@/lib/db";
import {
  analyzeMedicineByName,
  analyzeMedicineImage,
  analyzePrescriptionImage,
  GeminiAnalysisError,
} from "@/lib/gemini";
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
    fileName,
    ocrText,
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

    if (cachedScan && (Number(cachedScan.confidenceScore || 0) >= 50 || !ocrText)) {
      return NextResponse.json(
        {
          scan: cachedScan,
          mode: cachedScan.scanType || scanMode,
          prescription: cachedScan.prescriptionData || null,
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
        medicineName: analysis.medicineName,
        genericFormula: analysis.genericFormula,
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
        confidenceScore: Math.round(analysis.confidenceScore),
        imagePreview: "",
        imageHash,
      });

      return NextResponse.json(
        {
          scan: {
            ...createdScan.toObject(),
            dailySchedule: analysis.dailySchedule || null,
            sideEffectsEnglish: analysis.sideEffectsEnglish || [],
            sideEffectsUrdu: analysis.sideEffectsUrdu || [],
            packPricePkr: analysis.packPricePkr || "",
          },
          mode: "strip",
          cached: false,
        },
        { status: 200 }
      );
    }

    if (scanMode === "prescription") {
      const prescription = await analyzePrescriptionImage({
        imageBase64: cleanImageBase64,
        mimeType,
        ocrText: ocrText || "",
        fileNameHint: fileName || "",
      });

      const medNames = prescription.medicines.map((m) => m.name).filter(Boolean);
      const createdScan = await Scan.create({
        userId: session.userId,
        scanType: "prescription",
        medicineName:
          medNames.length > 0
            ? `Prescription (${medNames.slice(0, 2).join(", ")}${
                medNames.length > 2 ? ` +${medNames.length - 2}` : ""
              })`
            : "Doctor's Prescription",
        genericFormula: prescription.medicines
          .map((m) => m.genericFormula)
          .filter(Boolean)
          .join(", "),
        manufacturer: prescription.doctorName || "",
        expiryDate: prescription.prescriptionDate || "Prescription Rx",
        expiryStatus: "safe",
        authenticityStatus: "unverified",
        authenticityNotes:
          "Handwritten or printed prescription extracted for informational reference. Confirm with a licensed pharmacist.",
        usesEnglish: prescription.summaryEnglish,
        usesUrdu: prescription.summaryUrdu,
        dosageGuidanceEnglish:
          prescription.medicines
            .map((m) => `${m.name}: ${m.dosage} — ${m.timingEnglish}`)
            .join(" | ") ||
          "Follow your prescribing doctor's instructions carefully.",
        dosageGuidanceUrdu:
          prescription.medicines
            .map((m) => `${m.name}: ${m.dosage} — ${m.timingUrdu}`)
            .join(" | ") ||
          "اپنے ڈاکٹر کی ہدایت کے مطابق استعمال کریں۔",
        warningsEnglish: prescription.warningsEnglish,
        warningsUrdu: prescription.warningsUrdu,
        confidenceScore: Math.round(prescription.confidenceScore),
        imagePreview: thumbnailBase64 || "",
        prescriptionData: prescription,
        imageHash,
      });

      return NextResponse.json(
        {
          scan: createdScan.toObject(),
          mode: "prescription",
          prescription,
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
      fileNameHint: fileName || "",
      ocrText: ocrText || "",
    });

    const createdScan = await Scan.create({
      userId: session.userId,
      scanType: "strip",
      medicineName: analysis.medicineName,
      genericFormula: analysis.genericFormula,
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
      confidenceScore: Math.round(analysis.confidenceScore),
      imagePreview: thumbnailBase64 || "",
      imageHash,
    });

    return NextResponse.json(
      {
        scan: {
          ...createdScan.toObject(),
          dailySchedule: analysis.dailySchedule || null,
          sideEffectsEnglish: analysis.sideEffectsEnglish || [],
          sideEffectsUrdu: analysis.sideEffectsUrdu || [],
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
