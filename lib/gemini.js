import { z } from "zod";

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

function stripMarkdownFences(rawText) {
  const trimmed = String(rawText || "").trim();
  const fencedMatch = trimmed.match(/^```(?:json)?\s*([\s\S]*?)\s*```$/i);
  if (fencedMatch) {
    return fencedMatch[1].trim();
  }
  return trimmed;
}

function stripDataUrlPrefix(base64Input) {
  const trimmed = String(base64Input || "").trim();
  const commaIdx = trimmed.indexOf(",");
  if (trimmed.startsWith("data:") && commaIdx !== -1) {
    return trimmed.slice(commaIdx + 1).trim();
  }
  return trimmed;
}

function buildAnalysisPrompt(todayIso) {
  return `You are DawaCheck, a strict pharmaceutical packaging analyzer for medicines sold in Pakistan and internationally.
Today's date is ${todayIso}.

Analyze the uploaded image and follow these 5 steps carefully:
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

async function callGeminiModel({ model, apiKey, mimeType, cleanBase64, todayIso }) {
  const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(
    model
  )}:generateContent`;

  let apiResponse;
  try {
    apiResponse = await fetch(endpoint, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "x-goog-api-key": apiKey,
      },
      body: JSON.stringify({
        contents: [
          {
            role: "user",
            parts: [
              { text: buildAnalysisPrompt(todayIso) },
              {
                inlineData: {
                  mimeType,
                  data: cleanBase64,
                },
              },
            ],
          },
        ],
        generationConfig: {
          responseMimeType: "application/json",
          temperature: 0.2,
        },
      }),
    });
  } catch (networkError) {
    console.error(`Gemini network error (${model}):`, networkError);
    throw new GeminiAnalysisError(
      `Unable to reach Gemini Vision (${model}): ${networkError?.message || "network error"}`,
      502,
      "GEMINI_NETWORK_ERROR"
    );
  }

  const responseData = await apiResponse.json().catch(() => null);
  return { apiResponse, responseData };
}

function formatGeminiHttpError(status, responseData, model) {
  const remoteMessage = responseData?.error?.message?.trim() || "";

  if (status === 401 || status === 403) {
    return new GeminiAnalysisError(
      `Gemini API key rejected: ${remoteMessage || `HTTP ${status} (${model})`}`,
      502,
      "GEMINI_AUTH_ERROR"
    );
  }

  if (status === 429) {
    return new GeminiAnalysisError(
      `Gemini quota exceeded, please wait 1 minute${remoteMessage ? `: ${remoteMessage}` : "."}`,
      429,
      "RATE_LIMITED"
    );
  }

  if (status === 400) {
    return new GeminiAnalysisError(
      remoteMessage
        ? `Gemini could not process this image: ${remoteMessage}`
        : "The uploaded image could not be processed by Gemini Vision.",
      400,
      "BAD_IMAGE"
    );
  }

  return new GeminiAnalysisError(
    remoteMessage
      ? `Gemini API error (${model}, HTTP ${status}): ${remoteMessage}`
      : `Gemini API error (${model}, HTTP ${status}).`,
    502,
    "GEMINI_API_ERROR"
  );
}

const DEFAULT_GEMINI_MODEL = "gemini-3.8-flash";
const RETIRED_MODELS = new Set(["gemini-2.0-flash", "gemini-2.5-flash"]);
const RETRYABLE_STATUSES = new Set([404, 429, 503]);
const MAX_TOTAL_ATTEMPTS = 4;
const EXCLUDED_MODEL_KEYWORDS = [
  "omni",
  "exp",
  "experimental",
  "audio",
  "live",
  "tts",
  "imagen",
  "veo",
  "embedding",
  "robotics",
  "computer-use",
  "deep-research",
  "2.0",
  "1.5",
  "1.0",
];

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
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

