import crypto from "node:crypto";
import { NextResponse } from "next/server";
import { getServerSession } from "@/lib/auth";
import { connectDB } from "@/lib/db";
import { analyzeMedicineImage, GeminiAnalysisError } from "@/lib/gemini";
import { scanRequestSchema } from "@/lib/validators";
import Scan from "@/models/Scan";

export const maxDuration = 60;

const MAX_REQUEST_BYTES = 4_500_000;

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
      { error: "Image payload is too large (max 4MB). Please upload a smaller image." },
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

  const { imageBase64, mimeType, thumbnailBase64 } = parsed.data;
  const cleanImageBase64 = stripDataUrlPrefix(imageBase64);
  const imageHash = crypto
    .createHash("sha256")
    .update(cleanImageBase64)
    .digest("hex");

  try {
    await connectDB();

    const cachedScan = await Scan.findOne({
      userId: session.userId,
      imageHash,
    })
      .sort({ createdAt: -1 })
      .lean();

    if (cachedScan) {
      return NextResponse.json(
        { scan: cachedScan, cached: true },
        { status: 200 }
      );
    }

    const analysis = await analyzeMedicineImage({
      imageBase64: cleanImageBase64,
      mimeType,
    });

    const createdScan = await Scan.create({
      userId: session.userId,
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
      { scan: createdScan.toObject(), cached: false },
      { status: 201 }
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
      { error: error?.message || "Unable to complete medicine scan right now. Please try again." },
      { status: 500 }
    );
  }
}
