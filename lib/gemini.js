import { z } from "zod";
import {
  buildSafeOfflineFallback,
  checkDrugInteractionsLocally,
  deriveDynamicDailySchedule,
  findGenericEquivalentsLocally,
  getSymptomGuidanceFallback,
  matchPakistaniMedicineFallback,
  normalizeDailySchedule,
} from "./medicineFallback.js";

export class GeminiAnalysisError extends Error {
  constructor(message, status = 502, code = "AI_ANALYSIS_ERROR") {
    super(message);
    this.name = "GeminiAnalysisError";
    this.status = status;
    this.code = code;
  }
}

const DEFAULT_REJECTION_REASON =
  "This image does not appear to be a medicine strip, blister pack, bottle, box, or syrup label.";
const DEFAULT_USES_EN =
  "Medicine strip detected, but specific therapeutic uses could not be fully read from this angle.";
const DEFAULT_USES_UR =
  "دوا کی پٹی شناخت ہو گئی ہے، تاہم اس تصویر سے مکمل طبی استعمال واضح طور پر نہیں پڑھا جا سکا۔";
const DEFAULT_DOSAGE_EN =
  "Follow your prescribing doctor's or licensed pharmacist's instructions carefully.";
const DEFAULT_DOSAGE_UR =
  "براہ کرم اپنے ڈاکٹر یا مستند فارماسسٹ کی ہدایات کے مطابق خوراک استعمال کریں۔";

const nullSafeString = (fallback = "") =>
  z
    .string()
    .nullable()
    .optional()
    .transform((val) => {
      const cleaned = typeof val === "string" ? val.trim() : "";
      return cleaned || fallback;
    });

const nullSafeStringArray = () =>
  z
    .array(z.string().nullable().optional())
    .nullable()
    .optional()
    .transform((arr) => {
      if (!Array.isArray(arr)) return [];
      return arr
        .map((item) => (typeof item === "string" ? item.trim() : ""))
        .filter(Boolean);
    });

const nullSafeEnum = (values, fallback) =>
  z
    .string()
    .nullable()
    .optional()
    .transform((val) => {
      const normalized = typeof val === "string" ? val.trim() : "";
      return values.includes(normalized) ? normalized : fallback;
    });

const nullSafeConfidence = () =>
  z
    .union([z.number(), z.string()])
    .nullable()
    .optional()
    .transform((val) => {
      if (val === null || val === undefined || val === "") return 80;
      const num = Number(val);
      if (Number.isNaN(num)) return 80;
      return Math.max(0, Math.min(100, Math.round(num)));
    });

const rejectedOutputSchema = z.object({
  isMedicine: z.literal(false),
  rejectionReason: nullSafeString(DEFAULT_REJECTION_REASON),
});

const medicineOutputSchema = z.object({
  isMedicine: z.literal(true),
  medicineName: nullSafeString("Unidentified Medicine Strip"),
  genericFormula: nullSafeString(""),
  manufacturer: nullSafeString(""),
  batchNumber: nullSafeString(""),
  expiryDate: nullSafeString("Unreadable"),
  expiryStatus: nullSafeEnum(
    ["safe", "expiring_soon", "expired", "unreadable"],
    "unreadable"
  ),
  authenticityStatus: nullSafeEnum(
    ["looks_authentic", "suspicious", "unverified"],
    "unverified"
  ),
  authenticityNotes: nullSafeString(""),
  usesEnglish: nullSafeString(DEFAULT_USES_EN),
  usesUrdu: nullSafeString(DEFAULT_USES_UR),
  dosageGuidanceEnglish: nullSafeString(DEFAULT_DOSAGE_EN),
  dosageGuidanceUrdu: nullSafeString(DEFAULT_DOSAGE_UR),
  warningsEnglish: nullSafeStringArray(),
  warningsUrdu: nullSafeStringArray(),
  confidenceScore: nullSafeConfidence(),
});

const geminiResponseSchema = z.discriminatedUnion("isMedicine", [
  rejectedOutputSchema,
  medicineOutputSchema,
]);

const symptomCheckOutputSchema = z.object({
  symptomsSummary: nullSafeString("Reported Symptoms"),
  possibleCausesEn: nullSafeString(
    "Symptoms can stem from common viral, digestive, or seasonal factors."
  ),
  possibleCausesUr: nullSafeString(
    "علامات کی وجوہات موسمی وائرل، معدے یا عام جسمانی عوامل ہو سکتی ہیں۔"
  ),
  otcGuidanceEn: nullSafeString(
    "Stay hydrated and consult a licensed doctor or pharmacist before taking any OTC medicine."
  ),
  otcGuidanceUr: nullSafeString(
    "پانی وافر پئیں اور کوئی بھی دوا لینے سے پہلے مستند ڈاکٹر یا فارماسسٹ سے مشورہ کریں۔"
  ),
  foodAvoidEn: nullSafeString(
    "Prefer light home-cooked meals; avoid excess caffeine, spicy/fried food, and empty-stomach NSAIDs."
  ),
  foodAvoidUr: nullSafeString(
    "سادہ ہلکا کھانا کھائیں اور زیادہ چائے/کافی، مرچ مصالحے اور خالی پیٹ سخت ادویات سے پرہیز کریں۔"
  ),
  homeCareEn: nullSafeString("Get adequate rest and monitor your temperature and hydration."),
  homeCareUr: nullSafeString("مناسب آرام کریں اور پانی و درجہ حرارت کا خیال رکھیں۔"),
  redFlagsEn: nullSafeString(
    "Seek urgent care for chest pain, shortness of breath, high fever > 3 days, or severe weakness."
  ),
  redFlagsUr: nullSafeString(
    "سینے میں درد، سانس کی تنگی، 3 دن سے زائد تیز بخار یا شدید کمزوری پر فوراً ڈاکٹر سے ملیں۔"
  ),
});

const interactionEntrySchema = z.object({
  medicineA: nullSafeString("Medicine A"),
  medicineB: nullSafeString("Medicine B"),
  severity: nullSafeEnum(["info", "caution", "warning"], "caution"),
  summaryEnglish: nullSafeString("Consult a pharmacist regarding concurrent use."),
  summaryUrdu: nullSafeString(
    "ان دونوں ادویات کے ایک ساتھ استعمال کے بارے میں فارماسسٹ سے مشورہ کریں۔"
  ),
});