function resolvePrimaryModel() {
  const configured = process.env.AI_MODEL?.trim().replace(/^models\//i, "") || "";
  if (!configured || RETIRED_MODELS.has(configured.toLowerCase())) {
    return DEFAULT_GEMINI_MODEL;
  }
  return configured;
}

function getModelPriorityTier(modelId) {
  const lower = modelId.toLowerCase();
  if (lower === DEFAULT_GEMINI_MODEL) return 0;
  if (lower.includes("flash-lite")) return 2;
  if (lower.includes("flash")) return 1;
  if (lower.includes("pro")) return 3;
  return 4;
}

function isEligibleGemini3Model(modelId) {
  const lower = modelId.toLowerCase();
  if (!lower.startsWith("gemini-3")) return false;
  if (RETIRED_MODELS.has(lower)) return false;
  if (EXCLUDED_MODEL_KEYWORDS.some((kw) => lower.includes(kw))) return false;
  return true;
}

async function discoverFallbackModels(apiKey, excludeModel) {
  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), 5000);

  try {
    const response = await fetch(
      `https://generativelanguage.googleapis.com/v1beta/models?key=${encodeURIComponent(
        apiKey
      )}`,
      { signal: controller.signal }
    );
    if (!response.ok) {
      return [];
    }

    const data = await response.json().catch(() => null);
    const models = Array.isArray(data?.models) ? data.models : [];

    const candidates = models
      .filter((entry) => {
        const methods = Array.isArray(entry?.supportedGenerationMethods)
          ? entry.supportedGenerationMethods
          : [];
        if (!methods.includes("generateContent")) return false;

        const id = String(entry?.name || "").replace(/^models\//i, "");
        if (!isEligibleGemini3Model(id)) return false;
        if (id.toLowerCase() === String(excludeModel || "").toLowerCase()) {
          return false;
        }
        return true;
      })
      .map((entry) => String(entry.name).replace(/^models\//i, ""));

    const unique = [...new Set(candidates)];
    unique.sort((a, b) => {
      const tierDiff = getModelPriorityTier(a) - getModelPriorityTier(b);
      if (tierDiff !== 0) return tierDiff;
      return b.localeCompare(a, undefined, {
        numeric: true,
        sensitivity: "base",
      });
    });

    return unique;
  } catch (err) {
    console.warn("Failed to list Gemini models during failover:", err);
    return [];
  } finally {
    clearTimeout(timeoutId);
  }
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

/**
 * Sends a compressed medicine package image to Gemini Vision and validates structured output.
 */
export async function analyzeMedicineImage({ imageBase64, mimeType }) {
  const apiKeys = resolveApiKeys();
  if (apiKeys.length === 0) {
    throw new GeminiAnalysisError(
      "GEMINI_API_KEY is not configured on the server.",
      500,
      "MISSING_API_KEY"
    );
  }

  const primaryModel = resolvePrimaryModel();
  const cleanBase64 = stripDataUrlPrefix(imageBase64);
  if (!cleanBase64 || cleanBase64.length < 50) {
    throw new GeminiAnalysisError(
      "Uploaded image data is empty or invalid.",
      400,
      "INVALID_IMAGE"
    );
  }

  const todayIso = new Date().toISOString().slice(0, 10);

  let activeKey = apiKeys[0];
  let activeModel = primaryModel;
  let attempts = 1;

  let { apiResponse, responseData } = await callGeminiModel({
    model: activeModel,
    apiKey: activeKey,
    mimeType,
    cleanBase64,
    todayIso,
  });

  if (
    !apiResponse.ok &&
    (RETRYABLE_STATUSES.has(apiResponse.status) ||
      ((apiResponse.status === 401 || apiResponse.status === 403) &&
        apiKeys.length > 1))
  ) {
    let discoveredModels = [];
    if (RETRYABLE_STATUSES.has(apiResponse.status)) {
      for (const keyForList of apiKeys) {
        discoveredModels = await discoverFallbackModels(keyForList, primaryModel);
        if (discoveredModels.length > 0) break;
      }
    }

    const orderedModels =
      apiResponse.status === 404
        ? discoveredModels
        : [primaryModel, ...discoveredModels];
    const rotationQueue = buildRotationQueue(
      apiKeys,
      orderedModels,
      `${activeKey}::${activeModel}`
    );

    for (const candidate of rotationQueue) {
      if (attempts >= MAX_TOTAL_ATTEMPTS) break;

      const delayMs = 600 + (attempts - 1) * 300;
      console.warn(
        `Gemini attempt ${attempts} (${activeModel}) returned HTTP ${apiResponse.status}; rotating to ${candidate.model} after ${delayMs}ms.`
      );
      await sleep(delayMs);

      attempts += 1;
      activeKey = candidate.apiKey;
      activeModel = candidate.model;

      ({ apiResponse, responseData } = await callGeminiModel({
        model: activeModel,
        apiKey: activeKey,
        mimeType,
        cleanBase64,
        todayIso,
      }));

      if (apiResponse.ok || apiResponse.status === 400) {
        break;
      }
    }
  }

  if (!apiResponse.ok) {
    console.error("Gemini API error:", activeModel, apiResponse.status, responseData);
    if (apiResponse.status === 429 || apiResponse.status === 503) {
      throw new GeminiAnalysisError(
        "AI vision servers are busy right now. Please wait 15 seconds and tap Verify again.",
        apiResponse.status,
        "AI_BUSY"
      );
    }
    throw formatGeminiHttpError(apiResponse.status, responseData, activeModel);
  }

  const candidateText =
    responseData?.candidates?.[0]?.content?.parts
      ?.map((part) => part?.text || "")
      .join("")
      .trim() || "";

  if (!candidateText) {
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

  let parsedJson;
  try {
    parsedJson = JSON.parse(stripMarkdownFences(candidateText));
  } catch {
    console.error("Invalid JSON from Gemini:", candidateText);
    throw new GeminiAnalysisError(
      "AI response could not be parsed cleanly. Please try scanning again.",
      502,
      "INVALID_AI_JSON"
    );
  }

  const validated = geminiResponseSchema.safeParse(parsedJson);
  if (!validated.success) {
    console.error("Zod Gemini validation error:", validated.error.flatten());
    throw new GeminiAnalysisError(
      "AI response was incomplete for this image. Please capture a clearer photo of the medicine strip.",
      502,
      "SCHEMA_MISMATCH"
    );
  }

  if (!validated.data.isMedicine) {
    throw new GeminiAnalysisError(
      validated.data.rejectionReason,
      400,
      "NOT_A_MEDICINE"
    );
  }

  return validated.data;
}
