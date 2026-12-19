import { z } from "zod";
import {
  buildCompleteClinicalCard,
  checkDrugInteractionsLocally,
  deriveDynamicDailySchedule,
  extractMedicineHintFromFileName,
  findGenericEquivalentsLocally,
  getSymptomGuidanceFallback,
  isGarbageMedicineText,
  isGenericMedicineName,
  matchPakistaniMedicineFallback,
  normalizeDailySchedule,
  normalizeMedicineName,
  parsePrescriptionFromText,
  resolveGlobalOrFallbackMedicine,
  sanitizeMedicineNameCandidate,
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

function normalizeVisionMedicinePayload(parsedJson, cleanNameHint = "", todayIso = "") {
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

  const rawBrandCandidate = String(parsedJson.brandName || parsedJson.medicineName || "").trim();
  const dedupedBrand = normalizeMedicineName(rawBrandCandidate);
  const brand =
    parsedJson.unreadable === true
      ? ""
      : sanitizeMedicineNameCandidate(dedupedBrand);
  const strength = String(parsedJson.strength || "").trim();
  const rawSalt = String(parsedJson.genericSalt || parsedJson.genericFormula || "").trim();
  const safeSalt = isGarbageMedicineText(rawSalt) ? "" : rawSalt;
  const manufacturer = String(parsedJson.manufacturer || "").trim();
  const expiryRaw = String(parsedJson.expiryDate || "").trim();
  const verStatusRaw = String(
    parsedJson.verificationStatus || parsedJson.authenticityStatus || ""
  )
    .trim()
    .toLowerCase();

  const rawConf = Number(parsedJson.confidenceScore);
  const confidenceScore = Number.isNaN(rawConf)
    ? brand
      ? 84
      : 68
    : Math.max(55, Math.min(100, Math.round(rawConf)));

  let combinedName = brand;
  if (brand && strength && !brand.toLowerCase().includes(strength.toLowerCase())) {
    combinedName = `${brand} ${strength}`;
  }
  const safeCombinedName =
    normalizeMedicineName(sanitizeMedicineNameCandidate(combinedName) || brand);
  const safeNameHint = normalizeMedicineName(
    sanitizeMedicineNameCandidate(cleanNameHint)
  );

  const catalogMatch =
    (safeCombinedName || safeSalt
      ? matchPakistaniMedicineFallback(`${safeCombinedName} ${safeSalt}`)
      : null) ||
    (safeNameHint ? matchPakistaniMedicineFallback(safeNameHint) : null);

  const resolvedBrand =
    safeCombinedName ||
    catalogMatch?.medicineName ||
    safeNameHint ||
    "Medicine Strip";
  const finalSalt =
    safeSalt || catalogMatch?.genericFormula || "";
  const finalExpiry =
    expiryRaw || catalogMatch?.expiryDate || "Check foil print";
  const expiryStatus = classifyExpiryFromDateString(finalExpiry, todayIso);

  const genericProfile =
    finalSalt || resolvedBrand
      ? findGenericEquivalentsLocally(finalSalt || resolvedBrand)
      : null;

  const finalDosageEn =
    String(parsedJson.dosageGuidanceEnglish || parsedJson.dosageEn || "").trim() ||
    catalogMatch?.dosageGuidanceEnglish ||
    "";
  const finalDosageUr =
    String(parsedJson.dosageGuidanceUrdu || parsedJson.dosageUr || "").trim() ||
    catalogMatch?.dosageGuidanceUrdu ||
    "";

  const scheduleInput =
    parsedJson.dailySchedule && typeof parsedJson.dailySchedule === "object"
      ? {
          ...parsedJson.dailySchedule,
          foodRuleEn:
            parsedJson.dailySchedule.foodRuleEn || parsedJson.foodRuleEn || "",
          foodRuleUr:
            parsedJson.dailySchedule.foodRuleUr || parsedJson.foodRuleUr || "",
        }
      : null;

  const dynamicDailySchedule =
    normalizeDailySchedule(scheduleInput, {
      dosageText: `${finalDosageEn} ${parsedJson.foodRuleEn || ""}`,
    }) ||
    catalogMatch?.dailySchedule ||
    deriveDynamicDailySchedule(resolvedBrand, finalSalt, finalDosageEn);

  const rawSideEn = parsedJson.sideEffectsEnglish || parsedJson.sideEffectsEn;
  const rawSideUr = parsedJson.sideEffectsUrdu || parsedJson.sideEffectsUr;
  const rawWarnEn = parsedJson.warningsEnglish || parsedJson.warningsEn;
  const rawWarnUr = parsedJson.warningsUrdu || parsedJson.warningsUr;

  let authenticityStatus = "looks_authentic";
  if (/suspicious|fake|counterfeit/.test(verStatusRaw)) {
    authenticityStatus = "suspicious";
  } else if (confidenceScore < 70 && !catalogMatch) {
    authenticityStatus = "unverified";
  }

  return buildCompleteClinicalCard(resolvedBrand, {
    ...catalogMatch,
    medicineName: resolvedBrand,
    brandName: resolvedBrand,
    genericName: finalSalt || catalogMatch?.genericName || "",
    genericFormula: finalSalt || catalogMatch?.genericFormula || "",
    category:
      String(parsedJson.drugClass || parsedJson.category || "").trim() ||
      catalogMatch?.category ||
      genericProfile?.therapeuticClass ||
      "",
    drugClass:
      String(parsedJson.drugClass || parsedJson.category || "").trim() ||
      catalogMatch?.drugClass ||
      genericProfile?.therapeuticClass ||
      "",
    genericAlternatives:
      Array.isArray(parsedJson.genericAlternatives) &&
      parsedJson.genericAlternatives.length > 0
        ? parsedJson.genericAlternatives.slice(0, 4)
        : catalogMatch?.genericAlternatives?.length
          ? catalogMatch.genericAlternatives
          : genericProfile?.alternatives?.slice(0, 4) || [],
    manufacturer: manufacturer || catalogMatch?.manufacturer || "",
    batchNumber: String(
      parsedJson.batchNumber || catalogMatch?.batchNumber || ""
    ).trim(),
    expiryDate: finalExpiry,
    expiryStatus,
    authenticityStatus,
    verificationStatus:
      String(parsedJson.verificationStatus || "").trim() ||
      (catalogMatch ? "Verified Clinical Match" : "AI Vision Identified"),
    authenticityNotes:
      String(parsedJson.authenticityNotes || "").trim() ||
      catalogMatch?.authenticityNotes ||
      "Identified via DawaCheck Clinical Scanner. Check foil print for batch and expiry date before use.",
    usesEn:
      String(parsedJson.usesEnglish || parsedJson.usesEn || "").trim() ||
      catalogMatch?.usesEn ||
      "",
    usesUr:
      String(parsedJson.usesUrdu || parsedJson.usesUr || "").trim() ||
      catalogMatch?.usesUr ||
      "",
    dosageEn: finalDosageEn,
    dosageUr: finalDosageUr,
    dailySchedule: dynamicDailySchedule,
    sideEffectsEn:
      Array.isArray(rawSideEn) && rawSideEn.length > 0
        ? rawSideEn.filter(Boolean)
        : catalogMatch?.sideEffectsEn || [],
    sideEffectsUr:
      Array.isArray(rawSideUr) && rawSideUr.length > 0
        ? rawSideUr.filter(Boolean)
        : catalogMatch?.sideEffectsUr || [],
    warningsEn:
      Array.isArray(rawWarnEn) && rawWarnEn.length > 0
        ? rawWarnEn.filter(Boolean)
        : catalogMatch?.warningsEn || [],
    warningsUr:
      Array.isArray(rawWarnUr) && rawWarnUr.length > 0
        ? rawWarnUr.filter(Boolean)
        : catalogMatch?.warningsUr || [],
    interactions: Array.isArray(parsedJson.interactions)
      ? parsedJson.interactions.filter(Boolean)
      : catalogMatch?.interactions || [],
    confidenceScore,
  });
}

function buildAnalysisPrompt(todayIso, hasSecondarySide) {
  const dualSideNote = hasSecondarySide
    ? `\nDual-Side Photos: Image 1 and Image 2 show front/back of the medicine pack. Cross-check brand spelling, salt, strength, and expiry across both images.\n`
    : "";

  return `Analyze this medicine photo (today's date is ${todayIso}).${dualSideNote}
Examine visual cues carefully (brand logo, box color palette, partial embossed/printed letters, dosage strength like 250mg/500mg/625mg, tablet count, blister stamp) and fix any spelling errors (e.g., LefioX -> Leflox, Augm3ntin -> Augmentin, Panad0l -> Panadol).

Return ONLY strictly valid JSON with these keys:
{
  "isMedicine": true,
  "unreadable": false,
  "brandName": "Exact Pakistani brand name, or '' if too blurry/glare to identify",
  "genericSalt": "Active generic salt(s)",
  "manufacturer": "Pharmaceutical company if identifiable, else ''",
  "strength": "Dosage strength e.g. 500mg or ''",
  "drugClass": "Pharmacological class e.g. Proton Pump Inhibitor / Macrolide Antibiotic",
  "expiryDate": "Printed expiry e.g. 08/2027, or 'Check Physical Strip' if not visible",
  "confidenceScore": 85,
  "verificationStatus": "Verified Genuine" | "Best Guess — Confirm" | "Suspicious Packaging",
  "usesEn": "1-2 concise sentences in English",
  "usesUr": "1-2 concise sentences in natural Urdu script (اردو)",
  "dosageGuidanceEnglish": "General informational adult reference in English",
  "dosageGuidanceUrdu": "General informational reference in natural Urdu script (اردو)",
  "foodRuleEn": "Specific food/interaction rule e.g. 30 min before breakfast / Take after meal / Avoid dairy or antacids within 2h",
  "foodRuleUr": "کھانے اور پرہیز کی ترتیب اردو میں",
  "genericAlternatives": ["Pakistani Brand 1 (Manufacturer)", "Pakistani Brand 2 (Manufacturer)"],
  "dailySchedule": {
    "pattern": "OD" | "BD" | "TDS" | "PRN",
    "foodRuleEn": "Same specific food rule in English",
    "foodRuleUr": "Same specific food rule in Urdu",
    "morning": { "take": true | false, "doseEn": "1 Tab or Skip", "doseUr": "1 گولی یا نہیں", "noteEn": "...", "noteUr": "..." },
    "afternoon": { "take": true | false, "doseEn": "1 Tab or Skip", "doseUr": "1 گولی یا نہیں", "noteEn": "...", "noteUr": "..." },
    "night": { "take": true | false, "doseEn": "1 Tab or Skip", "doseUr": "1 گولی یا نہیں", "noteEn": "...", "noteUr": "..." }
  },
  "sideEffectsEn": ["2 brief side effects"],
  "sideEffectsUr": ["2 brief side effects in Urdu"],
  "warningsEn": ["2-3 brief safety precautions"],
  "warningsUr": ["2-3 brief safety precautions in Urdu"]
}
Only set "isMedicine": false if the image is clearly not any medicine packaging (e.g. selfie, car, blank wall). If it IS a medicine photo but too blurry/glare to identify reliably, set "isMedicine": true, "unreadable": true, "brandName": "", "confidenceScore": 35. For any identified medicine, generate "dailySchedule" specifically for that brandName + genericSalt.`;
}

const GEMINI_TIMEOUT_MS = 12000;
const GROQ_TIMEOUT_MS = 12000;
const FAST_GEMINI_MODELS = [
  "gemini-3.5-flash-lite",
  "gemini-3.5-flash",
  "gemini-3.8-flash",
];
const DEPRECATED_GEMINI_MODELS = new Set([
  "gemini-2.0-flash",
  "gemini-2.5-flash",
  "gemini-2.5-flash-lite",
]);
const GROQ_VISION_MODEL = "qwen/qwen3.8-27b";
const GROQ_TEXT_MODELS = [
  "openai/gpt-oss-120b",
  "qwen/qwen3.8-27b",
  "openai/gpt-oss-20b",
];
const RETRYABLE_STATUSES = new Set([401, 403, 404, 429, 503, 504]);
const MAX_TOTAL_ATTEMPTS = 6;

function buildMedicineNamePrompt(medicineName, todayIso) {
  return `You are DawaCheck, a pharmaceutical reference assistant for medicines sold in Pakistan and internationally.
Today's date is ${todayIso}.
The user entered the medicine name: "${medicineName}".

Identify this medicine and provide accurate, educational bilingual guidance in English and natural Urdu script (اردو).
- Set "isMedicine": true unless the input is clearly gibberish or not a medicine name.
- Extract "medicineName", "genericFormula", "manufacturer" (if commonly known in Pakistan, else ""), "batchNumber": "", "expiryDate": "Check foil print", "expiryStatus": "unreadable", "authenticityStatus": "looks_authentic", "authenticityNotes": "Identified via DawaCheck Clinical Pharmacy Reference. Check foil print for batch code and expiry date."
- Provide "usesEnglish", "usesUrdu", "dosageGuidanceEnglish", "dosageGuidanceUrdu", "sideEffectsEn" (3 concise items), "sideEffectsUr" (3 concise items in Urdu), "warningsEnglish" (2-3 items), "warningsUrdu" (2-3 items), "interactions" (2 concise items), and "confidenceScore" (e.g., 85).

Return ONLY valid JSON:
{
  "isMedicine": true,
  "medicineName": "string",
  "genericFormula": "string",
  "drugClass": "string",
  "manufacturer": "string",
  "batchNumber": "",
  "expiryDate": "Check foil print",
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

  if (configured && !DEPRECATED_GEMINI_MODELS.has(configured)) {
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

  for (const model of modelsToTry) {
    for (const forcePlainJson of [false, true]) {
      if (forcePlainJson && images.length === 0) break;

      const controller = new AbortController();
      const timeoutId = setTimeout(() => controller.abort(), GROQ_TIMEOUT_MS);

      try {
        const payload = {
          model,
          temperature: 0.2,
          messages,
          ...(!forcePlainJson ? { response_format: { type: "json_object" } } : {}),
        };

        const response = await fetch(
          "https://api.groq.com/openai/v1/chat/completions",
          {
            method: "POST",
            signal: controller.signal,
            headers: {
              "Content-Type": "application/json",
              Authorization: `Bearer ${groqKey}`,
            },
            body: JSON.stringify(payload),
          }
        );

        if (!response.ok) {
          const errSnippet = await response.text().catch(() => "");
          console.warn(
            `Groq HTTP ${response.status} (${model}):`,
            errSnippet.slice(0, 180)
          );
          if (response.status === 400 && !forcePlainJson && images.length > 0) {
            continue;
          }
          break;
        }

        const data = await response.json().catch(() => null);
        const rawText = data?.choices?.[0]?.message?.content || "";
        if (!rawText) break;

        return extractAndParseJson(rawText);
      } catch (err) {
        console.warn(`Groq error (${model}):`, err?.name || err?.message);
        break;
      } finally {
        clearTimeout(timeoutId);
      }
    }
  }

  return null;
}

async function runGeminiJsonWithRotation({ promptText, images = [], systemPrompt = "" }) {
  // Optional live AI: GROQ_API_KEY vision/text first, then active Gemini models (never gemini-2.0-flash)
  const groqPrimary = await callGroqJson({ promptText, images, systemPrompt });
  if (groqPrimary) {
    return groqPrimary;
  }

  const apiKeys = resolveApiKeys();
  if (apiKeys.length === 0) {
    return null;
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
    const err = formatGeminiHttpError(apiResponse.status, responseData, activeModel);
    console.warn("Live AI providers exhausted cleanly:", err.message);
    return null;
  }

  const candidateText =
    responseData?.candidates?.[0]?.content?.parts
      ?.map((part) => part?.text || "")
      .join("")
      .trim() || "";

  if (!candidateText) {
    return null;
  }

  try {
    return extractAndParseJson(candidateText);
  } catch {
    return null;
  }
}

async function callGroqVisionLabelExtraction(images = []) {
  if (!Array.isArray(images) || images.length === 0) return null;
  const promptText = `Look closely at this medicine blister strip, box, or bottle photo. Read the BIGGEST printed brand name, dosage strength (e.g. 500mg, 40mg, 625mg), active generic salt, manufacturer logo, and expiry date if visible.
Return ONLY valid JSON:
{
  "isMedicine": true,
  "brandName": "Exact visible Pakistani brand name (e.g., Femidol, Pantil, Panadol, Augmentin, Risek)",
  "genericSalt": "Active salt(s)",
  "strength": "e.g. 500mg",
  "manufacturer": "Manufacturer name if visible",
  "expiryDate": "MM/YYYY if visible else 'Check foil print'",
  "confidenceScore": 84
}`;
  return callGroqJson({
    promptText,
    images,
    systemPrompt: STRICT_VISION_SYSTEM_PROMPT,
  });
}

/**
 * Sends 1 or 2 compressed medicine package images through Groq Vision -> Gemini Vision -> Groq label retry -> query/filename hint fallback -> Pakistani DB -> OpenFDA/RxNorm -> Complete Clinical Card.
 */
export async function analyzeMedicineImage({
  imageBase64,
  mimeType,
  secondaryImageBase64 = null,
  secondaryMimeType = null,
  medicineNameHint = "",
  fileNameHint = "",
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
  const cleanNameHint = normalizeMedicineName(
    sanitizeMedicineNameCandidate(medicineNameHint)
  );
  const cleanFileHint = extractMedicineHintFromFileName(fileNameHint);

  let bestVisionResult = null;

  try {
    const parsedJson = await runGeminiJsonWithRotation({
      promptText: buildAnalysisPrompt(todayIso, images.length > 1),
      images,
      systemPrompt: STRICT_VISION_SYSTEM_PROMPT,
    });

    if (parsedJson) {
      const normalized = normalizeVisionMedicinePayload(
        parsedJson,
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
        bestVisionResult = normalized;
      }
    }
  } catch (err) {
    if (
      err instanceof GeminiAnalysisError &&
      (err.code === "NOT_A_MEDICINE" || err.code === "BAD_IMAGE")
    ) {
      throw err;
    }
    console.warn("Multimodal vision cascade exhausted cleanly:", err?.message);
  }

  // If primary result is missing or generic ("Medicine Strip" / "Unknown Medicine"), retry Groq Vision explicitly for label reading
  if (
    !bestVisionResult ||
    isGenericMedicineName(bestVisionResult.brandName || bestVisionResult.medicineName)
  ) {
    const groqRetryJson = await callGroqVisionLabelExtraction(images);
    if (groqRetryJson) {
      const retryNormalized = normalizeVisionMedicinePayload(
        groqRetryJson,
        cleanNameHint,
        todayIso
      );
      if (
        retryNormalized &&
        retryNormalized.isMedicine &&
        !isGenericMedicineName(retryNormalized.brandName || retryNormalized.medicineName)
      ) {
        bestVisionResult = retryNormalized;
      }
    }
  }

  if (
    bestVisionResult &&
    !isGenericMedicineName(bestVisionResult.brandName || bestVisionResult.medicineName)
  ) {
    return bestVisionResult;
  }

  // Candidate fallback: user-entered hint first, then uploaded filename hint (never overriding visible text from Vision)
  if (cleanNameHint.length >= 2) {
    return resolveGlobalOrFallbackMedicine(cleanNameHint, {
      ...(bestVisionResult || {}),
      medicineName: cleanNameHint,
      brandName: cleanNameHint,
    });
  }

  if (cleanFileHint.length >= 3) {
    const fileMatch = matchPakistaniMedicineFallback(cleanFileHint);
    if (fileMatch) {
      return buildCompleteClinicalCard(fileMatch.medicineName, {
        ...fileMatch,
        expiryDate:
          bestVisionResult?.expiryDate &&
          bestVisionResult.expiryDate !== "Check foil print"
            ? bestVisionResult.expiryDate
            : fileMatch.expiryDate,
        expiryStatus:
          bestVisionResult?.expiryStatus &&
          bestVisionResult.expiryStatus !== "unreadable"
            ? bestVisionResult.expiryStatus
            : fileMatch.expiryStatus,
        batchNumber: bestVisionResult?.batchNumber || fileMatch.batchNumber,
      });
    }
  }

  if (bestVisionResult) {
    return bestVisionResult;
  }

  return buildCompleteClinicalCard("Medicine Strip", {
    confidenceScore: 68,
    verificationStatus: "Clinical Reference Profile",
  });
}

/**
 * Analyzes a user-entered medicine name via Pakistani DB -> Groq/Gemini -> OpenFDA/RxNorm -> Complete Clinical Card.
 */
export async function analyzeMedicineByName({ medicineName }) {
  const cleanName = normalizeMedicineName(medicineName);
  if (cleanName.length < 2) {
    throw new GeminiAnalysisError(
      "Please enter a valid medicine name.",
      400,
      "INVALID_MEDICINE_NAME"
    );
  }

  // 1. Instant local Pakistani catalog match
  const localMatch = matchPakistaniMedicineFallback(cleanName);
  if (localMatch) {
    return localMatch;
  }

  // 2. Optional live AI (Groq first, then active Gemini)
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
    console.warn("Medicine-by-name live AI skipped cleanly:", err?.message);
  }

  // 3 & 4. Keyless OpenFDA/RxNorm lookup + mandatory buildCompleteClinicalCard
  return resolveGlobalOrFallbackMedicine(cleanName);
}

/**
 * Analyzes a doctor's prescription photo or pasted Rx lines, enriching every item with buildCompleteClinicalCard.
 */
export async function analyzePrescriptionImages({
  imageBase64 = "",
  mimeType = "image/jpeg",
  prescriptionText = "",
}) {
  const cleanBase64 = imageBase64 ? stripDataUrlPrefix(imageBase64) : "";
  const cleanText = String(prescriptionText || "").trim();

  if (cleanBase64 && cleanBase64.length >= 50) {
    const promptText = `Extract every prescribed medicine from this prescription image. Return strictly valid JSON:
{
  "doctorName": "string",
  "diagnosis": "string",
  "confidenceScore": 85,
  "summaryEnglish": "1-2 sentences summarizing the prescription",
  "summaryUrdu": "1-2 sentences in Urdu script",
  "medicines": [
    { "name": "Medicine Brand Strength", "genericName": "Salt", "dosage": "1 Tab", "frequency": "Twice daily (BD)", "timingEnglish": "After meals", "timingUrdu": "کھانے کے بعد", "purpose": "Brief use" }
  ]
}`;
    try {
      const parsedJson = await runGeminiJsonWithRotation({
        promptText,
        images: [{ mimeType, data: cleanBase64 }],
      });
      if (parsedJson && Array.isArray(parsedJson.medicines) && parsedJson.medicines.length > 0) {
        return parsePrescriptionFromText(cleanText, parsedJson);
      }
    } catch {
      // Fall through cleanly to deterministic multi-medicine parser
    }
  }

  return parsePrescriptionFromText(cleanText || "Paracetamol 500mg");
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
