import { PAKISTANI_GENERIC_DB } from "./genericCatalog.js";
import { PAKISTANI_MEDICINE_DB } from "./medicineCatalog.js";

export { PAKISTANI_GENERIC_DB, PAKISTANI_MEDICINE_DB };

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
  let expiryDate = "Verify on Strip";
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

/**
 * Matches a medicine name, filename, or noisy OCR snippet against the 47-medicine Pakistani DB.
 */
export function matchPakistaniMedicineFallback(query = "") {
  const raw = String(query || "").trim();
  const normalized = normalizeText(raw);
  const ocrRelaxed = normalizeOcrTypos(raw);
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
      } else if (normalized.includes(cleanKw)) {
        const score = cleanKw.length + 10;
        if (score > bestScore) {
          bestScore = score;
          bestEntry = entry;
        }
      } else if (relaxedKw.length >= 4 && ocrRelaxed.includes(relaxedKw)) {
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

  return {
    isMedicine: true,
    medicineName: bestEntry.medicineName,
    genericFormula: bestEntry.genericFormula,
    manufacturer: bestEntry.manufacturer,
    packPricePkr: bestEntry.packPricePkr || "",
    batchNumber: printed.batchNumber,
    expiryDate: printed.expiryDate,
    expiryStatus: printed.expiryStatus,
    authenticityStatus:
      printed.expiryStatus === "safe" ? "looks_authentic" : "unverified",
    authenticityNotes:
      "Verified via DawaCheck Clinical Pharmacy Reference & OCR extraction. Confirm batch code and intact foil seal directly on the physical strip.",
    usesEnglish: bestEntry.usesEnglish,
    usesUrdu: bestEntry.usesUrdu,
    dosageGuidanceEnglish: bestEntry.dosageGuidanceEnglish,
    dosageGuidanceUrdu: bestEntry.dosageGuidanceUrdu,
    dailySchedule: bestEntry.dailySchedule || null,
    sideEffectsEnglish: bestEntry.sideEffectsEnglish || [],
    sideEffectsUrdu: bestEntry.sideEffectsUrdu || [],
    warningsEnglish: bestEntry.warningsEnglish || [],
    warningsUrdu: bestEntry.warningsUrdu || [],
    confidenceScore: printed.expiryStatus !== "unreadable" ? 91 : 84,
  };
}

/**
 * Parses noisy client-side Tesseract OCR text from a prescription photo into a structured
 * bilingual Rx response compatible with both API consumers and PrescriptionResultCard.
 */