const interactionResponseSchema = z.object({
  overallRisk: nullSafeEnum(["none", "caution", "warning"], "none"),
  interactions: z
    .array(interactionEntrySchema)
    .nullable()
    .optional()
    .transform((arr) => (Array.isArray(arr) ? arr : [])),
});

const multiPairSchema = z.object({
  medicineA: nullSafeString("Medicine A"),
  medicineB: nullSafeString("Medicine B"),
  severity: nullSafeEnum(
    ["Safe", "Moderate Caution", "High Risk / Avoid"],
    "Moderate Caution"
  ),
  summaryEnglish: nullSafeString(
    "Consult a licensed pharmacist before combining these medicines."
  ),
  summaryUrdu: nullSafeString(
    "ان ادویات کو ایک ساتھ لینے سے پہلے مستند فارماسسٹ سے مشورہ کریں۔"
  ),
});

const multiDuplicateSaltSchema = z.object({
  salt: nullSafeString("Active Ingredient"),
  medicineA: nullSafeString("Medicine A"),
  medicineB: nullSafeString("Medicine B"),
  summaryEnglish: nullSafeString(
    "Duplicate active ingredient detected across selected medicines."
  ),
  summaryUrdu: nullSafeString(
    "منتخب ادویات میں ایک ہی فعال جزو (فارمولا) موجود ہے۔"
  ),
});

const multiInteractionOutputSchema = z.object({
  overallSeverity: nullSafeEnum(
    ["Safe", "Moderate Caution", "High Risk / Avoid"],
    "Moderate Caution"
  ),
  duplicateSalts: z
    .array(multiDuplicateSaltSchema)
    .nullable()
    .optional()
    .transform((arr) => (Array.isArray(arr) ? arr : [])),
  pairs: z
    .array(multiPairSchema)
    .nullable()
    .optional()
    .transform((arr) => (Array.isArray(arr) ? arr : [])),
  summaryEnglish: nullSafeString(
    "Review the interaction summary below and consult a licensed pharmacist."
  ),
  summaryUrdu: nullSafeString(
    "نیچے دیے گئے تعامل کا خلاصہ دیکھیں اور مستند فارماسسٹ سے مشورہ کریں۔"
  ),
});

const genericAlternativeItemSchema = z.object({
  brandName: nullSafeString("Alternative Brand"),
  manufacturer: nullSafeString("DRAP Registered Pharma"),
  strength: nullSafeString("Standard Strength"),
  packPricePkr: nullSafeString("Confirm at pharmacy"),
  savingsNote: nullSafeString("Generic equivalent"),
});

const genericEquivalenceSchema = z.object({
  brandName: nullSafeString("Medicine Brand"),
  genericSalt: nullSafeString("Active Generic Salt"),
  therapeuticClass: nullSafeString("Therapeutic Class"),
  therapeuticClassUrdu: nullSafeString("طبی زمرہ"),
  referenceBrand: z
    .object({
      name: nullSafeString("Reference Brand"),
      manufacturer: nullSafeString("Innovator / Reference Pharma"),
      packPricePkr: nullSafeString("Confirm at pharmacy"),
    })
    .nullable()
    .optional()
    .transform(
      (val) =>
        val || {
          name: "Reference Brand",
          manufacturer: "Licensed Manufacturer",
          packPricePkr: "Confirm at pharmacy",
        }
    ),
  alternatives: z
    .array(genericAlternativeItemSchema)
    .nullable()
    .optional()
    .transform((arr) => (Array.isArray(arr) ? arr : [])),
  bioequivalenceNotesEn: nullSafeString(
    "Confirm exact milligram strength and formulation with a licensed pharmacist before substituting brands."
  ),
  bioequivalenceNotesUr: nullSafeString(
    "برانڈ تبدیل کرنے سے پہلے مستند فارماسسٹ سے ملی گرام اور فارمولا کی تصدیق ضرور کروائیں۔"
  ),
});

function stripMarkdownFences(rawText) {
  const trimmed = String(rawText || "").trim();
  const fencedMatch = trimmed.match(/```(?:json)?\s*([\s\S]*?)\s*```/i);
  if (fencedMatch) {
    return fencedMatch[1].trim();
  }
  return trimmed;
}

function extractAndParseJson(rawText) {
  const stripped = stripMarkdownFences(rawText);
  try {
    return JSON.parse(stripped);
  } catch {
    const firstBrace = stripped.indexOf("{");
    const lastBrace = stripped.lastIndexOf("}");
    if (firstBrace !== -1 && lastBrace > firstBrace) {
      return JSON.parse(stripped.slice(firstBrace, lastBrace + 1));
    }
    throw new Error("Invalid JSON");
  }
}

function stripDataUrlPrefix(base64Input) {
  const trimmed = String(base64Input || "").trim();
  const commaIdx = trimmed.indexOf(",");
  if (trimmed.startsWith("data:") && commaIdx !== -1) {
    return trimmed.slice(commaIdx + 1).trim();
  }
  return trimmed;
}

const STRICT_VISION_SYSTEM_PROMPT = `You are a Pakistani pharmaceutical expert and vision scanner. Examine this medicine photo carefully even if it is blurry, rotated, low-light, or partially visible. Use visual cues (logo, box color, partial letters, dosage) to identify the exact Pakistani medicine brand name, active generic salt, manufacturer, strength, and expiry date (if visible). Fix any spelling errors (e.g., LefioX -> Leflox). Return strictly valid JSON with keys: brandName, genericSalt, manufacturer, strength, expiryDate, confidenceScore, verificationStatus.`;

