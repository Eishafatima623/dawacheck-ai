const SALT_SYNONYMS = {
  acetaminophen: "paracetamol",
  "acetylsalicylic acid": "aspirin",
  amoxycillin: "amoxicillin",
  "clavulanic acid": "clavulanate",
  ibuprophen: "ibuprofen",
  omeprazol: "omeprazole",
};

/**
 * Extracts normalized active ingredient tokens from a generic formula string.
 */
export function extractActiveSalts(genericFormula, fallbackName = "") {
  const source = String(genericFormula || "").trim() || String(fallbackName || "").trim();
  if (!source) return [];

  const parts = source
    .split(/[+,/&;|]+|\band\b/i)
    .map((part) =>
      part
        .toLowerCase()
        .replace(/\b\d+(?:\.\d+)?\s*(?:mg|mcg|g|ml|iu|%)\b/gi, "")
        .replace(/\((?:bp|usp|ip|ph\.?\s*eur\.?)\)/gi, "")
        .replace(/[^a-z\s-]/g, " ")
        .replace(/\s+/g, " ")
        .trim()
    )
    .filter((token) => token.length >= 3);

  const normalized = parts.map((token) => SALT_SYNONYMS[token] || token);
  return [...new Set(normalized)];
}

/**
 * Zero-quota local detector for duplicate active ingredients against a user's cabinet.
 */
export function findDuplicateSaltsLocally({
  targetName = "",
  targetFormula = "",
  cabinetItems = [],
  familyMember = "All",
}) {
  const warnings = [];
  const seenPairs = new Set();

  const relevantCabinet =
    familyMember && familyMember !== "All"
      ? cabinetItems.filter(
          (item) =>
            (item.familyMember || "Self").toLowerCase() ===
            familyMember.toLowerCase()
        )
      : cabinetItems;

  if (targetName || targetFormula) {
    const targetSalts = extractActiveSalts(targetFormula, "");
    if (targetSalts.length === 0) return [];

    for (const item of relevantCabinet) {
      const itemSalts = extractActiveSalts(item.genericFormula, "");
      const shared = targetSalts.filter((salt) => itemSalts.includes(salt));
      if (shared.length === 0) continue;

      const pairKey = `${String(item._id)}::${shared.join(",")}`;
      if (seenPairs.has(pairKey)) continue;
      seenPairs.add(pairKey);

      const saltLabel = shared
        .map((s) => s.charAt(0).toUpperCase() + s.slice(1))
        .join(", ");

      warnings.push({
        salt: saltLabel,
        medicineA: targetName || "Scanned Medicine",
        medicineB: item.medicineName,
        familyMember: item.familyMember || "Self",
        summaryEnglish: `Duplicate active ingredient (${saltLabel}) found in "${item.medicineName}" (${item.familyMember || "Self"}). Taking both may cause accidental double dosing.`,
        summaryUrdu: `ایک ہی فعال جزو (${saltLabel}) پہلے سے "${item.medicineName}" (${item.familyMember || "Self"}) میں موجود ہے۔ دونوں دوائیں ایک ساتھ لینے سے زائد خوراک کا خطرہ ہو سکتا ہے۔`,
      });
    }
    return warnings;
  }

  // Pairwise duplicate salt detection across the cabinet itself
  for (let i = 0; i < relevantCabinet.length; i += 1) {
    const itemA = relevantCabinet[i];
    const saltsA = extractActiveSalts(itemA.genericFormula, "");
    if (saltsA.length === 0) continue;

    for (let j = i + 1; j < relevantCabinet.length; j += 1) {
      const itemB = relevantCabinet[j];
      const saltsB = extractActiveSalts(itemB.genericFormula, "");
      const shared = saltsA.filter((salt) => saltsB.includes(salt));
      if (shared.length === 0) continue;

      const saltLabel = shared
        .map((s) => s.charAt(0).toUpperCase() + s.slice(1))
        .join(", ");

      warnings.push({
        salt: saltLabel,
        medicineA: itemA.medicineName,
        medicineB: itemB.medicineName,
        familyMember:
          itemA.familyMember === itemB.familyMember
            ? itemA.familyMember || "Self"
            : `${itemA.familyMember || "Self"} / ${itemB.familyMember || "Self"}`,
        summaryEnglish: `Duplicate active ingredient (${saltLabel}) shared between "${itemA.medicineName}" and "${itemB.medicineName}".`,
        summaryUrdu: `"${itemA.medicineName}" اور "${itemB.medicineName}" دونوں میں ایک ہی فعال جزو (${saltLabel}) شامل ہے۔`,
      });
    }
  }

  return warnings;
}
