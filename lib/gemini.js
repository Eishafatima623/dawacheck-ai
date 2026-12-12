import { z } from "zod";

export class GeminiAnalysisError extends Error {
  constructor(message, status = 502, code = "AI_ANALYSIS_ERROR") {
    super(message);
    this.name = "GeminiAnalysisError";
    this.status = status;
    this.code = code;
  }
}

const rejectedOutputSchema = z.object({
  isMedicine: z.literal(false),
  rejectionReason: z
    .string()
    .trim()
    .min(5)
    .default(
      "This image does not appear to be a medicine strip, blister pack, bottle, box, or syrup label."
    ),
});

const medicineOutputSchema = z.object({
  isMedicine: z.literal(true),
  medicineName: z.string().trim().min(1, "Medicine name could not be identified."),
  genericFormula: z.string().trim().default(""),
  manufacturer: z.string().trim().default(""),
  batchNumber: z.string().trim().default(""),
  expiryDate: z.string().trim().min(1).default("Unreadable"),
  expiryStatus: z
    .enum(["safe", "expiring_soon", "expired", "unreadable"])
    .default("unreadable"),
  authenticityStatus: z
    .enum(["looks_authentic", "suspicious", "unverified"])
    .default("unverified"),
  authenticityNotes: z.string().trim().default(""),
  usesEnglish: z.string().trim().min(1),
  usesUrdu: z.string().trim().min(1),
  dosageGuidanceEnglish: z.string().trim().min(1),
  dosageGuidanceUrdu: z.string().trim().min(1),
  warningsEnglish: z.array(z.string().trim().min(1)).default([]),
  warningsUrdu: z.array(z.string().trim().min(1)).default([]),
  confidenceScore: z.coerce.number().min(0).max(100).default(80),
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
   - If it is NOT a medicine package (for example: a selfie, room, food, document, blank wall, random object), set "isMedicine": false and provide a clear, polite "rejectionReason". Do NOT invent or hallucinate medicine details.
2. Packaging Extraction: If "isMedicine": true, extract the printed:
   - "medicineName" (brand name + strength if printed, e.g., "Panadol Extra 500mg")
   - "genericFormula" (active salt(s), e.g., "Paracetamol 500mg + Caffeine 65mg")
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

/**
 * Sends a compressed medicine package image to Gemini Vision and validates structured output.
 */
export async function analyzeMedicineImage({ imageBase64, mimeType }) {
  const apiKey = process.env.GEMINI_API_KEY?.trim();
  if (!apiKey) {
    throw new GeminiAnalysisError(
      "GEMINI_API_KEY is not configured on the server.",
      500,
      "MISSING_API_KEY"
    );
  }

  const model = process.env.AI_MODEL?.trim() || "gemini-2.5-flash";
  const cleanBase64 = stripDataUrlPrefix(imageBase64);
  if (!cleanBase64 || cleanBase64.length < 50) {
    throw new GeminiAnalysisError("Uploaded image data is empty or invalid.", 400, "INVALID_IMAGE");
  }

  const todayIso = new Date().toISOString().slice(0, 10);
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
    console.error("Gemini network error:", networkError);
    throw new GeminiAnalysisError(
      "Unable to reach Gemini Vision service. Please try again shortly.",
      502,
      "GEMINI_NETWORK_ERROR"
    );
  }

  const responseData = await apiResponse.json().catch(() => null);

  if (!apiResponse.ok) {
    const remoteMessage = responseData?.error?.message || "";
    if (apiResponse.status === 429) {
      throw new GeminiAnalysisError(
        "AI vision service rate limit reached. Please wait a moment and try again.",
        429,
        "RATE_LIMITED"
      );
    }
    if (apiResponse.status === 400) {
      throw new GeminiAnalysisError(
        remoteMessage || "The uploaded image could not be processed by Gemini Vision.",
        400,
        "BAD_IMAGE"
      );
    }
    console.error("Gemini API error:", apiResponse.status, responseData);
    throw new GeminiAnalysisError(
      "AI vision service returned an error. Please try again later.",
      502,
      "GEMINI_API_ERROR"
    );
  }

  const candidateText =
    responseData?.candidates?.[0]?.content?.parts
      ?.map((part) => part?.text || "")
      .join("")
      .trim() || "";

  if (!candidateText) {
    throw new GeminiAnalysisError(
      "Gemini Vision returned an empty response. Please try a clearer photo.",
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