function classifyExpiryFromDateString(expiryStr, todayIso) {
  const raw = String(expiryStr || "").trim();
  if (!raw || /unreadable|not visible|verify|unknown|n\/a/i.test(raw)) {
    return "unreadable";
  }

  const normalized = raw.replace(/\s+/g, " ");
  let parsedYear = null;
  let parsedMonth = 12;

  const isoMatch = normalized.match(/\b(20\d{2})[-/](\d{1,2})\b/);
  const mmyyMatch = normalized.match(/\b(0?[1-9]|1[0-2])[-/](20\d{2}|\d{2})\b/);
  const monthNames = {
    jan: 1, feb: 2, mar: 3, apr: 4, may: 5, jun: 6,
    jul: 7, aug: 8, sep: 9, oct: 10, nov: 11, dec: 12,
  };
  const wordMatch = normalized.match(
    /\b(jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*[\s,-]*(20\d{2}|\d{2})\b/i
  );

  if (isoMatch) {
    parsedYear = Number(isoMatch[1]);
    parsedMonth = Number(isoMatch[2]);
  } else if (mmyyMatch) {
    parsedMonth = Number(mmyyMatch[1]);
    const y = mmyyMatch[2];
    parsedYear = Number(y.length === 2 ? `20${y}` : y);
  } else if (wordMatch) {
    parsedMonth = monthNames[wordMatch[1].slice(0, 3).toLowerCase()] || 12;
    const y = wordMatch[2];
    parsedYear = Number(y.length === 2 ? `20${y}` : y);
  }

  if (!parsedYear || Number.isNaN(parsedYear)) {
    return "unreadable";
  }

  const expEnd = new Date(Date.UTC(parsedYear, parsedMonth, 0));
  const today = new Date(`${todayIso}T00:00:00Z`);
  const diffDays = (expEnd.getTime() - today.getTime()) / (1000 * 60 * 60 * 24);

  if (diffDays < 0) return "expired";
  if (diffDays <= 60) return "expiring_soon";
  return "safe";
}

function normalizeVisionMedicinePayload(parsedJson, cleanOcr = "", cleanNameHint = "", todayIso = "") {
  if (!parsedJson || typeof parsedJson !== "object") {
    return null;
  }

  if (parsedJson.isMedicine === false) {
    return {
      isMedicine: false,
      rejectionReason:
        typeof parsedJson.rejectionReason === "string" && parsedJson.rejectionReason.trim()
          ? parsedJson.rejectionReason.trim()
          : DEFAULT_REJECTION_REASON,
    };
  }

  const brand = String(parsedJson.brandName || parsedJson.medicineName || "").trim();
  const strength = String(parsedJson.strength || "").trim();
  const rawSalt = String(parsedJson.genericSalt || parsedJson.genericFormula || "").trim();
  const manufacturer = String(parsedJson.manufacturer || "").trim();
  const expiryRaw = String(parsedJson.expiryDate || "").trim();
  const verStatusRaw = String(parsedJson.verificationStatus || parsedJson.authenticityStatus || "").trim().toLowerCase();

  const rawConf = Number(parsedJson.confidenceScore);
  const confidenceScore = Number.isNaN(rawConf)
    ? brand ? 78 : 48
    : Math.max(5, Math.min(100, Math.round(rawConf)));

  let combinedName = brand;
  if (brand && strength && !brand.toLowerCase().includes(strength.toLowerCase())) {
    combinedName = `${brand} ${strength}`;
  }

  // Enrich with local Pakistani clinical database so full English + Urdu uses, schedules & side effects are always populated
  const catalogMatch =
    matchPakistaniMedicineFallback(`${combinedName} ${rawSalt}`) ||
    matchPakistaniMedicineFallback(cleanNameHint) ||
    matchPakistaniMedicineFallback(cleanOcr);

  const finalName =
    combinedName ||
    catalogMatch?.medicineName ||
    cleanNameHint ||
    "Best Guess: Medicine Strip";
  const finalSalt = rawSalt || catalogMatch?.genericFormula || "";
  const finalMfg = manufacturer || catalogMatch?.manufacturer || "";
  const finalExpiry = expiryRaw || catalogMatch?.expiryDate || "Check Physical Strip";
  const expiryStatus = classifyExpiryFromDateString(finalExpiry, todayIso);

  let authenticityStatus = "unverified";
  if (/suspicious|fake|counterfeit/.test(verStatusRaw)) {
    authenticityStatus = "suspicious";
  } else if (
    confidenceScore >= 70 &&
    /verified|authentic|genuine|looks_authentic|confirmed/.test(verStatusRaw)
  ) {
    authenticityStatus = "looks_authentic";
  } else if (confidenceScore >= 75) {
    authenticityStatus = "looks_authentic";
  }

  const bestGuessNote =
    confidenceScore < 60
      ? `Low image clarity (${confidenceScore}% certainty) — showing best visual guess. Edit or confirm the medicine name below if needed.`
      : String(parsedJson.authenticityNotes || "").trim() ||
        "Identified via DawaCheck Multimodal Vision Scanner. Verify physical expiry stamp before use.";

  const finalDosageEn =
    String(parsedJson.dosageGuidanceEnglish || "").trim() ||
    catalogMatch?.dosageGuidanceEnglish ||
    DEFAULT_DOSAGE_EN;
  const finalDosageUr =
    String(parsedJson.dosageGuidanceUrdu || "").trim() ||
    catalogMatch?.dosageGuidanceUrdu ||
    DEFAULT_DOSAGE_UR;

  const dynamicDailySchedule =
    normalizeDailySchedule(parsedJson.dailySchedule, {
      dosageText: finalDosageEn,
      medicineName: finalName,
      genericFormula: finalSalt,
    }) ||
    catalogMatch?.dailySchedule ||
    deriveDynamicDailySchedule(finalName, finalSalt, finalDosageEn);

  const sideEffectsEn =
    Array.isArray(parsedJson.sideEffectsEnglish) && parsedJson.sideEffectsEnglish.length > 0
      ? parsedJson.sideEffectsEnglish.filter(Boolean)
      : catalogMatch?.sideEffectsEnglish || [];
  const sideEffectsUr =
    Array.isArray(parsedJson.sideEffectsUrdu) && parsedJson.sideEffectsUrdu.length > 0
      ? parsedJson.sideEffectsUrdu.filter(Boolean)
      : catalogMatch?.sideEffectsUrdu || [];

  return {
    isMedicine: true,
    medicineName: finalName,
    genericFormula: finalSalt,
    manufacturer: finalMfg,
    batchNumber: String(parsedJson.batchNumber || catalogMatch?.batchNumber || "").trim(),
    expiryDate: finalExpiry,
    expiryStatus,
    authenticityStatus,
    authenticityNotes: bestGuessNote,
    usesEnglish:
      String(parsedJson.usesEnglish || "").trim() ||
      catalogMatch?.usesEnglish ||
      `Commonly referenced for ${finalSalt || finalName}. Consult a licensed pharmacist for exact therapeutic uses.`,
    usesUrdu:
      String(parsedJson.usesUrdu || "").trim() ||
      catalogMatch?.usesUrdu ||
      `یہ دوا (${finalName}) عام طور پر ڈاکٹر کے مشورے کے مطابق استعمال کی جاتی ہے۔ درست معلومات کے لیے مستند فارماسسٹ سے تصدیق کریں۔`,
    dosageGuidanceEnglish: finalDosageEn,
    dosageGuidanceUrdu: finalDosageUr,
    dailySchedule: dynamicDailySchedule,
    sideEffectsEnglish: sideEffectsEn,
    sideEffectsUrdu: sideEffectsUr,
    warningsEnglish:
      Array.isArray(parsedJson.warningsEnglish) && parsedJson.warningsEnglish.length > 0
        ? parsedJson.warningsEnglish.filter(Boolean)
        : catalogMatch?.warningsEnglish || [
            "Verify printed expiry date and strength directly on the physical strip.",
            "Consult a licensed doctor or pharmacist before taking.",
          ],
    warningsUrdu:
      Array.isArray(parsedJson.warningsUrdu) && parsedJson.warningsUrdu.length > 0
        ? parsedJson.warningsUrdu.filter(Boolean)
        : catalogMatch?.warningsUrdu || [
            "پٹی پر درج تاریخِ تنسیخ اور طاقت خود ضرور چیک کریں۔",
            "استعمال سے پہلے ڈاکٹر یا مستند فارماسسٹ سے مشورہ کریں۔",
          ],
    confidenceScore,
  };
}

function buildAnalysisPrompt(todayIso, hasSecondarySide) {
  const dualSideNote = hasSecondarySide
    ? `\nDual-Side Photos: Image 1 and Image 2 show front/back of the medicine pack. Cross-check brand spelling, salt, strength, and expiry across both images.\n`
    : "";

  return `Analyze this medicine photo (today's date is ${todayIso}).${dualSideNote}
Examine visual cues carefully (brand logo, box color palette, partial embossed/printed letters, dosage strength like 250mg/500mg/625mg, tablet count, blister stamp) and fix any OCR/partial-letter spelling errors (e.g., LefioX -> Leflox, Augm3ntin -> Augmentin, Panad0l -> Panadol).

Return ONLY strictly valid JSON with these keys:
{
  "isMedicine": true,
  "brandName": "Exact Pakistani brand name",
  "genericSalt": "Active generic salt(s)",
  "manufacturer": "Pharmaceutical company if identifiable, else ''",
  "strength": "Dosage strength e.g. 500mg or ''",
  "expiryDate": "Printed expiry e.g. 08/2027, or 'Check Physical Strip' if not visible",
  "confidenceScore": 85,
  "verificationStatus": "Verified Genuine" | "Best Guess — Confirm" | "Suspicious Packaging",
  "usesEnglish": "1-2 concise sentences in English",
  "usesUrdu": "1-2 concise sentences in natural Urdu script (اردو)",
  "dosageGuidanceEnglish": "General informational adult reference in English",
  "dosageGuidanceUrdu": "General informational reference in natural Urdu script (اردو)",
  "dailySchedule": {
    "pattern": "OD" | "BD" | "TDS" | "PRN",
    "foodRuleEn": "Specific meal rule e.g. 30 min before breakfast / After meals",
    "foodRuleUr": "کھانے کی ترتیب اردو میں",
    "morning": { "take": true | false, "dose": "1 Tab or —", "noteEn": "...", "noteUr": "..." },
    "afternoon": { "take": true | false, "dose": "1 Tab or —", "noteEn": "...", "noteUr": "..." },
    "night": { "take": true | false, "dose": "1 Tab or —", "noteEn": "...", "noteUr": "..." }
  },
  "sideEffectsEnglish": ["2 brief side effects"],
  "sideEffectsUrdu": ["2 brief side effects in Urdu"],
  "warningsEnglish": ["2-3 brief safety precautions"],
  "warningsUrdu": ["2-3 brief safety precautions in Urdu"]
}
Only set "isMedicine": false if the image is clearly not any medicine packaging (e.g. a person selfie, car, blank wall). If it IS a blurry or partial medicine photo, ALWAYS set "isMedicine": true and provide your best visual guess with an honest "confidenceScore" (0-100). Generate "dailySchedule" specifically for the identified brandName + genericSalt (never use a generic 3-slot placeholder).`;
}

const GEMINI_TIMEOUT_MS = 7000;
const GROQ_TIMEOUT_MS = 7000;
const FAST_GEMINI_MODELS = [
  "gemini-2.5-flash",
  "gemini-2.5-flash-lite",
  "gemini-3.8-flash",
];
const GROQ_VISION_MODEL = "meta-llama/llama-4-scout-17b-16e-instruct";
const GROQ_TEXT_MODELS = ["llama-3.3-70b-versatile", "llama-3.1-8b-instant"];
const RETRYABLE_STATUSES = new Set([401, 403, 404, 429, 503, 504]);
const MAX_TOTAL_ATTEMPTS = 6;

function buildMedicineNamePrompt(medicineName, todayIso) {
  return `You are DawaCheck, a pharmaceutical reference assistant for medicines sold in Pakistan and internationally.
Today's date is ${todayIso}.
The user entered the medicine name: "${medicineName}".

Identify this medicine and provide accurate, educational bilingual guidance in English and natural Urdu script (اردو).
- Set "isMedicine": true unless the input is clearly gibberish or not a medicine name.
- Extract "medicineName", "genericFormula", "manufacturer" (if commonly known in Pakistan, else ""), "batchNumber": "", "expiryDate": "Verify on Strip", "expiryStatus": "unreadable", "authenticityStatus": "unverified", "authenticityNotes": "Entered by medicine name. Always inspect the physical blister strip expiry date and seal before use."
- Provide "usesEnglish", "usesUrdu", "dosageGuidanceEnglish", "dosageGuidanceUrdu", "warningsEnglish" (2-4 items), "warningsUrdu" (2-4 items), and "confidenceScore" (e.g., 85).

Return ONLY valid JSON:
{
  "isMedicine": true,
  "medicineName": "string",
  "genericFormula": "string",
  "manufacturer": "string",
  "batchNumber": "",
  "expiryDate": "Verify on Strip",
  "expiryStatus": "unreadable",
  "authenticityStatus": "unverified",
  "authenticityNotes": "string",
  "usesEnglish": "string",
  "usesUrdu": "string",
  "dosageGuidanceEnglish": "string",
  "dosageGuidanceUrdu": "string",
  "dailySchedule": {
    "pattern": "OD" | "BD" | "TDS" | "PRN",
    "foodRuleEn": "string",
    "foodRuleUr": "string",
    "morning": { "take": true, "dose": "1 Tab", "noteEn": "string", "noteUr": "string" },
    "afternoon": { "take": false, "dose": "—", "noteEn": "string", "noteUr": "string" },
    "night": { "take": true, "dose": "1 Tab", "noteEn": "string", "noteUr": "string" }
  },
  "warningsEnglish": ["string"],
  "warningsUrdu": ["string"],
  "confidenceScore": 85
}`;
}

function buildOcrTextAnalysisPrompt({ ocrText, medicineNameHint, todayIso }) {
  return `You are DawaCheck, an expert Pakistani pharmaceutical packaging & OCR interpreter.
Today's date is ${todayIso}.
Vision image processing was unavailable, so client-side OCR (Tesseract) extracted the following noisy text from the medicine strip photo:
--- OCR TEXT START ---
${String(ocrText || "").slice(0, 3000)}
--- OCR TEXT END ---
${medicineNameHint ? `User hint: "${medicineNameHint}"` : ""}

Reconstruct the actual medicine sold in Pakistan/internationally from these printed packaging fragments (handle minor OCR typos like "Panad0l", "Am0xicillin", "Exp 08/27", "B.No"), classify expiry if clearly printed (compared against ${todayIso}), and provide bilingual English & natural Urdu script (اردو) guidance.
Return ONLY valid JSON matching the standard medicine structure with "isMedicine": true (unless clearly unrelated non-medicine text), "medicineName", "genericFormula", "manufacturer", "batchNumber", "expiryDate", "expiryStatus" ("safe"|"expiring_soon"|"expired"|"unreadable"), "authenticityStatus": "unverified", "authenticityNotes", "usesEnglish", "usesUrdu", "dosageGuidanceEnglish", "dosageGuidanceUrdu", "warningsEnglish", "warningsUrdu", "confidenceScore".`;
}

async function callGeminiModel({ model, apiKey, promptText, images = [], systemPrompt = "" }) {
  const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(
    model
  )}:generateContent`;

  const parts = [{ text: promptText }];
  for (const img of images) {
    if (img?.data && img?.mimeType) {
      parts.push({
        inlineData: {
          mimeType: img.mimeType,
          data: img.data,
        },
      });
    }
  }

  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), GEMINI_TIMEOUT_MS);

  const is25Flash = model.toLowerCase() === "gemini-2.5-flash";
  const generationConfig = {
    responseMimeType: "application/json",
    temperature: 0.2,
    ...(is25Flash ? { thinkingConfig: { thinkingBudget: 0 } } : {}),
  };

  let apiResponse;
  try {
    apiResponse = await fetch(endpoint, {
      method: "POST",
      signal: controller.signal,
      headers: {
        "Content-Type": "application/json",
        "x-goog-api-key": apiKey,
      },
      body: JSON.stringify({
        ...(systemPrompt
          ? { systemInstruction: { parts: [{ text: systemPrompt }] } }
          : {}),
        contents: [
          {
            role: "user",
            parts,
          },
        ],
        generationConfig,
      }),
    });
  } catch (networkError) {
    if (networkError?.name === "AbortError") {
      console.warn(`Gemini (${model}) timed out after ${GEMINI_TIMEOUT_MS}ms.`);
      return {
        apiResponse: { ok: false, status: 504 },
        responseData: { error: { message: `Timed out after ${GEMINI_TIMEOUT_MS}ms.` } },
      };
    }
    console.error(`Gemini network error (${model}):`, networkError);
    return {
      apiResponse: { ok: false, status: 503 },
      responseData: { error: { message: networkError?.message || "Network error" } },
    };
  } finally {
    clearTimeout(timeoutId);
  }

  const responseData = await apiResponse.json().catch(() => null);
  return { apiResponse, responseData };
}

function formatGeminiHttpError(status, responseData, model) {
  const remoteMessage = responseData?.error?.message?.trim() || "";
  if (remoteMessage) {
    console.warn(`Gemini HTTP ${status} (${model}):`, remoteMessage);
  }

  if (status === 401 || status === 403) {
    return new GeminiAnalysisError(
      "AI service authentication failed. Switching to reference fallback.",
      502,
      "GEMINI_AUTH_ERROR"
    );
  }

  if (status === 404 || status === 429 || status === 503 || status === 504) {
    return new GeminiAnalysisError(
      "AI vision servers are temporarily busy.",
      status === 404 ? 503 : status,
      "AI_BUSY"
    );
  }

  if (status === 400) {
    return new GeminiAnalysisError(
      "The uploaded image could not be processed cleanly. Please try a clearer photo.",
      400,
      "BAD_IMAGE"
    );
  }

  return new GeminiAnalysisError(
    "Live AI vision is temporarily unavailable.",
    503,
    "AI_BUSY"
  );
}

function resolveApiKeys() {
  const rawCombined = [
    process.env.GEMINI_API_KEY || "",
    process.env.GEMINI_API_KEYS || "",
  ]
    .filter(Boolean)
    .join(",");

  const keys = rawCombined
    .split(/[,\s]+/)
    .map((k) => k.trim())
    .filter(Boolean);

  return [...new Set(keys)];
}

function resolveOrderedGeminiModels() {
  const configured = (process.env.AI_MODEL || process.env.GEMINI_MODEL || "")
    .trim()
    .replace(/^models\//i, "")
    .toLowerCase();

  if (configured && configured !== "gemini-2.0-flash") {
    return [configured, ...FAST_GEMINI_MODELS.filter((m) => m !== configured)];
  }
  return [...FAST_GEMINI_MODELS];
}

function buildRotationQueue(apiKeys, models, firstPair) {
  const queue = [];
  const seen = new Set();

  for (const model of models) {
    for (const apiKey of apiKeys) {
      const signature = `${apiKey}::${model}`;
      if (signature === firstPair || seen.has(signature)) continue;
      seen.add(signature);
      queue.push({ apiKey, model });
    }
  }

  return queue;
}

async function callGroqJson({ promptText, images = [], systemPrompt = "" }) {
  const groqKey = process.env.GROQ_API_KEY?.trim();
  if (!groqKey) return null;

  const modelsToTry = images.length > 0 ? [GROQ_VISION_MODEL] : GROQ_TEXT_MODELS;

  for (const model of modelsToTry) {
    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), GROQ_TIMEOUT_MS);

    const content =
      images.length > 0
        ? [
            { type: "text", text: promptText },
            ...images.map((img) => ({
              type: "image_url",
              image_url: {
                url: `data:${img.mimeType || "image/jpeg"};base64,${img.data}`,
              },
            })),
          ]
        : promptText;

    const messages = [
      ...(systemPrompt ? [{ role: "system", content: systemPrompt }] : []),
      { role: "user", content },
    ];

    try {
      const response = await fetch(
        "https://api.groq.com/openai/v1/chat/completions",
        {
          method: "POST",
          signal: controller.signal,
          headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${groqKey}`,
          },
          body: JSON.stringify({
            model,
            temperature: 0.2,
            response_format: { type: "json_object" },
            messages,
          }),
        }
      );

      if (!response.ok) {
        continue;
      }

      const data = await response.json().catch(() => null);
      const rawText = data?.choices?.[0]?.message?.content || "";
      if (!rawText) continue;

      return extractAndParseJson(rawText);
    } catch {
      continue;
    } finally {
      clearTimeout(timeoutId);
    }
  }

  return null;
}

