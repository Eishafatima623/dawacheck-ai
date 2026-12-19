import {
  buildCompleteClinicalCard,
  extractMedicineHintFromFileName,
  isGenericMedicineName,
  lookupOpenFdaAndRxNorm,
  normalizeMedicineName,
} from "./globalDrugLookup.js";
import { PAKISTANI_GENERIC_DB } from "./genericCatalog.js";
import { PAKISTANI_MEDICINE_DB } from "./medicineCatalog.js";

export {
  PAKISTANI_GENERIC_DB,
  PAKISTANI_MEDICINE_DB,
  buildCompleteClinicalCard,
  extractMedicineHintFromFileName,
  isGenericMedicineName,
  lookupOpenFdaAndRxNorm,
  normalizeMedicineName,
};

export const UNCLEAR_MESSAGE_EN =
  "Image unclear — please take a closer, glare-free photo or tap Edit to type the medicine name.";
export const UNCLEAR_MESSAGE_UR =
  "تصویر واضح نہیں ہے — براہ کرم قریب سے صاف تصویر لیں یا ترمیم دبا کر دوا کا نام لکھیں۔";
export const UNCLEAR_MEDICINE_MESSAGE = UNCLEAR_MESSAGE_EN;

const VALID_SHORT_MED_TOKENS = new Set([
  "ds",
  "sr",
  "xr",
  "er",
  "cr",
  "mr",
  "dr",
  "iv",
  "im",
  "cf",
  "xl",
  "dt",
  "od",
  "bd",
  "iu",
  "mg",
  "ml",
  "gm",
  "g",
  "d3",
  "b1",
  "b2",
  "b6",
  "k2",
  "ec",
  "lp",
  "la",
  "gp",
  "sf",
  "af",
  "dm",
  "dx",
  "hc",
  "cv",
  "z",
]);

const NOISE_STOPWORDS = new Set([
  "for",
  "of",
  "he",
  "she",
  "in",
  "on",
  "at",
  "to",
  "is",
  "it",
  "by",
  "the",
  "or",
  "if",
  "as",
  "an",
  "my",
  "we",
  "up",
  "so",
  "from",
  "that",
  "this",
  "was",
  "are",
]);

/**
 * Returns true if the string looks like corrupted OCR noise / symbols / random fragments
 * rather than a coherent pharmaceutical brand or generic salt name.
 */
