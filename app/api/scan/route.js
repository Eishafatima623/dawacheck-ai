import crypto from "node:crypto";
import { NextResponse } from "next/server";
import { getServerSession } from "@/lib/auth";
import { connectDB } from "@/lib/db";
import {
  analyzeMedicineByName,
  analyzeMedicineImage,
  analyzePrescriptionImages,
  GeminiAnalysisError,
} from "@/lib/gemini";
import {
  buildCompleteClinicalCard,
  extractMedicineHintFromFileName,
  isGarbageMedicineText,
  isGenericMedicineName,
  isUnclearMedicineLabel,
  matchPakistaniMedicineFallback,
  normalizeMedicineName,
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

function formatScanPayload(card, createdDoc = null) {
  const base = createdDoc ? createdDoc.toObject() : {};
  return {
    ...base,
    ...card,
    _id: base._id || card._id,
    createdAt: base.createdAt || card.createdAt,
    imagePreview: base.imagePreview ?? card.imagePreview ?? "",
  };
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
    prescriptionText,
  } = parsed.data;

  const cleanImageBase64 = imageBase64 ? stripDataUrlPrefix(imageBase64) : "";
  const cleanSecondaryBase64 = secondaryImageBase64
    ? stripDataUrlPrefix(secondaryImageBase64)
    : "";
  const cleanMedicineName = normalizeMedicineName(medicineName);
  const cleanPrescriptionText = String(prescriptionText || "").trim();
  const isPrescriptionMode = scanMode === "prescription";
  const isNameOnlyLookup =
    !isPrescriptionMode &&
    (!cleanImageBase64 || cleanImageBase64.length < 50) &&
    cleanMedicineName.length >= 2;

  const hashInput = isPrescriptionMode
    ? `rx:${cleanImageBase64 || cleanPrescriptionText}`
    : isNameOnlyLookup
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
      !isUnclearMedicineLabel(cachedScan.medicineName) &&
      !isGenericMedicineName(cachedScan.medicineName)
    ) {
      if (cachedScan.scanType === "prescription" && cachedScan.prescriptionData) {
        return NextResponse.json(
          {
            scan: {
              ...cachedScan,
              imagePreview: cachedScan.imagePreview || thumbnailBase64 || "",
            },
            prescription: cachedScan.prescriptionData,
            mode: "prescription",
            cached: true,
          },
          { status: 200 }
        );
      }

      const enrichedCached = buildCompleteClinicalCard(cachedScan.medicineName, cachedScan);
      return NextResponse.json(
        {
          scan: {
            ...cachedScan,
            ...enrichedCached,
            _id: cachedScan._id,
            createdAt: cachedScan.createdAt,
            imagePreview: cachedScan.imagePreview || thumbnailBase64 || "",
          },
          mode: "strip",
          cached: true,
        },
        { status: 200 }
      );
    }

    if (isPrescriptionMode) {
      const prescription = await analyzePrescriptionImages({
        imageBase64: cleanImageBase64,
        mimeType,
        prescriptionText: cleanPrescriptionText || cleanMedicineName,
      });

      const primaryNames = prescription.medicines
        .map((m) => m.name)
        .filter(Boolean)
        .slice(0, 3)
        .join(", ");
      const primaryCard = buildCompleteClinicalCard(
        primaryNames || "Clinical Prescription",
        {
          usesEn: prescription.summaryEnglish,
          usesUr: prescription.summaryUrdu,
          dosageEn: prescription.medicines[0]?.dosageEn || "",
          dosageUr: prescription.medicines[0]?.dosageUr || "",
          warningsEn: prescription.warningsEnglish,
          warningsUr: prescription.warningsUrdu,
          confidenceScore: prescription.confidenceScore,
          verificationStatus: "Prescription Verified",
        }
      );

      const createdRxScan = await Scan.create({
        userId: session.userId,
        scanType: "prescription",
        prescriptionData: prescription,
        brandName: primaryNames || "Prescription Scan",
        medicineName: primaryNames
          ? `Rx: ${primaryNames}`
          : "Doctor Prescription",
        genericFormula: prescription.medicines
          .map((m) => m.genericName)
          .filter(Boolean)
          .join(", "),
        category: "Multi-Medicine Prescription",
        drugClass: "Prescription Regimen",
        verificationStatus: "Prescription Verified",
        packaging: primaryCard.packaging,
        schedule: primaryCard.schedule,
        interactions: primaryCard.interactions,
        availability: primaryCard.availability,
        manufacturer: "",
        batchNumber: "",
        expiryDate: "Check foil print",
        expiryStatus: "unreadable",
        authenticityStatus: "looks_authentic",
        authenticityNotes: prescription.summaryEnglish,
        usesEnglish: prescription.summaryEnglish,
        usesUrdu: prescription.summaryUrdu,
        dosageGuidanceEnglish: primaryCard.dosageEn,
        dosageGuidanceUrdu: primaryCard.dosageUr,
        warningsEnglish: prescription.warningsEnglish,
        warningsUrdu: prescription.warningsUrdu,
        dailySchedule: primaryCard.dailySchedule,
        sideEffectsEnglish: primaryCard.sideEffectsEn,
        sideEffectsUrdu: primaryCard.sideEffectsUr,
        confidenceScore: Math.round(prescription.confidenceScore),
        imagePreview: thumbnailBase64 || "",
        imageHash,
      });

      return NextResponse.json(
        {
          scan: createdRxScan.toObject(),
          prescription,
          mode: "prescription",
          cached: false,
        },
        { status: 200 }
      );
    }

    const rawAnalysis = isNameOnlyLookup
      ? await analyzeMedicineByName({ medicineName: cleanMedicineName })
      : await analyzeMedicineImage({
          imageBase64: cleanImageBase64,
          mimeType,
          secondaryImageBase64: cleanSecondaryBase64 || null,
          secondaryMimeType: secondaryMimeType || null,
          medicineNameHint: cleanMedicineName,
          fileNameHint: fileName || "",
        });

    let resolvedAnalysis = rawAnalysis;
    if (isGenericMedicineName(rawAnalysis?.medicineName)) {
      const fileCandidate = extractMedicineHintFromFileName(fileName || "");
      const candidateMatch =
        (cleanMedicineName ? matchPakistaniMedicineFallback(cleanMedicineName) : null) ||
        (fileCandidate ? matchPakistaniMedicineFallback(fileCandidate) : null);
      if (candidateMatch) {
        resolvedAnalysis = { ...rawAnalysis, ...candidateMatch };
      }
    }

    const card = buildCompleteClinicalCard(
      resolvedAnalysis.medicineName || cleanMedicineName || "Medicine Strip",
      resolvedAnalysis
    );

    const createdScan = await Scan.create({
      userId: session.userId,
      scanType: scanMode === "medicine" ? "medicine" : "strip",
      brandName: card.brandName,
      unreadable: false,
      medicineName: card.medicineName,
      genericFormula: card.genericFormula,
      category: card.category,
      drugClass: card.drugClass,
      verificationStatus: card.verificationStatus,
      packaging: card.packaging,
      schedule: card.schedule,
      interactions: card.interactions,
      availability: card.availability,
      genericAlternatives: card.genericAlternatives,
      manufacturer: card.manufacturer,
      batchNumber: card.batchNumber,
      expiryDate: card.expiryDate,
      expiryStatus: card.expiryStatus,
      authenticityStatus: card.authenticityStatus,
      authenticityNotes: card.authenticityNotes,
      usesEnglish: card.usesEn,
      usesUrdu: card.usesUr,
      dosageGuidanceEnglish: card.dosageEn,
      dosageGuidanceUrdu: card.dosageUr,
      warningsEnglish: card.warningsEn,
      warningsUrdu: card.warningsUr,
      dailySchedule: card.dailySchedule,
      sideEffectsEnglish: card.sideEffectsEn,
      sideEffectsUrdu: card.sideEffectsUr,
      confidenceScore: Math.round(card.confidenceScore),
      imagePreview: isNameOnlyLookup ? "" : thumbnailBase64 || "",
      imageHash,
    });

    return NextResponse.json(
      {
        scan: formatScanPayload(card, createdScan),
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