async function runGeminiJsonWithRotation({ promptText, images = [], systemPrompt = "" }) {
  const apiKeys = resolveApiKeys();
  if (apiKeys.length === 0) {
    const groqFallback = await callGroqJson({ promptText, images, systemPrompt });
    return groqFallback || null;
  }

  const orderedModels = resolveOrderedGeminiModels();
  let activeKey = apiKeys[0];
  let activeModel = orderedModels[0];
  let attempts = 1;

  let { apiResponse, responseData } = await callGeminiModel({
    model: activeModel,
    apiKey: activeKey,
    promptText,
    images,
    systemPrompt,
  });

  if (!apiResponse.ok && RETRYABLE_STATUSES.has(apiResponse.status)) {
    const rotationQueue = buildRotationQueue(
      apiKeys,
      orderedModels,
      `${activeKey}::${activeModel}`
    );

    for (const candidate of rotationQueue) {
      if (attempts >= MAX_TOTAL_ATTEMPTS) break;

      console.warn(
        `Gemini fallback ${attempts} (${activeModel} HTTP ${apiResponse.status} -> ${candidate.model}).`
      );

      attempts += 1;
      activeKey = candidate.apiKey;
      activeModel = candidate.model;

      ({ apiResponse, responseData } = await callGeminiModel({
        model: activeModel,
        apiKey: activeKey,
        promptText,
        images,
        systemPrompt,
      }));

      if (apiResponse.ok || apiResponse.status === 400) {
        break;
      }
    }
  }

  if (!apiResponse.ok) {
    if (apiResponse.status !== 400) {
      const groqFallback = await callGroqJson({ promptText, images, systemPrompt });
      if (groqFallback) return groqFallback;
    } else {
      console.warn("Gemini HTTP 400 received; returning null for local OCR fallback.");
    }
    const err = formatGeminiHttpError(apiResponse.status, responseData, activeModel);
    console.warn("Gemini cascade exhausted cleanly:", err.message);
    return null;
  }

  const candidateText =
    responseData?.candidates?.[0]?.content?.parts
      ?.map((part) => part?.text || "")
      .join("")
      .trim() || "";

  if (!candidateText) {
    const groqFallback = await callGroqJson({ promptText, images, systemPrompt });
    return groqFallback || null;
  }

  try {
    return extractAndParseJson(candidateText);
  } catch {
    console.warn("Unparseable JSON from Gemini; falling back to Groq/local.");
    const groqFallback = await callGroqJson({ promptText, images, systemPrompt });
    return groqFallback || null;
  }
}