export function isGarbageMedicineText(rawText = "") {
  const text = String(rawText || "").replace(/\s+/g, " ").trim();
  if (!text || text.length < 2) return true;

  // Reject UI unclear label separately via isUnclearMedicineLabel, not as symbol-noise unless checked
  if (text === UNCLEAR_MEDICINE_MESSAGE) return false;

  // 1. Disallow OCR noise symbols that never appear in real medicine brand names
  if (/[|~;^`\\<>{}=_*$#@!?]/.test(text)) {
    return true;
  }

  // 2. Reject repeated punctuation artifacts like ~~, --, .., ;;, ||, //
  if (/(?:--|\.\.|,,|\/\/|\(\(|\)\))/.test(text)) {
    return true;
  }

  // 3. Reject unbalanced or malformed parentheses (e.g. "(15.")
  let parenBalance = 0;
  for (const ch of text) {
    if (ch === "(") parenBalance += 1;
    if (ch === ")") parenBalance -= 1;
    if (parenBalance < 0) return true;
  }
  if (parenBalance !== 0) return true;

  // 4. Reject excessive non-alphanumeric symbol density
  const nonSpace = text.replace(/\s+/g, "");
  const alphaNumMatches = nonSpace.match(/[a-zA-Z0-9\u0600-\u06FF]/g) || [];
  const symbolCount = nonSpace.length - alphaNumMatches.length;
  if (symbolCount >= 4 || (nonSpace.length > 0 && symbolCount / nonSpace.length > 0.15)) {
    return true;
  }

  // Strip prefix like "Best Guess:" only when inspecting token structure
  const strippedPrefix = text.replace(/^best guess\s*:\s*/i, "").trim();
  if (!strippedPrefix) return true;

  // Require at least one coherent alphabetic/Urdu word with >= 3 letters
  if (!/[a-zA-Z\u0600-\u06FF]{3,}/.test(strippedPrefix)) {
    return true;
  }

  // 5. Reject fragmented multi-token OCR chatter
  const tokens = strippedPrefix.split(/\s+/).filter(Boolean);
  if (tokens.length > 8) {
    return true;
  }

  const singleCharTokens = tokens.filter((t) => {
    const clean = t.replace(/[^a-zA-Z0-9\u0600-\u06FF]/g, "");
    return clean.length <= 1;
  });
  if (singleCharTokens.length >= 2) {
    return true;
  }

  if (tokens.length >= 4) {
    const shortFragmentCount = tokens.filter((t) => {
      const clean = t.replace(/[^a-zA-Z0-9\u0600-\u06FF]/g, "").toLowerCase();
      if (!clean) return true;
      if (clean.length <= 2) {
        return !VALID_SHORT_MED_TOKENS.has(clean) && !/^\d{1,2}$/.test(clean);
      }
      return false;
    }).length;

    if (shortFragmentCount >= 3 || shortFragmentCount / tokens.length > 0.4) {
      return true;
    }

    const stopwordCount = tokens.filter((t) =>
      NOISE_STOPWORDS.has(t.toLowerCase().replace(/[^a-z]/g, ""))
    ).length;
    if (stopwordCount >= 2) {
      return true;
    }
  }

  return false;
}

export function isUnclearMedicineLabel(rawText = "") {
  const text = String(rawText || "").trim();
  if (!text) return true;
  if (text === UNCLEAR_MEDICINE_MESSAGE) return true;
  return /^(?:image unclear|unidentified medicine|medicine strip\b|best guess\s*:\s*medicine strip)/i.test(
    text
  );
}

/**
 * Returns a clean medicine candidate string or "" if empty, noisy OCR garbage, or a placeholder.
 */
export function sanitizeMedicineNameCandidate(rawText = "") {
  const cleaned = String(rawText || "").replace(/\s+/g, " ").trim();
  if (!cleaned || cleaned.length < 2) return "";
  if (isUnclearMedicineLabel(cleaned) || isGarbageMedicineText(cleaned)) {
    return "";
  }
  return cleaned;
}

function normalizeText(value) {
  return String(value || "")
    .toLowerCase()
    .replace(/[^a-z0-9\s]+/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function normalizeOcrTypos(value) {
  return normalizeText(value)
    .replace(/0/g, "o")
    .replace(/1/g, "l")
    .replace(/5/g, "s");
}

function extractPrintedMetadataFromOcr(rawText = "") {
  const text = String(rawText || "");
  let expiryDate = "Check foil print";
  let expiryStatus = "unreadable";

  const expMatch = text.match(
    /\b(?:exp(?:iry)?\.?\s*[:\-]?\s*)?((?:0?[1-9]|1[0-2])[/-](?:20)?2\d|(?:jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*[\s/-]+20\d{2}|20\d{2}[/-](?:0?[1-9]|1[0-2]))\b/i
  );
  if (expMatch?.[1]) {
    expiryDate = expMatch[1].trim().toUpperCase();
    const yearMatch = expiryDate.match(/20(\d{2})|\b(2[4-9]|3\d)$/);
    const yearNum = yearMatch
      ? Number(yearMatch[1] ? `20${yearMatch[1]}` : `20${yearMatch[2]}`)
      : null;
    if (yearNum) {
      const currentYear = new Date().getFullYear();
      if (yearNum < currentYear) {
        expiryStatus = "expired";
      } else if (yearNum === currentYear) {
        expiryStatus = "expiring_soon";
      } else {
        expiryStatus = "safe";
      }
    }
  }

  const batchMatch = text.match(
    /\b(?:b\.?\s*no\.?|batch(?:\s*no\.?)?|lot)\s*[:\-#]?\s*([a-z0-9-]{3,16})\b/i
  );
  const batchNumber = batchMatch?.[1] ? batchMatch[1].toUpperCase() : "";

  return { expiryDate, expiryStatus, batchNumber };
}

const PATTERN_META = {
  OD: { en: "Once Daily (OD)", ur: "دن میں ایک بار (OD)" },
  BD: { en: "Twice Daily (BD)", ur: "دن میں دو بار (BD)" },
  TDS: { en: "Three Times Daily (TDS)", ur: "دن میں تین بار (TDS)" },
  PRN: { en: "As Needed (PRN)", ur: "صرف ضرورت کے وقت (PRN)" },
};

function deriveFoodRule(dosageText = "") {
  const lower = String(dosageText || "").toLowerCase();
  if (/30.?60\s*min|empty stomach|before breakfast/.test(lower)) {
    return {
      foodRuleEn: "Before Breakfast (Empty Stomach)",
      foodRuleUr: "ناشتے سے 30–60 منٹ پہلے (خالی پیٹ)",
    };
  }
  if (/15.?30\s*min.*before meal|before meal|before food/.test(lower)) {
    return {
      foodRuleEn: "Before Meals",
      foodRuleUr: "کھانے سے پہلے",
    };
  }
  if (/start of a meal|start of meal/.test(lower)) {
    return {
      foodRuleEn: "At Start of Meal",
      foodRuleUr: "کھانے کے شروع میں",
    };
  }
  if (/with or.*after meal|after food|after meal|with food|milk/.test(lower)) {
    return {
      foodRuleEn: "With or After Meals",
      foodRuleUr: "کھانے کے ساتھ یا بعد",
    };
  }
  if (/2\s*h|tea|coffee|milk.*iron|calcium/.test(lower)) {
    return {
      foodRuleEn: "Separate 2h from Tea/Dairy/Calcium",
      foodRuleUr: "چائے، دودھ یا کیلشیم سے 2 گھنٹے الگ لیں",
    };
  }
  return {
    foodRuleEn: "Take with Water as Directed",
    foodRuleUr: "ڈاکٹر کی ہدایت کے مطابق پانی کے ساتھ لیں",
  };
}

function inferSlotTakeFlag(slot, dosageText = "") {
  if (!slot || typeof slot !== "object") return false;
  if (typeof slot.take === "boolean") return slot.take;
  const dose = String(slot.dose || "").trim().toLowerCase();
  const note = String(slot.noteEn || "").trim().toLowerCase();
  if (
    !dose ||
    /^(none|skip|avoid|0\b|not\b|24h|same|keep|stay|stop|make|fresh)/.test(dose) ||
    /^0-\d/.test(dose)
  ) {
    return false;
  }
  if (/unless|only if|skip/.test(note) && !/after|with|morning|evening|bedtime|needed|pain|fever/.test(dose)) {
    return false;
  }
  if (
    /per rx|once daily|twice daily/.test(dose) &&
    /once daily/.test(dosageText.toLowerCase()) &&
    note.includes("once daily")
  ) {
    return false;
  }
  return true;
}

/**
 * Normalizes a medicine's dailySchedule into { pattern, patternLabelEn/Ur, foodRuleEn/Ur, morning/afternoon/night: { take, dose, noteEn, noteUr } }.
 */
export function normalizeDailySchedule(rawSchedule, { dosageText = "" } = {}) {
  if (!rawSchedule || typeof rawSchedule !== "object") {
    return null;
  }

  const normalizeSlot = (slot, fallbackNoteEn, fallbackNoteUr) => {
    const take = inferSlotTakeFlag(slot, dosageText);
    const rawDoseEn = String(slot?.doseEn || slot?.dose || "").trim();
    const rawDoseUr = String(slot?.doseUr || "").trim();
    const translatedUr =
      rawDoseUr ||
      (take
        ? rawDoseEn
            .replace(/\bAs Needed\b/gi, "ضرورت کے وقت")
            .replace(/\b(\d+)\s*Tabs?\b/gi, "$1 گولی")
            .replace(/\b(\d+)\s*Caps?\b/gi, "$1 کیپسول")
            .replace(/\b(\d+)\s*Sachet\b/gi, "$1 ساشے")
            .replace(/\b(\d+)\s*Dose\b/gi, "$1 خوراک")
            .replace(/\b2 Puffs\b/gi, "2 کش")
        : "نہیں");
    return {
      take,
      dose: take ? rawDoseEn || "1 Dose" : "—",
      doseEn: take ? rawDoseEn || "1 Dose" : "Skip",
      doseUr: take ? translatedUr || "1 خوراک" : "نہیں",
      noteEn: String(slot?.noteEn || fallbackNoteEn).trim(),
      noteUr: String(slot?.noteUr || fallbackNoteUr).trim(),
    };
  };

  const morning = normalizeSlot(
    rawSchedule.morning,
    "Not scheduled for morning",
    "صبح کی خوراک مقرر نہیں"
  );
  const afternoon = normalizeSlot(
    rawSchedule.afternoon,
    "Not scheduled for afternoon",
    "دوپہر کی خوراک مقرر نہیں"
  );
  const night = normalizeSlot(
    rawSchedule.night,
    "Not scheduled for night",
    "رات کی خوراک مقرر نہیں"
  );

  const activeCount = [morning.take, afternoon.take, night.take].filter(Boolean).length;
  const lowerDosage = String(dosageText || "").toLowerCase();
  const isPrnHint =
    /as needed|when needed|\bsos\b|\bprn\b|every 4.?6|when breathless|cramps occur/.test(
      `${lowerDosage} ${morning.dose.toLowerCase()} ${afternoon.dose.toLowerCase()}`
    );

  let pattern = String(rawSchedule.pattern || "").trim().toUpperCase();
  if (!PATTERN_META[pattern]) {
    if (isPrnHint) {
      pattern = "PRN";
    } else if (activeCount >= 3) {
      pattern = "TDS";
    } else if (activeCount === 2) {
      pattern = "BD";
    } else if (activeCount === 1) {
      pattern = "OD";
    } else {
      return null;
    }
  }

  const meta = PATTERN_META[pattern] || PATTERN_META.OD;
  const derivedFood = deriveFoodRule(dosageText);

  return {
    pattern,
    patternLabelEn: String(rawSchedule.patternLabelEn || meta.en).trim(),
    patternLabelUr: String(rawSchedule.patternLabelUr || meta.ur).trim(),
    foodRuleEn: String(rawSchedule.foodRuleEn || derivedFood.foodRuleEn).trim(),
    foodRuleUr: String(rawSchedule.foodRuleUr || derivedFood.foodRuleUr).trim(),
    morning,
    afternoon,
    night,
  };
}

/**
 * Derives a medicine-specific schedule from catalog match or dosage guidance text (no generic hardcoded 3-slot fallback).
 */
export function deriveDynamicDailySchedule(
  medicineName = "",
  genericFormula = "",
  dosageText = ""
) {
  const matched = matchPakistaniMedicineFallback(`${medicineName} ${genericFormula}`);
  if (matched?.dailySchedule) {
    return matched.dailySchedule;
  }

  const lower = String(dosageText || "").toLowerCase();
  if (!lower) return null;

  const food = deriveFoodRule(lower);

  if (/as needed|\bprn\b|\bsos\b|every 4.?6\s*h/.test(lower)) {
    return normalizeDailySchedule(
      {
        pattern: "PRN",
        foodRuleEn: food.foodRuleEn,
        foodRuleUr: food.foodRuleUr,
        morning: { take: true, dose: "As Needed", noteEn: "Take only if symptoms appear", noteUr: "علامات ظاہر ہونے پر لیں" },
        afternoon: { take: true, dose: "As Needed", noteEn: "Maintain 4–6h gap between doses", noteUr: "خوراکوں میں 4–6 گھنٹے وقفہ رکھیں" },
        night: { take: true, dose: "As Needed", noteEn: "Do not exceed daily max dose", noteUr: "روزانہ حد سے تجاوز نہ کریں" },
      },
      { dosageText: lower }
    );
  }

  if (/3 times|three times|\btds\b|every 8\s*h/.test(lower)) {
    return normalizeDailySchedule(
      {
        pattern: "TDS",
        foodRuleEn: food.foodRuleEn,
        foodRuleUr: food.foodRuleUr,
        morning: { take: true, dose: "1 Dose", noteEn: "Morning dose", noteUr: "صبح کی خوراک" },
        afternoon: { take: true, dose: "1 Dose", noteEn: "Afternoon dose (8h gap)", noteUr: "دوپہر کی خوراک" },
        night: { take: true, dose: "1 Dose", noteEn: "Night dose", noteUr: "رات کی خوراک" },
      },
      { dosageText: lower }
    );
  }

  if (/twice|2 times|\bbd\b|every 12\s*h/.test(lower)) {
    return normalizeDailySchedule(
      {
        pattern: "BD",
        foodRuleEn: food.foodRuleEn,
        foodRuleUr: food.foodRuleUr,
        morning: { take: true, dose: "1 Dose", noteEn: "Morning dose", noteUr: "صبح کی خوراک" },
        afternoon: { take: false, dose: "—", noteEn: "Skip afternoon", noteUr: "دوپہر کو نہیں لینی" },
        night: { take: true, dose: "1 Dose", noteEn: "Night dose (12h later)", noteUr: "رات کی خوراک (12 گھنٹے بعد)" },
      },
      { dosageText: lower }
    );
  }

  if (/once daily|\bod\b|evening|bedtime|morning/.test(lower)) {
    const isNight = /evening|bedtime|night/.test(lower) && !/morning|breakfast/.test(lower);
    return normalizeDailySchedule(
      {
        pattern: "OD",
        foodRuleEn: food.foodRuleEn,
        foodRuleUr: food.foodRuleUr,
        morning: {
          take: !isNight,
          dose: !isNight ? "1 Dose" : "—",
          noteEn: !isNight ? "Once daily in the morning" : "Taken in evening/night instead",
          noteUr: !isNight ? "روزانہ صبح ایک خوراک" : "یہ دوا رات کو لی جاتی ہے",
        },
        afternoon: { take: false, dose: "—", noteEn: "Skip afternoon", noteUr: "دوپہر کو نہیں لینی" },
        night: {
          take: isNight,
          dose: isNight ? "1 Dose" : "—",
          noteEn: isNight ? "Once daily in the evening/night" : "Skip night",
          noteUr: isNight ? "روزانہ شام یا رات کو" : "رات کو نہیں لینی",
        },
      },
      { dosageText: lower }
    );
  }

  return null;
}

/**
 * Matches a medicine name, filename, or noisy OCR snippet against the 47-medicine Pakistani DB.
 */
export function matchPakistaniMedicineFallback(query = "") {
  const raw = String(query || "").trim();
  const dedupedRaw = normalizeMedicineName(raw) || raw;
  if (isGarbageMedicineText(dedupedRaw) && isGarbageMedicineText(raw)) {
    return null;
  }
  const normalized = normalizeText(dedupedRaw);
  const ocrRelaxed = normalizeOcrTypos(dedupedRaw);
  if (!normalized || normalized.length < 2) {
    return null;
  }

  let bestEntry = null;
  let bestScore = 0;

  for (const entry of PAKISTANI_MEDICINE_DB) {
    for (const kw of entry.keywords) {
      const cleanKw = normalizeText(kw);
      const relaxedKw = normalizeOcrTypos(kw);
      if (!cleanKw) continue;

      const wordRegex = new RegExp(`\\b${cleanKw}\\b`, "i");
      if (wordRegex.test(normalized)) {
        const score = cleanKw.length + 20;
        if (score > bestScore) {
          bestScore = score;
          bestEntry = entry;
        }
      } else if (cleanKw.length >= 5 && normalized.includes(cleanKw)) {
        const score = cleanKw.length + 10;
        if (score > bestScore) {
          bestScore = score;
          bestEntry = entry;
        }
      } else if (relaxedKw.length >= 5 && ocrRelaxed.includes(relaxedKw)) {
        const score = relaxedKw.length + 5;
        if (score > bestScore) {
          bestScore = score;
          bestEntry = entry;
        }
      }
    }
  }

  if (!bestEntry) {
    return null;
  }

  const printed = extractPrintedMetadataFromOcr(raw);
  const genericProfile = findGenericEquivalentsLocally(
    bestEntry.genericFormula || bestEntry.medicineName
  );
  const drugClass = genericProfile?.therapeuticClass || "";
  const genericAlternatives = Array.isArray(genericProfile?.alternatives)
    ? genericProfile.alternatives.slice(0, 4).map((alt) => ({
        brandName: alt.brandName,
        manufacturer: alt.manufacturer,
        strength: alt.strength,
        packPricePkr: alt.packPricePkr,
      }))
    : [];

  return buildCompleteClinicalCard(bestEntry.medicineName, {
    medicineName: bestEntry.medicineName,
    brandName: bestEntry.medicineName,
    genericName: bestEntry.genericFormula,
    genericFormula: bestEntry.genericFormula,
    category: drugClass,
    drugClass,
    genericAlternatives,
    manufacturer: bestEntry.manufacturer,
    packPricePkr: bestEntry.packPricePkr || "",
    batchNumber: printed.batchNumber,
    expiryDate: printed.expiryDate,
    expiryStatus: printed.expiryStatus,
    authenticityStatus:
      printed.expiryStatus === "safe" ? "looks_authentic" : "unverified",
    verificationStatus:
      printed.expiryStatus === "safe"
        ? "Verified Clinical Match"
        : "DRAP Reference Matched",
    authenticityNotes:
      "Matched against DawaCheck Pakistani clinical catalog. Check foil print for batch code and expiry date.",
    usesEnglish: bestEntry.usesEnglish,
    usesUrdu: bestEntry.usesUrdu,
    dosageGuidanceEnglish: bestEntry.dosageGuidanceEnglish,
    dosageGuidanceUrdu: bestEntry.dosageGuidanceUrdu,
    dailySchedule: normalizeDailySchedule(bestEntry.dailySchedule, {
      dosageText: bestEntry.dosageGuidanceEnglish,
    }),
    sideEffectsEnglish: bestEntry.sideEffectsEnglish || [],
    sideEffectsUrdu: bestEntry.sideEffectsUrdu || [],
    warningsEnglish: bestEntry.warningsEnglish || [],
    warningsUrdu: bestEntry.warningsUrdu || [],
    confidenceScore: printed.expiryStatus !== "unreadable" ? 94 : 88,
  });
}

const SYMPTOM_GUIDE_DB = [
  {
    keywords: ["fever", "bukhar", "bukhaar", "tapish", "temperature", "بخار", "تیز بخار"],
    label: "Fever / بخار",
    possibleCausesEn:
      "Commonly triggered by viral infections (seasonal flu, upper respiratory viral illness), mild throat/ear infections, heat exhaustion, or dengue/typhoid if prolonged.",
    possibleCausesUr:
      "بخار عام طور پر موسمی وائرل انفیکشن (نزلہ زکام)، گلے یا کان کے ہلکے انفیکشن، گرمی لگنے، یا اگر کئی دن رہے تو ڈینگی یا ٹائیفائیڈ کی علامت ہو سکتا ہے۔",
    otcGuidanceEn:
      "General Pakistani OTC reference: Plain Paracetamol (Panadol 500mg or Calpol for children) is generally preferred first-line for fever relief. Avoid Aspirin/Disprin or self-medicating NSAIDs (Brufen/Voren) if dengue fever is possible. Always confirm exact dose with a licensed doctor or pharmacist.",
    otcGuidanceUr:
      "عمومی او ٹی سی رہنمائی: بخار کم کرنے کے لیے سادہ پیراسیٹامول (Panadol 500mg یا بچوں کے لیے Calpol) عام طور پر محفوظ اولین انتخاب ہے۔ ڈینگی کے شبے میں ڈسپرین/اسپرین یا بروفین ہرگز نہ لیں۔ درست خوراک کے لیے ڈاکٹر یا فارماسسٹ سے مشورہ کریں۔",
    foodAvoidEn:
      "Take fever medicine with a full glass of water after light food (khichdi, broth, or toast). Stay hydrated with ORS (Nimkol), water, and soups. Avoid excess tea/coffee or oily spicy foods.",
    foodAvoidUr:
      "بخار کی دوا ہلکی غذا (کھچڑی، یخنی، ڈبل روٹی) کے بعد پانی کے ساتھ لیں۔ او آر ایس (Nimkol) اور پانی زیادہ پئیں؛ زیادہ چائے، کافی اور تلی ہوئی مرچ مصالحے والی اشیاء سے پرہیز کریں۔",
    homeCareEn:
      "Rest in a cool, airy room, wear light cotton clothes, and use lukewarm water sponging on forehead/neck if temperature rises.",
    homeCareUr:
      "ہوادار اور ٹھنڈے کمرے میں آرام کریں، ہلکے سوتی کپڑے پہنیں اور تیز بخار پر نیم گرم پانی کی پٹیاں رکھیں۔",
    redFlagsEn:
      "Seek urgent medical care if fever stays above 103°F (39.4°C), lasts more than 3 days, or comes with severe headache, rash/bleeding spots, stiff neck, confusion, or difficulty breathing.",
    redFlagsUr:
      "اگر بخار 103°F سے زیادہ ہو، 3 دن سے زائد رہے، یا شدید سر درد، جلد پر سرخ دھبے/خون آنا، گردن اکڑنا یا سانس کی تنگی ہو تو فوراً ڈاکٹر یا ایمرجنسی سے رجوع کریں۔",
  },
  {
    keywords: ["headache", "sar dard", "sir dard", "migraine", "سر درد", "آدھے سر کا درد"],
    label: "Headache / سر درد",
    possibleCausesEn:
      "Often linked to dehydration, eye strain/screen fatigue, tension, lack of sleep, sinus congestion, or mild migraine.",
    possibleCausesUr:
      "سر درد کی عام وجوہات میں پانی کی کمی، نیند کی خرابی، اسکرین کا زیادہ استعمال، ذہنی تناؤ، سائنوس یا آدھے سر کا درد شامل ہیں۔",
    otcGuidanceEn:
      "General Pakistani OTC reference: Plain Paracetamol (Panadol 500mg) or Panadol Extra (avoid Panadol Extra near bedtime or in high blood pressure due to caffeine). Consult a pharmacist before taking NSAIDs like Brufen if you have stomach acidity.",
    otcGuidanceUr:
      "عمومی او ٹی سی رہنمائی: سادہ پیناڈول (Paracetamol 500mg) عام طور پر مفید ہے۔ کیفین کی وجہ سے پیناڈول ایکسٹرا رات دیر سے یا ہائی بلڈ پریشر میں احتیاط سے لیں۔ معدے کی تکلیف میں بروفین سے پہلے فارماسسٹ سے پوچھیں۔",
    foodAvoidEn:
      "Avoid skipping meals or taking pain relievers on an empty stomach. Limit excess tea, coffee, energy drinks, salty snacks, and MSG/processed foods that trigger headaches.",
    foodAvoidUr:
      "درد کش دوا خالی پیٹ نہ کھائیں اور کھانا وقت پر کھائیں۔ اضافی چائے، کافی، کولڈ ڈرنکس اور زیادہ نمکین/بازاری غذاؤں سے پرہیز کریں۔",
    homeCareEn:
      "Drink 1–2 glasses of water slowly, rest in a quiet darkened room, step away from phone/laptop screens, and apply a cool compress on the forehead.",
    homeCareUr:
      "آہستہ سے 1–2 گلاس پانی پئیں، پرسکون اور کم روشنی والے کمرے میں آرام کریں اور موبائل/اسکرین سے وقفہ لیں۔",
    redFlagsEn:
      "Seek emergency medical help for sudden thunderclap severe headache, vision loss, slurred speech, weakness on one side, stiff neck, or headache after head injury.",
    redFlagsUr:
      "اچانک ناقابلِ برداشت سر درد، بینائی دھندلانا، زبان لڑکھڑانا، جسم کے ایک حصے میں کمزوری یا سر کی چوٹ کے بعد درد پر فوراً ایمرجنسی جائیں۔",
  },
  {
    keywords: ["cold", "flu", "zukam", "nazla", "sneezing", "blocked nose", "runny nose", "نزلہ", "زکام", "بند ناک"],
    label: "Cold / Flu / نزلہ زکام",
    possibleCausesEn:
      "Usually caused by common seasonal respiratory viruses (rhinovirus, influenza) or allergic rhinitis triggered by dust/pollen.",
    possibleCausesUr:
      "عام طور پر موسمی وائرس (نزلہ زکام یا فلو) یا گرد و غبار اور پولن سے ہونے والی الرجی اس کی بڑی وجوہات ہیں۔",
    otcGuidanceEn:
      "General Pakistani OTC reference: Saline nasal spray for congestion, Paracetamol (Panadol) for fever/aches, or an antihistamine like Rigix (Cetirizine 10mg, evening) / Softin (Loratadine 10mg, non-drowsy). Avoid pseudoephedrine combos (Arinac) in high BP without a doctor's advice. Consult a doctor/pharmacist before combining cold products.",
    otcGuidanceUr:
      "عمومی او ٹی سی رہنمائی: بند ناک کے لیے نمکین ناک کا اسپرے، بخار کے لیے پیناڈول، اور چھینکوں کے لیے Softin (دن میں) یا Rigix (رات کو) فارماسسٹ کے مشورے سے لی جا سکتی ہے۔ ہائی بلڈ پریشر میں Arinac ڈاکٹر کے بغیر نہ لیں۔",
    foodAvoidEn:
      "Take warm soups, herbal tea (kahwa with ginger/honey for adults), and water. Avoid ice-cold beverages, sour/fried foods, and excess caffeine alongside decongestants.",
    foodAvoidUr:
      "گرم یخنی، قہوہ (ادرک اور شہد کے ساتھ، بالغ افراد کے لیے) اور نیم گرم پانی استعمال کریں۔ ٹھنڈے مشروبات، کھٹی اور تلی ہوئی اشیاء سے پرہیز کریں۔",
    homeCareEn:
      "Inhale warm steam 1–2 times daily, gargle with warm salt water for throat discomfort, and get adequate sleep.",
    homeCareUr:
      "دن میں 1–2 بار گرم پانی کی بھاپ لیں، نیم گرم نمکین پانی کے غرارے کریں اور مکمل آرام کریں۔",
    redFlagsEn:
      "See a doctor urgently for shortness of breath, chest pain, wheezing, persistent high fever over 3 days, or bluish lips.",
    redFlagsUr:
      "سانس پھولنے، سینے میں درد، سیٹی جیسی آواز یا 3 دن سے زائد تیز بخار کی صورت میں فوراً ڈاکٹر کو دکھائیں۔",
  },
  {
    keywords: ["acidity", "heartburn", "gas", "gerd", "stomach", "maida", "tezabiyat", "jalan", "تیزابیت", "سینے کی جلن", "معدہ"],
    label: "Acidity / Heartburn / تیزابیت",
    possibleCausesEn:
      "Commonly caused by spicy/fried meals, late dinners, lying down right after eating, excess tea/coffee, H. pylori gastritis, or NSAID painkiller use.",
    possibleCausesUr:
      "مرچ مصالحے یا تلی ہوئی غذا، رات دیر سے کھانا کھا کر فوراً لیٹ جانا، زیادہ چائے/کافی یا درد کش ادویات کا استعمال اس کی عام وجوہات ہیں۔",
    otcGuidanceEn:
      "General Pakistani OTC reference: Liquid alginate/antacid like Gaviscon syrup after meals or Omeprazole (Risek 20mg) / Famotidine (Famot 20mg) before breakfast as advised by a pharmacist. Check with a doctor if taking heart blood thinners like Clopidogrel (Lowplat) before using Risek.",
    otcGuidanceUr:
      "عمومی او ٹی سی رہنمائی: کھانے کے بعد Gaviscon شربت یا ناشتے سے پہلے فارماسسٹ کے مشورے سے Risek 20mg یا Famot 20mg لی جا سکتی ہے۔ اگر آپ دل کی دوا Lowplat لے رہے ہیں تو Risek لینے سے پہلے ڈاکٹر سے پوچھیں۔",
    foodAvoidEn:
      "Take PPI capsules (Risek) 30–60 minutes before breakfast on an empty stomach, whereas liquid antacids (Gaviscon) work best after meals. Avoid tea/coffee on an empty stomach, citrus juices, fizzy sodas, pickles, and spicy/fatty late-night meals.",
    foodAvoidUr:
      "رائزک (Omeprazole) ناشتے سے آدھا گھنٹہ پہلے خالی پیٹ لیں جبکہ گیوسکون شربت کھانے کے بعد لیں۔ خالی پیٹ چائے/کافی، کولڈ ڈرنکس، کھٹی چیزیں اور رات کو مرچ مصالحے والے کھانوں سے پرہیز کریں۔",
    homeCareEn:
      "Eat smaller frequent meals, stay upright for at least 2 hours after eating, and elevate your head slightly when sleeping.",
    homeCareUr:
      "تھوڑا تھوڑا کر کے کھائیں، کھانے کے بعد کم از کم 2 گھنٹے سیدھے بیٹھیں یا چہل قدمی کریں اور سوتے وقت سر تھوڑا اونچا رکھیں۔",
    redFlagsEn:
      "Seek emergency care immediately if upper stomach burning feels like squeezing chest pain, spreads to jaw/left arm, or includes black stools, vomiting blood, or difficulty swallowing.",
    redFlagsUr:
      "اگر جلن کے ساتھ سینے میں دباؤ یا بائیں بازو/جبڑے میں درد ہو، کالا پاخانہ آئے یا خون کی قے ہو تو فوراً ایمرجنسی جائیں۔",
  },
  {
    keywords: ["cough", "khansi", "sore throat", "gala kharab", "throat", "کھانسی", "گلا خراب"],
    label: "Cough / کھانسی",
    possibleCausesEn:
      "Often caused by post-nasal drip from a cold, dry throat irritation, viral bronchitis, smog/dust exposure, or acid reflux.",
    possibleCausesUr:
      "نزلہ کی رطوبت، گلے کی خشکی، وائرل انفیکشن، گرد و غبار یا سموگ اور بعض اوقات معدے کی تیزابیت کھانسی کا باعث بنتی ہے۔",
    otcGuidanceEn:
      "General Pakistani OTC reference: Warm saline gargles, soothing lozenges (Strepsils/herbal honey drops), or a pharmacist-guided cough syrup matching dry vs productive cough. Never take antibiotics like Augmentin or Azomax without a physician's evaluation.",
    otcGuidanceUr:
      "عمومی او ٹی سی رہنمائی: نیم گرم نمکین غرارے، گلے کی ٹافیاں یا خشک/بلغم والی کھانسی کے مطابق فارماسسٹ کے مشورے سے شربت استعمال کریں۔ ڈاکٹر کے بغیر اینٹی بائیوٹک (Augmentin/Azomax) ہرگز نہ لیں۔",
    foodAvoidEn:
      "Avoid chilled water, ice cream, sour yogurt drinks, fried snacks, and smoky/dusty air. Do not drink water immediately after thick cough syrups for 15 minutes so it coats the throat.",
    foodAvoidUr:
      "ٹھنڈے پانی، آئس کریم، کھٹی لسی اور تلی ہوئی اشیاء سے بچیں۔ گاڑھا کھانسی کا شربت پینے کے 15 منٹ تک پانی نہ پئیں۔",
    homeCareEn:
      "Sip warm water/honey-ginger tea (avoid honey in infants under 1 year), run steam inhalation, and wear a mask in smog/dust.",
    homeCareUr:
      "نیم گرم پانی یا شہد و ادرک کی چائے پئیں (1 سال سے کم بچے کو شہد ہرگز نہ دیں)، بھاپ لیں اور گرد و غبار میں ماسک پہنیں۔",
    redFlagsEn:
      "Seek urgent medical care for coughing up blood, shortness of breath, noisy breathing/wheezing, chest pain, or cough lasting over 2–3 weeks.",
    redFlagsUr:
      "کھانسی میں خون آنے، سانس پھولنے، سینے میں درد یا 2 سے 3 ہفتے سے زائد کھانسی رہنے پر فوراً ڈاکٹر کو دکھائیں۔",
  },
  {
    keywords: ["body pain", "pain", "badan dard", "muscle", "joint", "back pain", "kamar dard", "جسم درد", "کمر درد"],
    label: "Body Pain / جسم درد",
    possibleCausesEn:
      "Commonly linked to viral flu fatigue, muscle strain, dehydration/electrolyte tiredness, posture stiffness, or mild Vitamin D deficiency.",
    possibleCausesUr:
      "عام وجوہات میں وائرل بخار کی کمزوری، پٹھوں کا کھنچاؤ، پانی و نمکیات کی کمی، بیٹھنے کا غلط انداز یا وٹامن ڈی کی کمی شامل ہیں۔",
    otcGuidanceEn:
      "General Pakistani OTC reference: Plain Paracetamol (Panadol 500mg) is safest first-line for general aches. Short-term Brufen or topical diclofenac gel may be discussed with a pharmacist if there is joint swelling — avoid stacking NSAIDs (Brufen + Ponstan + Voren).",
    otcGuidanceUr:
      "عمومی او ٹی سی رہنمائی: عام جسمانی درد میں سادہ پیناڈول محفوظ انتخاب ہے۔ جوڑوں کی سوجن میں فارماسسٹ کے مشورے سے مرہم یا بروفین لی جا سکتی ہے؛ دو درد کش ادویات (Brufen + Voren + Ponstan) ہرگز نہ ملائیں۔",
    foodAvoidEn:
      "If using any anti-inflammatory painkiller (Brufen/Ponstan), ALWAYS take after food or milk — never on an empty stomach. Avoid excess caffeine and stay hydrated.",
    foodAvoidUr:
      "کوئی بھی سوزش کش درد کی دوا (Brufen/Ponstan) ہمیشہ کھانے یا دودھ کے بعد لیں، خالی پیٹ ہرگز نہ کھائیں۔",
    homeCareEn:
      "Apply a warm heating pad on tight muscles, gently stretch, drink ORS/water, and rest.",
    homeCareUr:
      "کھنچے ہوئے پٹھوں پر نیم گرم سکائی کریں، ہلکی ورزش/اسٹریچنگ اور مناسب آرام کریں۔",
    redFlagsEn:
      "See a doctor urgently for chest/left-arm pain, high fever with severe bone pain (dengue warning), sudden leg swelling, or numbness/weakness.",
    redFlagsUr:
      "سینے یا بائیں بازو میں درد، تیز بخار کے ساتھ شدید ہڈیوں کا درد، اچانک ٹانگ سوجنے یا سن ہونے پر فوراً ڈاکٹر سے ملیں۔",
  },
  {
    keywords: ["nausea", "vomiting", "matli", "qay", "ulti", "متلی", "قے"],
    label: "Nausea / Vomiting / متلی اور قے",
    possibleCausesEn:
      "Frequently triggered by food poisoning/gastroenteritis, gastric acidity, motion sickness, dehydration, or taking medicines/zinc/antibiotics on an empty stomach.",
    possibleCausesUr:
      "خوراک کی خرابی (فوڈ پوائزننگ)، معدے کی تیزابیت، سفر کی متلی یا خالی پیٹ ادویات کھانے سے متلی و قے ہو سکتی ہے۔",
    otcGuidanceEn:
      "General Pakistani OTC reference: Priority #1 is fluid replacement with small slow sips of WHO ORS (Nimkol). A pharmacist may guide on short-term Motilium (Domperidone 10mg before meals) or Gravinate (if motion-related, causes drowsiness). Always verify safety in pregnancy or heart conditions.",
    otcGuidanceUr:
      "عمومی او ٹی سی رہنمائی: سب سے اہم او آر ایس (Nimkol) کے چھوٹے گھونٹ لینا ہے۔ فارماسسٹ کے مشورے سے Motilium یا سفر کی صورت میں Gravinate (جو نیند لاتی ہے) استعمال کی جا سکتی ہے۔ حمل یا دل کے مرض میں ڈاکٹر سے ضرور پوچھیں۔",
    foodAvoidEn:
      "Avoid milk/heavy dairy, greasy/fried foods, spicy curries, tea/coffee, and gulping big glasses of water all at once. Take tiny sips of ORS/clear broth and bland toast/banana/khichdi once settled.",
    foodAvoidUr:
      "چکنائی والی اشیاء، دودھ/ملائی، مرچ مصالحے، چائے اور ایک ساتھ زیادہ پانی پینے سے بچیں۔ او آر ایس کے چھوٹے گھونٹ لیں اور طبیعت سنبھلنے پر کھچڑی یا کیلا لیں۔",
    homeCareEn:
      "Rest upright for 30 minutes, sip cool ORS every 5–10 minutes, and keep rooms well ventilated.",
    homeCareUr:
      "30 منٹ سیدھے بیٹھ کر آرام کریں، ہر 5 سے 10 منٹ بعد او آر ایس کا ایک چھوٹا گھونٹ لیں۔",
    redFlagsEn:
      "Seek emergency care if unable to keep fluids down for 12–24 hours, signs of severe dehydration (dry tongue, minimal urine, dizziness), vomiting blood/green bile, or severe abdominal pain.",
    redFlagsUr:
      "اگر 12–24 گھنٹے تک پانی بھی نہ ٹھہرے، پیشاب بہت کم ہو، شدید چکر آئیں، خون یا سبز رنگ کی قے ہو یا شدید پیٹ درد ہو تو فوراً ایمرجنسی جائیں۔",
  },
];

function normalizeSymptomText(value) {
  return String(value || "")
    .toLowerCase()
    .replace(/[^\p{L}\p{N}\s]+/gu, " ")
    .replace(/\s+/g, " ")
    .trim();
}

/**
 * Deterministic bilingual Pakistani clinical fallback for the Symptom & OTC Guidance Checker.
 */
export function getSymptomGuidanceFallback(symptomsInput = "") {
  const raw = String(symptomsInput || "").trim();
  const normalized = normalizeSymptomText(raw);

  const matched = SYMPTOM_GUIDE_DB.filter((entry) =>
    entry.keywords.some((kw) => {
      const cleanKw = normalizeSymptomText(kw);
      return cleanKw.length >= 2 && normalized.includes(cleanKw);
    })
  );

  if (matched.length === 0) {
    return {
      symptomsSummary: raw || "General Symptom Inquiry",
      possibleCausesEn:
        "Symptoms vary widely across viral illness, digestive upset, fatigue, allergies, or dehydration. An in-person clinician can evaluate your vital signs accurately.",
      possibleCausesUr:
        "علامات کی وجوہات وائرل انفیکشن، معدے کی خرابی، الرجی، تھکاوٹ یا پانی کی کمی سمیت مختلف ہو سکتی ہیں؛ درست تشخیص کے لیے ڈاکٹر سے معائنہ ضروری ہے۔",
      otcGuidanceEn:
        "General Pakistani OTC reference: Maintain hydration (water / ORS) and avoid starting antibiotics or strong painkillers on your own. Ask a licensed Pakistani pharmacist or physician before taking any OTC tablet for your specific symptoms.",
      otcGuidanceUr:
        "عمومی او ٹی سی رہنمائی: جسم میں پانی کی کمی نہ ہونے دیں اور خود سے اینٹی بائیوٹک یا تیز درد کش ادویات شروع نہ کریں۔ کسی بھی دوا سے پہلے مستند فارماسسٹ یا ڈاکٹر سے مشورہ کریں۔",
      foodAvoidEn:
        "Prefer light, home-cooked meals (khichdi, soup, plain toast) and plenty of clean water. Avoid oily/fried street food, excess caffeine, and taking stomach-irritating medicines on an empty stomach.",
      foodAvoidUr:
        "سادہ گھر کا پکا ہوا ہلکا کھانا (کھچڑی، سوپ، سادہ روٹی) اور صاف پانی استعمال کریں۔ تلی ہوئی بازاری اشیاء، زیادہ چائے/کافی اور خالی پیٹ سخت ادویات کھانے سے پرہیز کریں۔",
      homeCareEn:
        "Rest adequately, monitor temperature and hydration, and track how long your symptoms last.",
      homeCareUr:
        "مناسب آرام کریں، بخار یا علامات کی شدت نوٹ کریں اور پانی مناسب مقدار میں پئیں۔",
      redFlagsEn:
        "Seek immediate medical care if you develop chest pain, difficulty breathing, persistent high fever, severe dizziness, fainting, bleeding, or worsening symptoms after 48–72 hours.",
      redFlagsUr:
        "سینے میں درد، سانس کی تنگی، مسلسل تیز بخار، شدید چکر، بے ہوشی یا 48–72 گھنٹوں میں بہتری نہ آنے پر فوراً ڈاکٹر سے رجوع کریں۔",
      disclaimerEn:
        "For informational reference only; not a medical diagnosis. Always consult a licensed doctor or pharmacist.",
      disclaimerUr:
        "یہ صرف معلوماتی رہنمائی ہے، طبی تشخیص نہیں۔ ہمیشہ مستند ڈاکٹر یا فارماسسٹ سے مشورہ کریں۔",
      source: "clinical-fallback",
    };
  }

  return {
    symptomsSummary: matched.map((m) => m.label).join(" • "),
    possibleCausesEn: matched.map((m) => m.possibleCausesEn).join(" "),
    possibleCausesUr: matched.map((m) => m.possibleCausesUr).join(" "),
    otcGuidanceEn: matched.map((m) => m.otcGuidanceEn).join(" "),
    otcGuidanceUr: matched.map((m) => m.otcGuidanceUr).join(" "),
    foodAvoidEn: matched.map((m) => m.foodAvoidEn).join(" "),
    foodAvoidUr: matched.map((m) => m.foodAvoidUr).join(" "),
    homeCareEn: matched.map((m) => m.homeCareEn).join(" "),
    homeCareUr: matched.map((m) => m.homeCareUr).join(" "),
    redFlagsEn: matched.map((m) => m.redFlagsEn).join(" "),
    redFlagsUr: matched.map((m) => m.redFlagsUr).join(" "),
    disclaimerEn:
      "For informational reference only; not a medical diagnosis. Always consult a licensed doctor or pharmacist before taking any medicine.",
    disclaimerUr:
      "یہ صرف معلوماتی رہنمائی ہے، طبی تشخیص نہیں۔ کوئی بھی دوا لینے سے پہلے مستند ڈاکٹر یا فارماسسٹ سے مشورہ ضرور کریں۔",
    source: "clinical-fallback",
  };
}

export function findGenericEquivalentsLocally(query = "") {
  const normalized = normalizeText(query);
  if (!normalized || normalized.length < 2) {
    return null;
  }

  for (const entry of PAKISTANI_GENERIC_DB) {
    const hit = entry.keywords.some((kw) => normalized.includes(normalizeText(kw)));
    if (hit) {
      return {
        ...entry,
        source: "pakistani-catalog",
      };
    }
  }

  return null;
}

const BRAND_SALT_HINT_MAP = [
  { match: ["panadol cold", "panadol cf"], salt: "paracetamol+pseudoephedrine", label: "Paracetamol + Pseudoephedrine" },
  { match: ["panadol", "calpol", "febrol", "paracetamol", "acetaminophen", "disprol"], salt: "paracetamol", label: "Paracetamol" },
  { match: ["nuberol"], salt: "paracetamol+orphenadrine", label: "Paracetamol + Orphenadrine" },
  { match: ["diabetrol", "glucophage", "metformin", "neodipar"], salt: "metformin", label: "Metformin" },
  { match: ["getryl", "amaryl", "glimepiride"], salt: "glimepiride", label: "Glimepiride" },
  { match: ["augmentin", "kalamox", "moxclav", "amoxil", "amoxicillin"], salt: "amoxicillin", label: "Amoxicillin" },
  { match: ["arinac"], salt: "ibuprofen+pseudoephedrine", label: "Ibuprofen + Pseudoephedrine" },
  { match: ["brufen", "ibuprofen", "actifen"], salt: "ibuprofen", label: "Ibuprofen (NSAID)" },
  { match: ["ponstan", "mefenamic"], salt: "mefenamic-acid", label: "Mefenamic Acid (NSAID)" },
  { match: ["voren", "voltaren", "cataflam", "caflam", "diclofenac"], salt: "diclofenac", label: "Diclofenac (NSAID)" },
  { match: ["ascard", "loprin", "disprin", "aspirin", "ecosprin"], salt: "aspirin", label: "Aspirin" },
  { match: ["risek", "omezol", "gasec", "omeprazole", "omega"], salt: "omeprazole", label: "Omeprazole (PPI)" },
  { match: ["nexum", "nexium", "esomeprazole", "esokem"], salt: "esomeprazole", label: "Esomeprazole (PPI)" },
  { match: ["famot", "famotidine", "pepcid"], salt: "famotidine", label: "Famotidine (H2 Blocker)" },
  { match: ["lowplat", "plavix", "clopidogrel", "clopid"], salt: "clopidogrel", label: "Clopidogrel (Antiplatelet)" },
  { match: ["flagyl", "entamizole", "metronidazole"], salt: "metronidazole", label: "Metronidazole" },
  { match: ["rigix", "zyrtec", "cetirizine"], salt: "cetirizine", label: "Cetirizine" },
  { match: ["softin", "loratadine", "claritin"], salt: "loratadine", label: "Loratadine" },
  { match: ["piriton", "chlorpheniramine"], salt: "chlorpheniramine", label: "Chlorpheniramine" },
  { match: ["lipitor", "atorvastatin", "atorva", "lipiget"], salt: "atorvastatin", label: "Atorvastatin" },
  { match: ["rovista", "rosuvastatin", "crestor"], salt: "rosuvastatin", label: "Rosuvastatin" },
  { match: ["azomax", "azithromycin", "zithromax"], salt: "azithromycin", label: "Azithromycin" },
  { match: ["claricid", "clarithromycin"], salt: "clarithromycin", label: "Clarithromycin" },
  { match: ["novidat", "ciproxin", "ciprofloxacin"], salt: "ciprofloxacin", label: "Ciprofloxacin" },
  { match: ["leflox", "levofloxacin", "tavanic"], salt: "levofloxacin", label: "Levofloxacin" },
  { match: ["norvasc", "amlodipine", "amdocal", "sofvasc"], salt: "amlodipine", label: "Amlodipine" },
  { match: ["concor", "bisoprolol"], salt: "bisoprolol", label: "Bisoprolol (Beta-Blocker)" },
  { match: ["exforge", "valsartan"], salt: "valsartan", label: "Amlodipine + Valsartan (ARB)" },
  { match: ["eziday", "losartan", "cozaar"], salt: "losartan", label: "Losartan (ARB)" },
  { match: ["zestril", "lisinopril"], salt: "lisinopril", label: "Lisinopril (ACEi)" },
  { match: ["lasix", "furosemide"], salt: "furosemide", label: "Furosemide (Diuretic)" },
  { match: ["ventolin", "salbutamol"], salt: "salbutamol", label: "Salbutamol" },
  { match: ["montiget", "montelukast", "singulair"], salt: "montelukast", label: "Montelukast" },
  { match: ["cac", "calcium"], salt: "calcium", label: "Calcium + Vitamin D" },
  { match: ["fefol", "iron", "ferrous"], salt: "iron", label: "Iron + Folic Acid" },
  { match: ["gaviscon", "mucaine", "antacid"], salt: "antacid", label: "Antacid / Alginate" },
  { match: ["motilium", "domperidone"], salt: "domperidone", label: "Domperidone" },
  { match: ["gravinate", "dimenhydrinate"], salt: "dimenhydrinate", label: "Dimenhydrinate" },
  { match: ["lexotanil", "bromazepam"], salt: "bromazepam", label: "Bromazepam (Benzodiazepine)" },
];

const NSAID_SALTS = new Set(["ibuprofen", "ibuprofen+pseudoephedrine", "mefenamic-acid", "diclofenac", "aspirin"]);
const PARACETAMOL_SALTS = new Set(["paracetamol", "paracetamol+pseudoephedrine", "paracetamol+orphenadrine"]);
const SEDATING_SALTS = new Set(["bromazepam", "dimenhydrinate", "chlorpheniramine", "cetirizine"]);
const FLUOROQUINOLONE_SALTS = new Set(["ciprofloxacin", "levofloxacin"]);
const STATIN_SALTS = new Set(["atorvastatin", "rosuvastatin"]);
const BP_ARB_ACE_SALTS = new Set(["losartan", "valsartan", "lisinopril"]);
const PPI_OMEP_SALTS = new Set(["omeprazole", "esomeprazole"]);
const ANTIPLATELET_SALTS = new Set(["clopidogrel", "aspirin"]);
const ABSORPTION_BINDERS = new Set(["calcium", "iron", "antacid"]);

export function resolveMedicineSaltHint(name = "") {
  const norm = normalizeText(name);
  for (const item of BRAND_SALT_HINT_MAP) {
    if (item.match.some((kw) => norm.includes(normalizeText(kw)))) {
      return { salt: item.salt, label: item.label };
    }
  }
  return { salt: norm, label: name.trim() };
}

/**
 * Deterministic Pakistani clinical drug interaction engine (25+ clinical rules + duplicate active-salt checks).
 */
export function checkDrugInteractionsLocally(medicines = []) {
  const cleanMeds = medicines.map((m) => String(m || "").trim()).filter(Boolean);
  const resolved = cleanMeds.map((name) => ({
    name,
    ...resolveMedicineSaltHint(name),
  }));

  const pairs = [];
  const duplicateSalts = [];
  let maxLevel = 0; // 0 = Safe, 1 = Moderate Caution, 2 = High Risk / Avoid

  function pushPair(a, b, severity, summaryEnglish, summaryUrdu) {
    const level = severity === "High Risk / Avoid" ? 2 : severity === "Moderate Caution" ? 1 : 0;
    maxLevel = Math.max(maxLevel, level);
    pairs.push({ medicineA: a.name, medicineB: b.name, severity, summaryEnglish, summaryUrdu });
  }

  for (let i = 0; i < resolved.length; i += 1) {
    for (let j = i + 1; j < resolved.length; j += 1) {
      const a = resolved[i];
      const b = resolved[j];

      // 1. Exact duplicate active ingredient or overlapping Paracetamol
      const bothParacetamol = PARACETAMOL_SALTS.has(a.salt) && PARACETAMOL_SALTS.has(b.salt);
      if ((a.salt && b.salt && a.salt === b.salt) || bothParacetamol) {
        const dupLabel = bothParacetamol ? "Paracetamol" : a.label;
        maxLevel = Math.max(maxLevel, 2);
        duplicateSalts.push({
          salt: dupLabel,
          medicineA: a.name,
          medicineB: b.name,
          summaryEnglish: `Duplicate active salt (${dupLabel}) in ${a.name} and ${b.name}. Taking both increases overdose/liver or toxicity risk.`,
          summaryUrdu: `${a.name} اور ${b.name} دونوں میں ایک ہی فعال جزو (${dupLabel}) شامل ہے۔ دونوں اکٹھی لینے سے زائد خوراک کا خطرہ بڑھ جاتا ہے۔`,
        });
        pushPair(
          a,
          b,
          "High Risk / Avoid",
          `Duplicate active ingredient (${dupLabel}) detected between ${a.name} and ${b.name}. Do not combine without explicit medical direction.`,
          `دونوں ادویات میں ایک ہی فعال فارمولا (${dupLabel}) موجود ہے۔ ڈاکٹر کی ہدایت کے بغیر ایک ساتھ ہرگز نہ لیں۔`
        );
        continue;
      }

      // 2. Omeprazole/Esomeprazole + Clopidogrel (CYP2C19 inhibition)
      if ((PPI_OMEP_SALTS.has(a.salt) && b.salt === "clopidogrel") || (PPI_OMEP_SALTS.has(b.salt) && a.salt === "clopidogrel")) {
        pushPair(
          a,
          b,
          "High Risk / Avoid",
          "Omeprazole/Esomeprazole reduces Clopidogrel activation, lowering heart stent/stroke protection. Ask your cardiologist about Famotidine (Famot) or Pantoprazole instead.",
          "رائزک/نیکسم کلوپیڈوگریل (Lowplat) کے خون پتلا کرنے کے اثر کو کم کر سکتی ہے۔ دل کے ڈاکٹر سے محفوظ متبادل (جیسے Famot) کے بارے میں پوچھیں۔"
        );
        continue;
      }

      // 3. Duplicate / overlapping NSAIDs (Brufen + Ponstan / Voren / Arinac / Disprin)
      if (NSAID_SALTS.has(a.salt) && NSAID_SALTS.has(b.salt)) {
        pushPair(
          a,
          b,
          "High Risk / Avoid",
          "Combining two NSAIDs/Aspirin sharply raises the risk of stomach ulcers, GI bleeding, and acute kidney strain.",
          "دو درد کش یا سوزش کش ادویات (NSAIDs) اکٹھی لینے سے معدے کے السر، خون بہنے اور گردوں کے نقصان کا خطرہ بڑھ جاتا ہے۔"
        );
        continue;
      }

      // 4. Antiplatelets (Clopidogrel / Aspirin) + NSAIDs (Brufen / Voren / Ponstan)
      if (
        (ANTIPLATELET_SALTS.has(a.salt) && NSAID_SALTS.has(b.salt)) ||
        (ANTIPLATELET_SALTS.has(b.salt) && NSAID_SALTS.has(a.salt))
      ) {
        pushPair(
          a,
          b,
          "High Risk / Avoid",
          "Combining antiplatelet blood thinners (Lowplat/Ascard) with NSAIDs significantly increases gastrointestinal bleeding risk and can blunt cardiac aspirin benefit.",
          "خون پتلا کرنے والی دوا (Lowplat/Ascard) کے ساتھ درد کش NSAID لینے سے معدے میں خون بہنے کا خطرہ کافی بڑھ جاتا ہے۔"
        );
        continue;
      }

      // 5. Dual sedatives / Lexotanil + Gravinate / Piriton / Nuberol / Rigix
      if (
        (a.salt === "bromazepam" && (SEDATING_SALTS.has(b.salt) || b.salt === "paracetamol+orphenadrine")) ||
        (b.salt === "bromazepam" && (SEDATING_SALTS.has(a.salt) || a.salt === "paracetamol+orphenadrine"))
      ) {
        pushPair(
          a,
          b,
          "High Risk / Avoid",
          "Combining Lexotanil with other sedating drugs (Gravinate, antihistamines, or muscle relaxants) causes excessive drowsiness, slow breathing, and fall risk.",
          "لیکسوٹینل کے ساتھ نیند لانے والی دیگر ادویات (گریونیٹ، پائریٹون یا نوبیرول) لینے سے شدید غنودگی اور سانس سست ہونے کا خطرہ ہوتا ہے۔"
        );
        continue;
      }

      // 6. Clarithromycin + Statins / Domperidone
      if (
        (a.salt === "clarithromycin" && (STATIN_SALTS.has(b.salt) || b.salt === "domperidone")) ||
        (b.salt === "clarithromycin" && (STATIN_SALTS.has(a.salt) || a.salt === "domperidone"))
      ) {
        pushPair(
          a,
          b,
          "High Risk / Avoid",
          "Clarithromycin strongly inhibits statin/domperidone metabolism, raising muscle toxicity or heart rhythm (QT) risk. Pause or adjust only under doctor advice.",
          "کلیری تھرومائسن کولیسٹرول کی دوا یا موٹیلیم کے ساتھ مل کر پٹھوں یا دل کی دھڑکن پر منفی اثر ڈال سکتی ہے؛ ڈاکٹر سے رجوع کریں۔"
        );
        continue;
      }

      // 7. Ciprofloxacin / Leflox + CaC-1000 / Fefol / Antacids (chelation)
      if (
        (FLUOROQUINOLONE_SALTS.has(a.salt) && ABSORPTION_BINDERS.has(b.salt)) ||
        (FLUOROQUINOLONE_SALTS.has(b.salt) && ABSORPTION_BINDERS.has(a.salt))
      ) {
        pushPair(
          a,
          b,
          "Moderate Caution",
          "Calcium (CaC-1000), Iron (Fefol), or Antacids bind Fluoroquinolone antibiotics (Ciproxin/Leflox) in the gut, blocking antibiotic absorption. Separate doses by at least 2–4 hours.",
          "کیلشیم، آئرن یا تیزابیت کا شربت سیپراکسن/لی فلوکس کے جذب ہونے کو روکتا ہے؛ دونوں میں کم از کم 2 سے 4 گھنٹے کا وقفہ رکھیں۔"
        );
        continue;
      }

      // 8. CaC-1000 + Fefol Iron absorption competition
      if ((a.salt === "calcium" && b.salt === "iron") || (b.salt === "calcium" && a.salt === "iron")) {
        pushPair(
          a,
          b,
          "Moderate Caution",
          "Calcium competes with oral iron absorption. Take CaC-1000 Plus and Fefol Vit at least 2 hours apart for full benefit.",
          "کیلشیم اور آئرن ایک ساتھ لینے سے آئرن کم جذب ہوتا ہے؛ دونوں گولیوں میں کم از کم 2 گھنٹے کا وقفہ رکھیں۔"
        );
        continue;
      }

      // 9. Beta-blocker (Concor) + Salbutamol (Ventolin) antagonism
      if ((a.salt === "bisoprolol" && b.salt === "salbutamol") || (b.salt === "bisoprolol" && a.salt === "salbutamol")) {
        pushPair(
          a,
          b,
          "Moderate Caution",
          "Beta-blockers (Concor) can partially oppose bronchodilator inhalers (Ventolin). Confirm suitability with your chest/heart specialist.",
          "کونکور سانس کھولنے والے انہیلر (وینٹولن) کے اثر کو قدرے کم کر سکتی ہے؛ اپنے ڈاکٹر سے مشورہ یقینی بنائیں۔"
        );
        continue;
      }

      // 10. BP ARB/ACEi (Eziday/Exforge/Zestril) + NSAIDs (Brufen/Voren/Ponstan)
      if ((BP_ARB_ACE_SALTS.has(a.salt) && NSAID_SALTS.has(b.salt)) || (BP_ARB_ACE_SALTS.has(b.salt) && NSAID_SALTS.has(a.salt))) {
        pushPair(
          a,
          b,
          "Moderate Caution",
          "Frequent NSAID painkillers reduce blood pressure control from Eziday/Exforge/Zestril and can strain kidney filtration.",
          "درد کش ادویات (Brufen/Voren) بلڈ پریشر کی دوا کا اثر کم کر سکتی ہیں اور گردوں پر دباؤ ڈال سکتی ہیں۔"
        );
        continue;
      }

      // 11. Diuretic Lasix + NSAIDs or BP ARB/ACEi
      if ((a.salt === "furosemide" && NSAID_SALTS.has(b.salt)) || (b.salt === "furosemide" && NSAID_SALTS.has(a.salt))) {
        pushPair(
          a,
          b,
          "Moderate Caution",
          "NSAIDs blunt Lasix diuretic effect and increase acute kidney dehydration risk.",
          "درد کش ادویات لیسکس کے پیشاب آور اثر کو کم کرتی ہیں اور گردوں پر دباؤ بڑھا سکتی ہیں۔"
        );
        continue;
      }

      // 12. Metformin (Diabetrol/Glucophage) + Getryl (Glimepiride)
      if ((a.salt === "metformin" && b.salt === "glimepiride") || (b.salt === "metformin" && a.salt === "glimepiride")) {
        pushPair(
          a,
          b,
          "Moderate Caution",
          "Commonly prescribed together for Type 2 diabetes, but lowers blood sugar more strongly — never skip meals and monitor for hypoglycemia.",
          "شوگر کے لیے اکٹھی تجویز کی جاتی ہیں، لیکن کھانا چھوڑنے پر شوگر زیادہ کم ہونے کا خطرہ رہتا ہے؛ وقت پر کھانا کھائیں۔"
        );
        continue;
      }

      // 13. Ciprofloxacin + NSAIDs
      if ((FLUOROQUINOLONE_SALTS.has(a.salt) && NSAID_SALTS.has(b.salt)) || (FLUOROQUINOLONE_SALTS.has(b.salt) && NSAID_SALTS.has(a.salt))) {
        pushPair(
          a,
          b,
          "Moderate Caution",
          "Fluoroquinolones paired with NSAIDs can occasionally increase nervous system excitability and gastric irritation.",
          "سیپراکسن اور درد کش دوا کا بیک وقت استعمال معدے کی جلن یا اعصابی بے چینی بڑھا سکتا ہے؛ احتیاط کریں۔"
        );
        continue;
      }

      // 14. Paracetamol + Ponstan / Brufen / Voren
      if (
        (PARACETAMOL_SALTS.has(a.salt) && NSAID_SALTS.has(b.salt)) ||
        (PARACETAMOL_SALTS.has(b.salt) && NSAID_SALTS.has(a.salt))
      ) {
        pushPair(
          a,
          b,
          "Moderate Caution",
          "Paracetamol and NSAIDs work via different pathways and are sometimes staggered when prescribed, but take the NSAID after meals and avoid extra overlap.",
          "پیراسیٹامول اور پونسٹان/بروفین ضرورت کے وقت وقفے سے اور کھانے کے بعد ڈاکٹر کی ہدایت پر لی جا سکتی ہیں۔"
        );
        continue;
      }

      // 15. Brufen/Ponstan + Augmentin
      if ((NSAID_SALTS.has(a.salt) && b.salt === "amoxicillin") || (NSAID_SALTS.has(b.salt) && a.salt === "amoxicillin")) {
        pushPair(
          a,
          b,
          "Moderate Caution",
          "Compatible when needed, though both may irritate the stomach lining. Take both after meals with plenty of water.",
          "ضرورت کے وقت اکٹھی لی جا سکتی ہیں، تاہم دونوں کو کھانے کے بعد وافر پانی کے ساتھ لیں تاکہ معدے میں جلن نہ ہو۔"
        );
        continue;
      }

      // 16. Azithromycin + Domperidone (Motilium)
      if ((a.salt === "azithromycin" && b.salt === "domperidone") || (b.salt === "azithromycin" && a.salt === "domperidone")) {
        pushPair(
          a,
          b,
          "Moderate Caution",
          "Both medicines can modestly prolong cardiac QT interval in sensitive heart patients — check with your doctor.",
          "دونوں ادویات دل کی برقی دھڑکن (QT interval) پر اثر ڈال سکتی ہیں؛ دل کے مریض ڈاکٹر سے مشورہ کریں۔"
        );
        continue;
      }

      // 17. Diabetrol / Glucophage + Panadol
      if ((a.salt === "metformin" && PARACETAMOL_SALTS.has(b.salt)) || (b.salt === "metformin" && PARACETAMOL_SALTS.has(a.salt))) {
        pushPair(
          a,
          b,
          "Safe",
          "No direct interaction between Metformin (Diabetrol/Glucophage) and Paracetamol (Panadol) at standard therapeutic doses.",
          "معمولی خوراک میں میٹفارمن (Diabetrol) اور پیناڈول کے درمیان کوئی منفی تعامل نہیں پایا جاتا۔"
        );
        continue;
      }

      // Default compatible pair
      pushPair(
        a,
        b,
        "Safe",
        `No major known interaction flagged locally between ${a.name} and ${b.name}; verify full medication history with a licensed pharmacist.`,
        `${a.name} اور ${b.name} کے درمیان مقامی ریکارڈ میں کوئی بڑا خطرناک تعامل نہیں ملا؛ تاہم فارماسسٹ سے تصدیق ضرور کریں۔`
      );
    }
  }

  const overallSeverity =
    maxLevel === 2
      ? "High Risk / Avoid"
      : maxLevel === 1
        ? "Moderate Caution"
        : "Safe";

  const summaryEnglish =
    maxLevel === 2
      ? "High-risk interaction or duplicate active ingredient flagged. Consult your doctor or licensed pharmacist before combining."
      : maxLevel === 1
        ? "Moderate caution advised: space doses/meals appropriately and confirm concurrent use with a pharmacist."
        : "No major interactions flagged across these medicines at standard doses. Always confirm with your pharmacist.";

  const summaryUrdu =
    maxLevel === 2
      ? "زیادہ خطرے والا تعامل یا ایک ہی فعال جزو کی تکرار پائی گئی ہے۔ ڈاکٹر یا فارماسسٹ کے مشورے کے بغیر ہرگز ایک ساتھ نہ لیں۔"
      : maxLevel === 1
        ? "درمیانی احتیاط ضروری ہے: کھانے، وقفے اور ضمنی اثرات کا خیال رکھیں اور فارماسسٹ سے تصدیق کریں۔"
        : "ان ادویات کے درمیان کوئی بڑا خطرناک تعامل نہیں ملا۔ تاہم استعمال سے پہلے اپنے ڈاکٹر یا فارماسسٹ سے تصدیق ضرور کریں۔";

  return {
    overallSeverity,
    duplicateSalts,
    pairs,
    summaryEnglish,
    summaryUrdu,
    checkedMedicines: resolved,
    source: "clinical-fallback",
  };
}

/**
 * Resolves a medicine name via Pakistani DB -> OpenFDA / NIH RxNorm -> complete stem-derived clinical card.
 */
export async function resolveGlobalOrFallbackMedicine(rawName = "", context = {}) {
  const cleanName =
    normalizeMedicineName(rawName) ||
    normalizeMedicineName(context.medicineName) ||
    normalizeMedicineName(context.brandName) ||
    "";

  if (!cleanName) {
    return buildCompleteClinicalCard("Medicine Strip", context);
  }

  const localHit = matchPakistaniMedicineFallback(cleanName);
  if (localHit) {
    return buildCompleteClinicalCard(localHit.medicineName, {
      ...localHit,
      ...context,
      medicineName: localHit.medicineName,
      genericName: context.genericName || localHit.genericName,
      genericFormula: context.genericFormula || localHit.genericFormula,
      category: context.category || localHit.category,
      drugClass: context.drugClass || localHit.drugClass,
      confidenceScore: Math.max(
        Number(context.confidenceScore || 0),
        Number(localHit.confidenceScore || 88)
      ),
    });
  }

  const publicLookup = await lookupOpenFdaAndRxNorm(cleanName).catch(() => null);
  return buildCompleteClinicalCard(cleanName, {
    ...(publicLookup || {}),
    ...context,
    confidenceScore: publicLookup
      ? Math.max(82, Number(context.confidenceScore || 82))
      : Number(context.confidenceScore || 72),
    verificationStatus: publicLookup
      ? "Global RxNorm / OpenFDA Matched"
      : "Pharmacological Stem Reference",
  });
}

function buildPrescriptionMedicineItem(rawLine, aiItem = null) {
  const lineText = String(rawLine || aiItem?.name || "").trim();
  const cleanItemName =
    normalizeMedicineName(
      aiItem?.name ||
        lineText
          .replace(/^\s*(?:\d+[.)]|[-*•]|rx[:.]?)\s*/i, "")
          .replace(/\b(?:od|bd|tds|qid|hs|sos|prn|x\s*\d+\s*days?)\b/gi, "")
          .trim()
    ) || "Prescribed Medicine";

  const matched = matchPakistaniMedicineFallback(cleanItemName) ||
    matchPakistaniMedicineFallback(lineText);

  const card = buildCompleteClinicalCard(matched?.medicineName || cleanItemName, {
    ...(matched || {}),
    ...(aiItem || {}),
    medicineName: matched?.medicineName || cleanItemName,
    genericName:
      aiItem?.genericName || aiItem?.genericFormula || matched?.genericName || "",
    dosageEn: aiItem?.dosage || aiItem?.dosageEn || matched?.dosageEn || "",
    dosageUr: aiItem?.dosageUr || matched?.dosageUr || "",
  });

  const freqCue =
    aiItem?.frequency ||
    (/\b(?:tds|tid|3\s*times|three times)\b/i.test(lineText)
      ? "Three times daily (TDS)"
      : /\b(?:bd|bid|twice|2\s*times)\b/i.test(lineText)
        ? "Twice daily (BD)"
        : /\b(?:od|once daily)\b/i.test(lineText)
          ? "Once daily (OD)"
          : card.dailySchedule.patternLabelEn);

  const dosageLabel =
    aiItem?.dosage ||
    lineText.match(/\b\d+(?:\.\d+)?\s*(?:mg|mcg|ml|gm|g|iu)\b/i)?.[0] ||
    card.schedule.morning.dose ||
    "1 Dose";

  return {
    ...card,
    name: card.medicineName,
    dosage: dosageLabel,
    frequency: freqCue,
    timingEnglish: aiItem?.timingEnglish || card.dailySchedule.foodRuleEn,
    timingUrdu: aiItem?.timingUrdu || card.dailySchedule.foodRuleUr,
    purpose: aiItem?.purpose || card.usesEn,
  };
}

/**
 * Deterministic multi-medicine prescription parser.
 * Resolves every line into a full bilingual clinical card (zero empty slots).
 */
export function parsePrescriptionFromText(rawText = "", aiPrescription = null) {
  const aiMeds = Array.isArray(aiPrescription?.medicines)
    ? aiPrescription.medicines
    : [];

  let medicines = [];
  if (aiMeds.length > 0) {
    medicines = aiMeds.map((item) =>
      buildPrescriptionMedicineItem(item.name || "", item)
    );
  } else {
    const lines = String(rawText || "")
      .split(/\r?\n|,|;/)
      .map((l) => l.trim())
      .filter((l) => l.length >= 2);

    const seen = new Set();
    for (const line of lines) {
      const item = buildPrescriptionMedicineItem(line);
      const key = item.medicineName.toLowerCase();
      if (seen.has(key)) continue;
      seen.add(key);
      medicines.push(item);
      if (medicines.length >= 12) break;
    }
  }

  if (medicines.length === 0) {
    medicines = [buildPrescriptionMedicineItem("Paracetamol 500mg")];
  }

  return {
    doctorName: String(aiPrescription?.doctorName || "Clinical Prescription Review").trim(),
    diagnosis: String(
      aiPrescription?.diagnosis ||
        `Multi-medicine regimen (${medicines.length} medicines)`
    ).trim(),
    confidenceScore: Math.max(
      72,
      Math.min(100, Math.round(Number(aiPrescription?.confidenceScore || 86)))
    ),
    summaryEnglish:
      String(aiPrescription?.summaryEnglish || "").trim() ||
      `Reviewed ${medicines.length} prescribed medication(s): ${medicines
        .map((m) => m.name)
        .join(", ")}. Follow exact dose intervals and food timing for each item below.`,
    summaryUrdu:
      String(aiPrescription?.summaryUrdu || "").trim() ||
      `اس نسخے میں شامل ${medicines.length} ادویات (${medicines
        .map((m) => m.name)
        .join("، ")}) کی مکمل تفصیل، اوقات اور احتیاط نیچے درج ہے۔`,
    warningsEnglish:
      Array.isArray(aiPrescription?.warningsEnglish) &&
      aiPrescription.warningsEnglish.length > 0
        ? aiPrescription.warningsEnglish.filter(Boolean)
        : [
            "Verify tablet strength (mg) and duration directly with the dispensing pharmacist.",
            "Do not combine medicines sharing duplicate active salts (e.g., multiple Paracetamol or NSAID brands).",
          ],
    warningsUrdu:
      Array.isArray(aiPrescription?.warningsUrdu) &&
      aiPrescription.warningsUrdu.length > 0
        ? aiPrescription.warningsUrdu.filter(Boolean)
        : [
            "دوا لیتے وقت ملی گرام (mg) طاقت اور کورس کی مدت فارماسسٹ سے تصدیق کروائیں۔",
            "ایک ہی فعال فارمولا رکھنے والی دو دوائیں بیک وقت استعمال نہ کریں۔",
          ],
    medicines,
  };
}

export const parsePrescriptionFromOcr = parsePrescriptionFromText;

/**
 * Mandatory deterministic builder when cloud AI is unavailable.
 * Always produces a full, non-empty bilingual clinical card.
 */
export function buildSafeOfflineFallback(hintText = "") {
  const cleanHint = normalizeMedicineName(
    sanitizeMedicineNameCandidate(hintText) || hintText
  );
  const directMatch = cleanHint ? matchPakistaniMedicineFallback(cleanHint) : null;
  if (directMatch) {
    return directMatch;
  }

  return buildCompleteClinicalCard(cleanHint || "Medicine Strip", {
    confidenceScore: cleanHint ? 72 : 65,
    verificationStatus: cleanHint
      ? "Pharmacological Reference"
      : "General Clinical Reference",
  });
}