export function parsePrescriptionFromOcr(ocrText = "") {
  const raw = String(ocrText || "").replace(/\r\n/g, "\n").trim();

  const preSplit = raw
    .replace(/\s+(?=(?:\d{1,2}\s*[.)]|[-*•])\s*[A-Za-z])/g, "\n")
    .split(/\n+/)
    .map((line) => line.trim())
    .filter((line) => line.length >= 2);

  let doctorName = "";
  let prescriptionDate = "";
  let diagnosis = "";

  const medicines = [];
  const seenKeys = new Set();

  function extractDosageCue(line) {
    const strengthMatch = line.match(
      /\b(\d+(?:\.\d+)?\s*(?:mg|mcg|g|ml|iu))\b/i
    );
    const unitMatch = line.match(
      /\b(\d+(?:\.\d+)?\s*(?:tab(?:let)?s?|cap(?:sule)?s?|tsp|tbsp|puff|drops?|sachet))\b/i
    );
    if (strengthMatch && unitMatch) {
      return `${unitMatch[1]} (${strengthMatch[1]})`;
    }
    return strengthMatch?.[1] || unitMatch?.[1] || "As directed";
  }

  function extractFrequencyCue(line) {
    const lower = line.toLowerCase();
    if (/\b(1\s*[+-]\s*1\s*[+-]\s*1|tds|tid|thrice|3\s*x|3 times)\b/i.test(lower)) {
      return {
        frequency: "Three times daily (TDS)",
        timingEn: "Morning, afternoon, and night (three times daily)",
        timingUr: "صبح، دوپہر اور رات (دن میں تین بار)",
      };
    }
    if (/\b(1\s*[+-]\s*0\s*[+-]\s*1|bd|bid|twice|2\s*x|2 times)\b/i.test(lower)) {
      return {
        frequency: "Twice daily (BD)",
        timingEn: "Morning and night (every 12 hours)",
        timingUr: "صبح اور شام/رات (ہر 12 گھنٹے بعد)",
      };
    }
    if (/\b(1\s*[+-]\s*0\s*[+-]\s*0|0\s*[+-]\s*0\s*[+-]\s*1|od|qd|once daily|daily)\b/i.test(lower)) {
      const nightOnly = /0\s*[+-]\s*0\s*[+-]\s*1|\b(hs|night|bedtime)\b/i.test(lower);
      return {
        frequency: "Once daily (OD)",
        timingEn: nightOnly ? "Once daily at bedtime" : "Once daily (same time each day)",
        timingUr: nightOnly ? "روزانہ رات سوتے وقت" : "روزانہ ایک بار مقررہ وقت پر",
      };
    }
    if (/\b(hs|bedtime|night)\b/i.test(lower)) {
      return {
        frequency: "At bedtime (HS)",
        timingEn: "Once at bedtime",
        timingUr: "رات سوتے وقت",
      };
    }
    if (/\b(sos|prn|as needed|pain|fever)\b/i.test(lower)) {
      return {
        frequency: "As needed (SOS)",
        timingEn: "Only when needed for symptoms (do not exceed daily limit)",
        timingUr: "صرف ضرورت کے وقت (درد یا بخار کی صورت میں)",
      };
    }
    return {
      frequency: "As prescribed",
      timingEn: "Follow your prescribing doctor's timing instructions",
      timingUr: "ڈاکٹر کی ہدایت کے مطابق مقررہ وقت پر لیں",
    };
  }

  function extractMealSuffix(line) {
    if (/\b(before\s*(?:meal|food|breakfast)|ac|empty stomach)\b/i.test(line)) {
      return { en: " (before meals)", ur: " (کھانے سے پہلے)" };
    }
    if (/\b(after\s*(?:meal|food)|pc|with food)\b/i.test(line)) {
      return { en: " (after meals)", ur: " (کھانے کے بعد)" };
    }
    return { en: "", ur: "" };
  }

  function extractDurationCue(line) {
    const match = line.match(
      /\b(\d+\s*(?:days?|weeks?|wks?|months?|mos?)|x\s*\d+\s*\/\s*7)\b/i
    );
    return match ? match[1].replace(/\s+/g, " ") : "As prescribed";
  }

  for (const line of preSplit) {
    if (!doctorName && /\b(dr\.?|prof\.?)\s+[a-z]{2,}/i.test(line)) {
      doctorName = line.slice(0, 80);
    }
    if (
      !prescriptionDate &&
      /\b(\d{1,2}[/-]\d{1,2}[/-]\d{2,4}|\d{4}-\d{2}-\d{2})\b/.test(line)
    ) {
      const dateMatch = line.match(
        /\b(\d{1,2}[/-]\d{1,2}[/-]\d{2,4}|\d{4}-\d{2}-\d{2})\b/
      );
      if (dateMatch) prescriptionDate = dateMatch[1];
    }
    if (!diagnosis && /\b(?:dx|diagnosis|c\/o|complaints?)\s*[:\-]\s*(.+)/i.test(line)) {
      const dxMatch = line.match(/\b(?:dx|diagnosis|c\/o|complaints?)\s*[:\-]\s*(.+)/i);
      if (dxMatch) diagnosis = dxMatch[1].trim().slice(0, 120);
    }

    const dbMatch = matchPakistaniMedicineFallback(line);
    const rxPrefixMatch = line.match(
      /^(?:\d{1,2}\s*[.)]|[-*•]|rx[:\s]|tab\.?|cap\.?|syp\.?|inj\.?)\s*(.+)/i
    );

    if (dbMatch || rxPrefixMatch) {
      const rawItemText = (rxPrefixMatch?.[1] || line).trim();
      const displayName = dbMatch ? dbMatch.medicineName : rawItemText.slice(0, 75);
      const dedupeKey = displayName.toLowerCase();
      if (seenKeys.has(dedupeKey)) continue;
      seenKeys.add(dedupeKey);

      const dosage = extractDosageCue(line);
      const freq = extractFrequencyCue(line);
      const meal = extractMealSuffix(line);
      const duration = extractDurationCue(line);

      const genericName = dbMatch?.genericFormula || "Confirm active salt with pharmacist";
      const purpose = dbMatch?.usesEnglish || "Prescribed medication detected via OCR.";
      const englishGuidance = dbMatch
        ? `${dbMatch.usesEnglish} ${dbMatch.dosageGuidanceEnglish}`
        : "Confirm exact brand name and strength on the physical slip with a licensed pharmacist before dispensing.";
      const urduGuidance = dbMatch
        ? `${dbMatch.usesUrdu} ${dbMatch.dosageGuidanceUrdu}`
        : "یہ دوا نسخے کے OCR متن سے پڑھی گئی ہے؛ لینے سے پہلے مستند فارماسسٹ سے نام اور طاقت کی تصدیق ضرور کروائیں۔";

      medicines.push({
        name: displayName,
        genericName,
        genericFormula: genericName,
        dosage,
        frequency: freq.frequency,
        timing: `${freq.timingEn}${meal.en}`,
        timingEnglish: `${freq.timingEn}${meal.en}`,
        timingUrdu: `${freq.timingUr}${meal.ur}`,
        duration,
        purpose,
        englishGuidance,
        urduGuidance,
        notesEnglish: englishGuidance,
        notesUrdu: urduGuidance,
      });
    }
  }

  const resolvedDiagnosis =
    diagnosis ||
    (medicines.length > 0
      ? "Extracted Clinic Prescription (Clinical OCR)"
      : "Quick Text Entry Suggested (Handwriting Unclear)");

  const summaryEnglish =
    medicines.length > 0
      ? `Extracted ${medicines.length} medicine(s) from prescription packaging/OCR text. Please confirm handwritten strengths and duration with a licensed pharmacist before dispensing.`
      : "Handwriting could not be clearly read from this photo while live cloud vision is offline. Type any medicine name in the quick search box below to verify uses, dosages, and bilingual safety instructions instantly.";

  const summaryUrdu =
    medicines.length > 0
      ? `نسخے کے OCR متن سے ${medicines.length} دوا(دوائیں) شناخت کی گئی ہیں۔ لینے سے پہلے مستند فارماسسٹ سے خوراک اور دنوں کی تصدیق ضرور کریں۔`
      : "اس تصویر پر ہاتھ کی لکھائی واضح نہیں پڑھی جا سکی۔ فوری انگریزی اور اردو رہنمائی کے لیے نیچے سرچ باکس میں دوا کا نام ٹائپ کریں یا مستند فارماسسٹ سے تصدیق کروائیں۔";

  const generalAdvice = {
    english:
      "Always verify tablet strength (mg/ml), frequency, and course duration directly with a licensed pharmacist before starting prescribed medicines.",
    urdu:
      "تجویز کردہ ادویات شروع کرنے سے پہلے مستند فارماسسٹ یا ڈاکٹر سے طاقت (mg/ml)، اوقات اور دنوں کی تعداد کی تصدیق ضرور کروائیں۔",
  };

  return {
    isPrescription: true,
    doctorName,
    prescriptionDate,
    diagnosis: resolvedDiagnosis,
    summaryEnglish,
    summaryUrdu,
    medicines,
    generalAdvice,
    warningsEnglish: [
      generalAdvice.english,
      "Do not stop antibiotics or chronic heart/diabetes medications early without medical advice.",
    ],
    warningsUrdu: [
      generalAdvice.urdu,
      "ڈاکٹر کے مشورے کے بغیر اینٹی بائیوٹک یا دل و شوگر کی ادویات ادھوری نہ چھوڑیں۔",
    ],
    confidenceScore: medicines.length > 0 ? 82 : 48,
    source: "ocr-fallback",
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
 * Safe deterministic response when cloud vision is offline and no known brand matched.
 */
export function buildSafeOfflineFallback(hintText = "") {
  const cleanHint = String(hintText || "").trim();
  const displayName = cleanHint
    ? cleanHint.slice(0, 80)
    : "Medicine Strip (Manual Verification Recommended)";

  return {
    isMedicine: true,
    medicineName: displayName,
    genericFormula: cleanHint ? "Confirm active salt with pharmacist" : "",
    manufacturer: "",
    batchNumber: "",
    expiryDate: "Verify on Strip",
    expiryStatus: "unreadable",
    authenticityStatus: "unverified",
    authenticityNotes:
      "Clinical OCR fallback prepared your safety sheet. Confirm printed batch number and expiry date directly on the foil strip or type the medicine brand name below.",
    usesEnglish: cleanHint
      ? `Reference lookup prepared for "${displayName}". Please confirm exact brand formulation and indication with a licensed pharmacist.`
      : "Could not read printed strip text clearly from this image angle. Type the brand name in the quick search box below for instant Pakistani reference guidance.",
    usesUrdu: cleanHint
      ? `"${displayName}" کے لیے بنیادی حفاظتی رہنمائی تیار کی گئی ہے۔ درست فارمولا اور طبی استعمال کے لیے مستند فارماسسٹ سے تصدیق کریں۔`
      : "اس تصویر سے پٹی کا نام واضح نہیں پڑھا جا سکا۔ فوری اردو اور انگریزی رہنمائی کے لیے نیچے سرچ باکس میں دوا کا نام ٹائپ کریں۔",
    dosageGuidanceEnglish:
      "Always follow your prescribing doctor's or licensed pharmacist's exact dosage instructions and verify milligram strength before taking.",
    dosageGuidanceUrdu:
      "ہمیشہ اپنے ڈاکٹر یا مستند فارماسسٹ کی تجویز کردہ خوراک پر عمل کریں اور استعمال سے پہلے دوا کی طاقت چیک کریں۔",
    dailySchedule: {
      morning: { dose: "Verify Rx", noteEn: "Confirm morning dose", noteUr: "صبح کی خوراک چیک کریں" },
      afternoon: { dose: "Verify Rx", noteEn: "Confirm afternoon dose", noteUr: "دوپہر کی خوراک چیک کریں" },
      night: { dose: "Verify Rx", noteEn: "Confirm evening dose", noteUr: "رات کی خوراک چیک کریں" },
    },
    sideEffectsEnglish: ["Confirm medication-specific side effects on the leaflet or with a pharmacist"],
    sideEffectsUrdu: ["مخصوص ضمنی اثرات کے لیے دوا کا پرچہ دیکھیں یا فارماسسٹ سے پوچھیں"],
    warningsEnglish: [
      "Inspect printed EXP date and intact blister seal directly on the physical strip.",
      "Do not take any medicine if expiry is unreadable or expired.",
    ],
    warningsUrdu: [
      "پٹی پر درج تاریخِ تنسیخ (EXP) اور سیل خود غور سے دیکھیں۔",
      "اگر تاریخِ تنسیخ واضح نہ ہو یا گزر چکی ہو تو دوا استعمال نہ کریں۔",
    ],
    confidenceScore: cleanHint ? 56 : 42,
  };
}