/**
 * Sends 1 or 2 compressed medicine package images through the fast Gemini -> Groq -> OCR -> Pakistani Reference cascade.
 */
export async function analyzeMedicineImage({
  imageBase64,
  mimeType,
  secondaryImageBase64 = null,
  secondaryMimeType = null,
  medicineNameHint = "",
  fileNameHint = "",
  ocrText = "",
}) {
  const cleanBase64 = stripDataUrlPrefix(imageBase64);
  if (!cleanBase64 || cleanBase64.length < 50) {
    throw new GeminiAnalysisError(
      "Uploaded image data is empty or invalid.",
      400,
      "INVALID_IMAGE"
    );
  }

  const images = [{ mimeType, data: cleanBase64 }];
  const cleanSecondary = secondaryImageBase64
    ? stripDataUrlPrefix(secondaryImageBase64)
    : "";
  if (cleanSecondary && cleanSecondary.length >= 50) {
    images.push({
      mimeType: secondaryMimeType || "image/jpeg",
      data: cleanSecondary,
    });
  }

  const todayIso = new Date().toISOString().slice(0, 10);

  const cleanOcr = String(ocrText || "").trim();
  const cleanNameHint = String(medicineNameHint || "").trim();

  try {
    const parsedJson = await runGeminiJsonWithRotation({
      promptText: buildAnalysisPrompt(todayIso, images.length > 1),
      images,
      systemPrompt: STRICT_VISION_SYSTEM_PROMPT,
    });

    if (parsedJson) {
      const normalized = normalizeVisionMedicinePayload(
        parsedJson,
        cleanOcr,
        cleanNameHint,
        todayIso
      );
      if (normalized) {
        if (!normalized.isMedicine) {
          throw new GeminiAnalysisError(
            normalized.rejectionReason,
            400,
            "NOT_A_MEDICINE"
          );
        }
        return normalized;
      }
    }
  } catch (err) {
    if (
      err instanceof GeminiAnalysisError &&
      (err.code === "NOT_A_MEDICINE" || err.code === "BAD_IMAGE")
    ) {
      throw err;
    }
    console.warn("Primary vision cascade failed, engaging OCR/text fallback:", err?.message);
  }

  const combinedHint = [cleanNameHint, cleanOcr, fileNameHint].filter(Boolean).join(" ").trim();

  if (cleanOcr.length >= 3 || cleanNameHint.length >= 2) {
    const groqTextResult = await callGroqJson({
      promptText: cleanOcr
        ? buildOcrTextAnalysisPrompt({
            ocrText: cleanOcr,
            medicineNameHint: cleanNameHint,
            todayIso,
          })
        : buildMedicineNamePrompt(cleanNameHint, todayIso),
      images: [],
      systemPrompt: STRICT_VISION_SYSTEM_PROMPT,
    });

    if (groqTextResult) {
      const normalizedGroq = normalizeVisionMedicinePayload(
        groqTextResult,
        cleanOcr,
        cleanNameHint,
        todayIso
      );
      if (normalizedGroq && normalizedGroq.isMedicine) {
        return normalizedGroq;
      }
    }
  }

  const localMatch =
    matchPakistaniMedicineFallback(cleanNameHint) ||
    matchPakistaniMedicineFallback(cleanOcr) ||
    matchPakistaniMedicineFallback(combinedHint);
  if (localMatch) {
    return localMatch;
  }

  return buildSafeOfflineFallback(cleanNameHint || cleanOcr.slice(0, 60));
}

