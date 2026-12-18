import { z } from "zod";
import {
  buildSafeOfflineFallback,
  checkDrugInteractionsLocally,
  findGenericEquivalentsLocally,
  matchPakistaniMedicineFallback,
  parsePrescriptionFromOcr,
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
const DEFAULT_PRESCRIPTION_REJECTION =
  "This image does not appear to be a handwritten or printed medical prescription.";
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

const prescriptionRejectedSchema = z.object({
  isPrescription: z.literal(false),
  rejectionReason: nullSafeString(DEFAULT_PRESCRIPTION_REJECTION),
});

const prescriptionMedicineSchema = z.object({
  name: nullSafeString("Prescribed Medicine"),
  genericFormula: nullSafeString(""),
  dosage: nullSafeString("As directed"),
  timingEnglish: nullSafeString("Follow your doctor's timing instructions."),
  timingUrdu: nullSafeString("ڈاکٹر کی ہدایت کے مطابق مقررہ وقت پر لیں۔"),
  duration: nullSafeString("As prescribed"),
  notesEnglish: nullSafeString(""),
  notesUrdu: nullSafeString(""),
});

const prescriptionAcceptedSchema = z.object({
  isPrescription: z.literal(true),
  doctorName: nullSafeString(""),
  prescriptionDate: nullSafeString(""),
  summaryEnglish: nullSafeString(
    "Prescription medications extracted below. Verify every item with a licensed pharmacist before use."
  ),
  summaryUrdu: nullSafeString(
    "نسخے میں لکھی ادویات نیچے دی گئی ہیں۔ استعمال سے پہلے مستند فارماسسٹ سے تصدیق ضرور کریں۔"
  ),
  medicines: z
    .array(prescriptionMedicineSchema)
    .nullable()
    .optional()
    .transform((arr) => (Array.isArray(arr) ? arr : [])),
  warningsEnglish: nullSafeStringArray(),
  warningsUrdu: nullSafeStringArray(),
  confidenceScore: nullSafeConfidence(),
});

const prescriptionResponseSchema = z.discriminatedUnion("isPrescription", [
  prescriptionRejectedSchema,
  prescriptionAcceptedSchema,
]);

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

function buildAnalysisPrompt(todayIso, hasSecondarySide) {
  const dualSideNote = hasSecondarySide
    ? `\nDual-Side Inspection: Two photos are attached. Image 1 is the back/printed label side and Image 2 is the front/blister/tablet side. Cross-check tablet color/shape, foil embossing, blister alignment, and brand consistency across BOTH sides in "authenticityStatus" and "authenticityNotes".\n`
    : "";

  return `You are DawaCheck, a strict pharmaceutical packaging analyzer for medicines sold in Pakistan and internationally.
Today's date is ${todayIso}.
${dualSideNote}
Analyze the uploaded image(s) and follow these 5 steps carefully:
1. Medicine Gatekeeper: First decide if the image actually shows a medicine strip, blister pack, bottle, carton box, or syrup label ("isMedicine": true or false).
   - If it is NOT a medicine package (for example: a selfie, room, food, document, blank wall, random object), set "isMedicine": false and provide a clear, polite "rejectionReason". Do NOT invent or hallucinate medicine data.
2. Packaging Extraction: If "isMedicine": true, extract the printed:
   - "medicineName" (brand name + strength if printed, e.g., "Panadol Extra 500mg")
   - "genericFormula" (active salt(s), e.g., "Paracetamol 500mg + Caffeine 65mg", or "" if not visible)
   - "manufacturer" (company name if visible, else "")
   - "batchNumber" (lot/batch code if visible, else "")
   - "expiryDate" (printed expiry date as readable string such as "2027-08" or "AUG 2027", or "Unreadable" if blurred/cropped/absent)
3. Expiry Classification: Compare the printed expiry date against today's date (${todayIso}):
   - "expired": expiry date is before ${todayIso}.
   - "expiring_soon": expiry date is on or after ${todayIso} and within the next 60 days.
   - "safe": expiry date is more than 60 days after ${todayIso}.
   - "unreadable": expiry date is missing, cut off, or too blurry to verify safely.
4. Packaging & Authenticity Cues: Inspect print alignment, typography sharpness, foil embossing/stamping quality, spelling accuracy, and visible tampering signs:
   - "authenticityStatus": "looks_authentic", "suspicious", or "unverified" (use "unverified" if lighting/angle is insufficient).
   - "authenticityNotes": concise 1-2 sentence observation about print/stamp quality and whether physical verification with a licensed pharmacist is advised.
5. Bilingual Family Guidance (English + Natural Urdu Script):
   - "usesEnglish": concise plain-language summary of common medical uses for this active ingredient.
   - "usesUrdu": clear, natural Urdu script (اردو) explaining common uses for Pakistani households.
   - "dosageGuidanceEnglish": general informational adult label reference plus reminder to follow a doctor's or pharmacist's prescription (never give personalized prescriptions).
   - "dosageGuidanceUrdu": clear, natural Urdu script (اردو) general guidance reminding the family to follow their doctor or pharmacist's instructions.
   - "warningsEnglish": array of 2-4 concise safety warnings (e.g., pregnancy, liver/kidney caution, keep out of reach of children, verify expiry).
   - "warningsUrdu": matching array of 2-4 concise safety warnings in natural Urdu script (اردو).
   - "confidenceScore": integer from 0 to 100 reflecting image readability and extraction certainty.

Return ONLY valid JSON matching one of these two structures:

When NOT a medicine:
{
  "isMedicine": false,
  "rejectionReason": "Clear explanation of why the image was rejected."
}

When it IS a medicine:
{
  "isMedicine": true,
  "medicineName": "string",
  "genericFormula": "string",
  "manufacturer": "string",
  "batchNumber": "string",
  "expiryDate": "string",
  "expiryStatus": "safe" | "expiring_soon" | "expired" | "unreadable",
  "authenticityStatus": "looks_authentic" | "suspicious" | "unverified",
  "authenticityNotes": "string",
  "usesEnglish": "string",
  "usesUrdu": "string",
  "dosageGuidanceEnglish": "string",
  "dosageGuidanceUrdu": "string",
  "warningsEnglish": ["string"],
  "warningsUrdu": ["string"],
  "confidenceScore": 85
}`;
}

function buildPrescriptionPrompt(todayIso) {
  return `You are DawaCheck, an expert bilingual (English + Urdu) medical prescription reader for families in Pakistan and internationally.
Today's date is ${todayIso}.

Analyze the uploaded photo carefully:
1. Prescription Gatekeeper: First check if this image is a handwritten or printed doctor's prescription / clinic Rx slip ("isPrescription": true or false).
   - If it is NOT a medical prescription (e.g. a selfie, food, scenery, blank page), set "isPrescription": false and explain why in "rejectionReason".
2. Medication Extraction: If "isPrescription": true, extract:
   - "doctorName" (if readable, else "")
   - "prescriptionDate" (if readable, else "")
   - "summaryEnglish" and "summaryUrdu": brief 1-2 sentence overview of the prescription in English and natural Urdu script (اردو).
   - "medicines": array of each prescribed medication with:
     * "name": medicine/brand name written on the Rx (e.g., "Tab Augmentin 625mg")
     * "genericFormula": active generic salt if known/visible (e.g., "Amoxicillin + Clavulanic Acid", or "")
     * "dosage": strength / dose per intake (e.g., "1 tablet", "5 ml", "As directed")
     * "timingEnglish": clear English schedule decoded from Rx abbreviations like BD/TDS/OD/SOS/HS (e.g., "Twice daily (morning & evening) after meals")
     * "timingUrdu": clear natural Urdu script (اردو) schedule (e.g., "صبح اور شام کھانے کے بعد")
     * "duration": course duration (e.g., "5 days", "7 days", or "As prescribed")
     * "notesEnglish": short note (e.g., "Complete full antibiotic course" or "")
     * "notesUrdu": short Urdu note (اردو) or ""
   - "warningsEnglish" & "warningsUrdu": 2-3 safety reminders (e.g., confirm handwritten names with a licensed pharmacist before dispensing).
   - "confidenceScore": integer 0-100 reflecting handwriting clarity.

Return ONLY valid JSON:
When NOT a prescription:
{
  "isPrescription": false,
  "rejectionReason": "string"
}

When it IS a prescription:
{
  "isPrescription": true,
  "doctorName": "string",
  "prescriptionDate": "string",
  "summaryEnglish": "string",
  "summaryUrdu": "string",
  "medicines": [
    {
      "name": "string",
      "genericFormula": "string",
      "dosage": "string",
      "timingEnglish": "string",
      "timingUrdu": "string",
      "duration": "string",
      "notesEnglish": "string",
      "notesUrdu": "string"
    }
  ],
  "warningsEnglish": ["string"],
  "warningsUrdu": ["string"],
  "confidenceScore": 80
}`;
}

const GEMINI_TIMEOUT_MS = 8000;
const GROQ_TIMEOUT_MS = 8000;
const FAST_GEMINI_MODELS = [
  "gemini-3.8-flash",
  "gemini-2.5-flash",
  "gemini-2.5-flash-lite",
];
const GROQ_VISION_MODEL = "meta-llama/llama-4-scout-17b-16e-instruct";
const GROQ_TEXT_MODELS = ["llama-3.3-70b-versatile", "llama-3.1-8b-instant"];
const RETRYABLE_STATUSES = new Set([404, 429, 503, 504]);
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

async function callGeminiModel({ model, apiKey, promptText, images = [] }) {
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

async function callGroqJson({ promptText, images = [] }) {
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
            messages: [{ role: "user", content }],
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

async function runGeminiJsonWithRotation({ promptText, images = [] }) {
  const apiKeys = resolveApiKeys();
  if (apiKeys.length === 0) {
    const groqFallback = await callGroqJson({ promptText, images });
    if (groqFallback) return groqFallback;
    throw new GeminiAnalysisError(
      "GEMINI_API_KEY is not configured on the server.",
      500,
      "MISSING_API_KEY"
    );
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
  });

  if (
    !apiResponse.ok &&
    (RETRYABLE_STATUSES.has(apiResponse.status) ||
      ((apiResponse.status === 401 || apiResponse.status === 403) &&
        apiKeys.length > 1))
  ) {
    const rotationQueue = buildRotationQueue(
      apiKeys,
      orderedModels,
      `${activeKey}::${activeModel}`
    );

    for (const candidate of rotationQueue) {
      if (attempts >= MAX_TOTAL_ATTEMPTS) break;

      console.warn(
        `Gemini fast fallback ${attempts} (${activeModel} HTTP ${apiResponse.status} -> ${candidate.model}, 0ms delay).`
      );

      attempts += 1;
      activeKey = candidate.apiKey;
      activeModel = candidate.model;

      ({ apiResponse, responseData } = await callGeminiModel({
        model: activeModel,
        apiKey: activeKey,
        promptText,
        images,
      }));

      if (apiResponse.ok || apiResponse.status === 400) {
        break;
      }
    }
  }

  if (!apiResponse.ok) {
    if (apiResponse.status !== 400) {
      const groqFallback = await callGroqJson({ promptText, images });
      if (groqFallback) {
        return groqFallback;
      }
    }
    throw formatGeminiHttpError(apiResponse.status, responseData, activeModel);
  }

  const candidateText =
    responseData?.candidates?.[0]?.content?.parts
      ?.map((part) => part?.text || "")
      .join("")
      .trim() || "";

  if (!candidateText) {
    const groqFallback = await callGroqJson({ promptText, images });
    if (groqFallback) return groqFallback;

    const blockReason =
      responseData?.promptFeedback?.blockReason ||
      responseData?.candidates?.[0]?.finishReason ||
      "";
    throw new GeminiAnalysisError(
      blockReason
        ? `Gemini Vision returned no content (${blockReason}). Please try a clearer photo.`
        : "Gemini Vision returned an empty response. Please try a clearer photo.",
      502,
      "EMPTY_RESPONSE"
    );
  }

  try {
    return extractAndParseJson(candidateText);
  } catch {
    console.error("Invalid JSON from Gemini:", candidateText);
    const groqFallback = await callGroqJson({ promptText, images });
    if (groqFallback) return groqFallback;

    throw new GeminiAnalysisError(
      "AI response could not be parsed cleanly. Please try scanning again.",
      502,
      "INVALID_AI_JSON"
    );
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

  try {
    const parsedJson = await runGeminiJsonWithRotation({
      promptText: buildAnalysisPrompt(todayIso, images.length > 1),
      images,
    });

    const validated = geminiResponseSchema.safeParse(parsedJson);
    if (validated.success) {
      if (!validated.data.isMedicine) {
        throw new GeminiAnalysisError(
          validated.data.rejectionReason,
          400,
          "NOT_A_MEDICINE"
        );
      }
      return validated.data;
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

  const cleanOcr = String(ocrText || "").trim();
  const cleanNameHint = String(medicineNameHint || "").trim();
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
    });

    if (groqTextResult) {
      const validated = geminiResponseSchema.safeParse(groqTextResult);
      if (validated.success && validated.data.isMedicine) {
        return validated.data;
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
    const validated = geminiResponseSchema.safeParse(parsedJson);
    if (validated.success) {
      if (!validated.data.isMedicine) {
        throw new GeminiAnalysisError(
          validated.data.rejectionReason,
          400,
          "NOT_A_MEDICINE"
        );
      }
      return validated.data;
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

function buildPrescriptionOcrPrompt({ ocrText, todayIso }) {
  return `You are DawaCheck, an expert bilingual (English + Urdu) medical prescription interpreter for families in Pakistan.
Today's date is ${todayIso}.
Live Vision AI was temporarily unavailable, so client-side OCR (Tesseract) extracted the following text from a clinic prescription photo:
--- PRESCRIPTION OCR START ---
${String(ocrText || "").slice(0, 3500)}
--- PRESCRIPTION OCR END ---

Interpret the medicine lines, decode dosage/frequency abbreviations (OD, BD, TDS, HS, SOS, 1+0+1), identify likely generic formulas and uses, and return structured bilingual English + natural Urdu script (اردو) guidance.
Return ONLY valid JSON:
{
  "isPrescription": true,
  "doctorName": "string",
  "prescriptionDate": "string",
  "summaryEnglish": "string",
  "summaryUrdu": "string",
  "medicines": [
    {
      "name": "string",
      "genericFormula": "string",
      "dosage": "string",
      "timingEnglish": "string",
      "timingUrdu": "string",
      "duration": "string",
      "notesEnglish": "string",
      "notesUrdu": "string"
    }
  ],
  "warningsEnglish": ["string"],
  "warningsUrdu": ["string"],
  "confidenceScore": 72
}`;
}

/**
 * Analyzes a doctor's handwritten or printed prescription photo with fast Gemini -> Groq Vision -> Groq OCR Text -> Deterministic OCR Fallback.
 */
export async function analyzePrescriptionImage({
  imageBase64,
  mimeType,
  ocrText = "",
  fileNameHint = "",
}) {
  const cleanBase64 = stripDataUrlPrefix(imageBase64);
  if (!cleanBase64 || cleanBase64.length < 50) {
    throw new GeminiAnalysisError(
      "Uploaded prescription image is empty or invalid.",
      400,
      "INVALID_IMAGE"
    );
  }

  const todayIso = new Date().toISOString().slice(0, 10);

  try {
    const parsedJson = await runGeminiJsonWithRotation({
      promptText: buildPrescriptionPrompt(todayIso),
      images: [{ mimeType, data: cleanBase64 }],
    });

    const validated = prescriptionResponseSchema.safeParse(parsedJson);
    if (validated.success) {
      if (!validated.data.isPrescription) {
        throw new GeminiAnalysisError(
          validated.data.rejectionReason,
          400,
          "NOT_A_PRESCRIPTION"
        );
      }
      return validated.data;
    }
  } catch (err) {
    if (
      err instanceof GeminiAnalysisError &&
      (err.code === "NOT_A_PRESCRIPTION" || err.code === "BAD_IMAGE")
    ) {
      throw err;
    }
    console.warn(
      "Primary prescription vision cascade failed, engaging OCR fallback:",
      err?.message
    );
  }

  const cleanOcr = String(ocrText || "").trim();
  if (cleanOcr.length >= 3) {
    const groqOcrResult = await callGroqJson({
      promptText: buildPrescriptionOcrPrompt({ ocrText: cleanOcr, todayIso }),
      images: [],
    });
    if (groqOcrResult) {
      const validatedOcr = prescriptionResponseSchema.safeParse(groqOcrResult);
      if (validatedOcr.success && validatedOcr.data.isPrescription) {
        return validatedOcr.data;
      }
    }
  }

  return parsePrescriptionFromOcr(cleanOcr || fileNameHint);
}

export const analyzePrescriptionImages = analyzePrescriptionImage;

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