/**
 * Analyzes a user-entered medicine name via Gemini -> Groq -> Pakistani Reference Matcher.
 */
export async function analyzeMedicineByName({ medicineName }) {
  const cleanName = String(medicineName || "").trim();
  if (cleanName.length < 2) {
    throw new GeminiAnalysisError(
      "Please enter a valid medicine name.",
      400,
      "INVALID_MEDICINE_NAME"
    );
  }

  const todayIso = new Date().toISOString().slice(0, 10);
  const promptText = buildMedicineNamePrompt(cleanName, todayIso);

  try {
    const parsedJson = await runGeminiJsonWithRotation({
      promptText,
      images: [],
    });
    if (parsedJson) {
      const normalized = normalizeVisionMedicinePayload(
        parsedJson,
        "",
        cleanName,
        todayIso
      );
      if (normalized) {
        if (!normalized.isMedicine) {
          throw new GeminiAnalysisError(
            normalized.rejectionReason,
            400,
            "NOT_A_MEDICINE"
          );
        }
        return normalized;
      }
    }
  } catch (err) {
    if (err instanceof GeminiAnalysisError && err.code === "NOT_A_MEDICINE") {
      throw err;
    }
    console.warn("Medicine-by-name cloud AI failed, using local fallback:", err?.message);
  }

  const localMatch = matchPakistaniMedicineFallback(cleanName);
  if (localMatch) {
    return localMatch;
  }

  return buildSafeOfflineFallback(cleanName);
}

/**
 * Lightweight Gemini drug-to-drug interaction screening across medicines.
 */
export async function checkMedicineInteractionsWithAI({
  targetMedicine = null,
  cabinetList = [],
}) {
  const formattedCabinet = cabinetList
    .slice(0, 20)
    .map(
      (item, idx) =>
        `${idx + 1}. ${item.medicineName}${
          item.genericFormula ? ` (${item.genericFormula})` : ""
        } [Member: ${item.familyMember || "Self"}]`
    )
    .join("\n");

  const targetSection = targetMedicine?.medicineName
    ? `Target medicine being checked:\n- ${targetMedicine.medicineName}${
        targetMedicine.genericFormula
          ? ` (${targetMedicine.genericFormula})`
          : ""
      }\n\nExisting Family Cabinet medicines:\n${formattedCabinet}`
    : `Check pairwise drug-to-drug interactions among these Family Cabinet medicines:\n${formattedCabinet}`;

  const promptText = `You are a clinical pharmacist reference assistant.
Review the medicines below for clinically relevant drug-to-drug interactions or overlapping drug classes (such as duplicate NSAIDs, anticoagulants + NSAIDs, sedatives, or overlapping antibiotics/antihistamines).

${targetSection}

Return ONLY valid JSON:
{
  "overallRisk": "none" | "caution" | "warning",
  "interactions": [
    {
      "medicineA": "string",
      "medicineB": "string",
      "severity": "info" | "caution" | "warning",
      "summaryEnglish": "Concise 1-2 sentence clinical reference note.",
      "summaryUrdu": "مختصر اور واضح اردو وضاحت۔"
    }
  ]
}
If no notable interactions are found, return { "overallRisk": "none", "interactions": [] }.`;

  const parsedJson = await runGeminiJsonWithRotation({
    promptText,
    images: [],
  });

  const validated = interactionResponseSchema.safeParse(parsedJson);
  if (!validated.success) {
    return { overallRisk: "none", interactions: [] };
  }
  return validated.data;
}

/**
 * Multi-medicine interaction checker (2-4 medicines) using Gemini -> Groq -> deterministic Pakistani clinical fallback.
 */
export async function analyzeMultiMedicineInteractions({ medicines = [] }) {
  const cleanMeds = medicines
    .map((m) => String(m || "").trim())
    .filter(Boolean)
    .slice(0, 4);

  const localFallback = checkDrugInteractionsLocally(cleanMeds);

  const promptText = `You are a clinical pharmacist drug-interaction screening assistant for medicines commonly sold in Pakistan.
Screen the following ${cleanMeds.length} medicines together:
${cleanMeds.map((m, idx) => `${idx + 1}. ${m}`).join("\n")}

Identify:
- Any duplicate active ingredients / overlapping drug classes (e.g., two NSAIDs, duplicate Paracetamol, PPI + Clopidogrel).
- Overall severity: "Safe", "Moderate Caution", or "High Risk / Avoid".
- Pair-by-pair clinical guidance in clear English and natural RTL Urdu script (اردو).

Return ONLY valid JSON:
{
  "overallSeverity": "Safe" | "Moderate Caution" | "High Risk / Avoid",
  "duplicateSalts": [
    {
      "salt": "string",
      "medicineA": "string",
      "medicineB": "string",
      "summaryEnglish": "string",
      "summaryUrdu": "string"
    }
  ],
  "pairs": [
    {
      "medicineA": "string",
      "medicineB": "string",
      "severity": "Safe" | "Moderate Caution" | "High Risk / Avoid",
      "summaryEnglish": "string",
      "summaryUrdu": "string"
    }
  ],
  "summaryEnglish": "string",
  "summaryUrdu": "string"
}`;

  try {
    const parsedJson = await runGeminiJsonWithRotation({
      promptText,
      images: [],
    });
    const validated = multiInteractionOutputSchema.safeParse(parsedJson);
    if (validated.success) {
      const data = validated.data;
      // Ensure critical local duplicate salts or high-risk rules are never under-reported
      const severityRank = {
        Safe: 0,
        "Moderate Caution": 1,
        "High Risk / Avoid": 2,
      };
      const aiRank = severityRank[data.overallSeverity] ?? 0;
      const localRank = severityRank[localFallback.overallSeverity] ?? 0;
      const finalSeverity =
        localRank > aiRank ? localFallback.overallSeverity : data.overallSeverity;

      const mergedDuplicates =
        data.duplicateSalts.length > 0
          ? data.duplicateSalts
          : localFallback.duplicateSalts;

      return {
        overallSeverity: finalSeverity,
        duplicateSalts: mergedDuplicates,
        pairs: data.pairs.length > 0 ? data.pairs : localFallback.pairs,
        summaryEnglish:
          localRank > aiRank ? localFallback.summaryEnglish : data.summaryEnglish,
        summaryUrdu:
          localRank > aiRank ? localFallback.summaryUrdu : data.summaryUrdu,
        checkedMedicines: localFallback.checkedMedicines,
        source: "ai",
      };
    }
  } catch (err) {
    console.warn("Multi-medicine interaction AI failed, using clinical fallback:", err?.message);
  }

  return localFallback;
}

/**
 * Finds bioequivalent Pakistani generic/brand alternatives for a brand or active salt.
 */
export async function findGenericAlternatives({ query }) {
  const cleanQuery = String(query || "").trim();
  const localCatalog = findGenericEquivalentsLocally(cleanQuery);
  if (localCatalog) {
    return localCatalog;
  }

  const promptText = `You are DawaCheck, an expert Pakistani DRAP pharmaceutical reference assistant.
The user searched for: "${cleanQuery}".

Identify its active generic salt and list 3-4 widely available Pakistani bioequivalent brands/alternatives with realistic estimated PKR pack prices, therapeutic class in English & Urdu (اردو), and bioequivalence guidance in English & natural Urdu script (اردو).

Return ONLY valid JSON:
{
  "brandName": "string",
  "genericSalt": "string",
  "therapeuticClass": "string",
  "therapeuticClassUrdu": "string",
  "referenceBrand": {
    "name": "string",
    "manufacturer": "string",
    "packPricePkr": "PKR ..."
  },
  "alternatives": [
    {
      "brandName": "string",
      "manufacturer": "string",
      "strength": "string",
      "packPricePkr": "PKR ...",
      "savingsNote": "string"
    }
  ],
  "bioequivalenceNotesEn": "string",
  "bioequivalenceNotesUr": "string"
}`;

  try {
    const parsedJson = await runGeminiJsonWithRotation({
      promptText,
      images: [],
    });
    const validated = genericEquivalenceSchema.safeParse(parsedJson);
    if (validated.success) {
      return {
        ...validated.data,
        source: "ai",
      };
    }
  } catch (err) {
    console.warn("Generic finder AI failed, using safe fallback:", err?.message);
  }

  return {
    brandName: cleanQuery,
    genericSalt: `Confirm active salt for "${cleanQuery}" on strip`,
    therapeuticClass: "Registered Pharmaceutical Formulation",
    therapeuticClassUrdu: "رجسٹرڈ طبی فارمولا (مقامی تصدیق درکار)",
    referenceBrand: {
      name: cleanQuery,
      manufacturer: "Check printed strip manufacturer",
      packPricePkr: "Confirm at licensed pharmacy",
    },
    alternatives: [
      {
        brandName: `Ask pharmacist for DRAP bioequivalent of "${cleanQuery}"`,
        manufacturer: "Licensed Pakistani Pharma",
        strength: "Match exact mg/ml strength",
        packPricePkr: "Compare strip MRP",
        savingsNote: "Verify identical salt",
      },
    ],
    bioequivalenceNotesEn:
      "Ask a licensed Pakistani pharmacist to match the exact generic salt and milligram strength before selecting an alternative brand.",
    bioequivalenceNotesUr:
      "متبادل برانڈ لینے سے پہلے مستند فارماسسٹ سے اصل فعال فارمولا اور ملی گرام کی طاقت یکساں ہونے کی تصدیق ضرور کروائیں۔",
    source: "safe-fallback",
  };
}

/**
 * Bilingual AI Symptom & OTC Guidance Checker (English, Roman Urdu, Urdu) with Food & Drug interaction hints.
 */
export async function analyzeSymptomsWithAI({ symptoms }) {
  const cleanSymptoms = String(symptoms || "").trim();
  const localFallback = getSymptomGuidanceFallback(cleanSymptoms);

  const promptText = `You are DawaCheck, a caring Pakistani clinical pharmacy & symptom reference assistant.
The user entered symptoms in English, Roman Urdu, or Urdu:
"${cleanSymptoms}"

Provide safe, non-diagnostic educational guidance in clear English AND natural Urdu script (اردو), including:
- Possible common causes (English & Urdu)
- Safe general OTC options commonly available in Pakistan (e.g., Panadol, ORS, Gaviscon, Rigix, Softin — NEVER prescribe antibiotics like Augmentin/Azomax without a doctor, and always include a reminder to consult a doctor/pharmacist)
- Food & Drug Interaction hints ("foodAvoidEn" & "foodAvoidUr": e.g., empty stomach vs after meal, avoiding excess caffeine/tea/dairy with certain medicines)
- Gentle home care tips (English & Urdu)
- Red flag warning signs when to see a doctor immediately (English & Urdu)

Return ONLY strictly valid JSON:
{
  "symptomsSummary": "Short normalized label e.g. Fever & Headache",
  "possibleCausesEn": "string",
  "possibleCausesUr": "string",
  "otcGuidanceEn": "string",
  "otcGuidanceUr": "string",
  "foodAvoidEn": "string",
  "foodAvoidUr": "string",
  "homeCareEn": "string",
  "homeCareUr": "string",
  "redFlagsEn": "string",
  "redFlagsUr": "string"
}`;

  try {
    const parsedJson = await runGeminiJsonWithRotation({
      promptText,
      images: [],
    });
    if (parsedJson) {
      const validated = symptomCheckOutputSchema.safeParse(parsedJson);
      if (validated.success) {
        return {
          ...validated.data,
          disclaimerEn: localFallback.disclaimerEn,
          disclaimerUr: localFallback.disclaimerUr,
          source: "ai",
        };
      }
    }
  } catch (err) {
    console.warn("Symptom checker AI failed, using clinical fallback:", err?.message);
  }

  return localFallback;
}
