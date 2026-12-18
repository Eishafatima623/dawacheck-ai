export const PAKISTANI_CITIES = [
  "Lahore",
  "Okara",
  "Islamabad",
  "Karachi",
  "Rawalpindi",
  "Faisalabad",
];

const AVAILABILITY_CATALOG = [
  {
    keywords: ["panadol", "paracetamol", "calpol", "febrol"],
    name: "Panadol / Paracetamol 500mg",
    status: "In Stock",
    priceRangePkr: "PKR 35 – 48 (Strip of 10) / PKR 350 – 450 (Box)",
    prescriptionRequired: false,
    coldChain: false,
    storageEn: "Store at room temperature below 25°C away from moisture and sunlight.",
    storageUr: "25°C سے کم کمرے کے درجہ حرارت پر نمی اور دھوپ سے دور رکھیں۔",
    cityNotes: {
      Lahore: "Widely stocked across 24/7 chains and neighborhood pharmacies in Lahore.",
      Okara: "Readily available at main GT Road, Hospital Road, and Tehsil Road medical stores.",
      Islamabad: "Commonly stocked in all sector pharmacies and hospital counters.",
      Karachi: "Broadly stocked across major retail chains and community chemists.",
      Rawalpindi: "Readily available near Saddar, Murree Road, and clinic pharmacies.",
      Faisalabad: "Widely available across Civil Hospital Road and local medical stores.",
    },
  },
  {
    keywords: ["augmentin", "amoxicillin", "clavulanate", "kalamox"],
    name: "Augmentin 625mg / 1g (Amoxicillin + Clavulanic Acid)",
    status: "Prescription Required",
    priceRangePkr: "PKR 380 – 590 (Pack of 6 tablets) / PKR 240 – 360 (Generic packs)",
    prescriptionRequired: true,
    coldChain: false,
    storageEn:
      "Keep tablets in original moisture-proof blister until use; reconstituted suspension requires refrigeration (2°C–8°C) and expires in 7 days.",
    storageUr:
      "گولیاں اصل سیل بند پٹی میں خشک جگہ رکھیں؛ اگر شربت/سسپنشن بنایا جائے تو فریج (2°C–8°C) میں رکھیں اور 7 دن میں استعمال کریں۔",
  },
  {
    keywords: ["risek", "omeprazole", "nexium", "esomeprazole"],
    name: "Risek / Omeprazole 20mg & 40mg",
    status: "In Stock",
    priceRangePkr: "PKR 240 – 480 (Pack of 14 capsules)",
    prescriptionRequired: false,
    coldChain: false,
    storageEn: "Keep capsules sealed in foil below 25°C; protect from humidity.",
    storageUr: "کیپسول کو اصل فوائل میں بند رکھیں اور 25°C سے کم درجہ حرارت پر نمی سے بچائیں۔",
  },
  {
    keywords: ["diabetrol", "glucophage", "metformin"],
    name: "Metformin (Glucophage / Diabetrol 500mg)",
    status: "In Stock",
    priceRangePkr: "PKR 85 – 220 (Strip of 10–20 tablets)",
    prescriptionRequired: false,
    coldChain: false,
    storageEn: "Store in original blister strip below 30°C; keep dry.",
    storageUr: "اصل پٹی میں 30°C سے کم خشک جگہ پر محفوظ رکھیں۔",
  },
  {
    keywords: ["insulin", "lantus", "humulin", "novorapid", "mixtard"],
    name: "Insulin Pens / Vials",
    status: "Limited Stock",
    priceRangePkr: "PKR 1,250 – 3,800 (Single pen / vial depending on brand)",
    prescriptionRequired: true,
    coldChain: true,
    storageEn:
      "Cold-chain required (2°C–8°C refrigerator storage before first use). Never freeze; transport in an insulated ice pouch.",
    storageUr:
      "کولڈ چین ضروری ہے (استعمال سے پہلے فریج میں 2°C–8°C پر رکھیں)۔ ہرگز منجمد نہ کریں اور خریداری کے وقت کولڈ پیک میں لائیں۔",
  },
  {
    keywords: ["brufen", "ibuprofen", "ponstan", "voren", "diclofenac"],
    name: "Brufen / Ponstan / Voren (NSAID Pain Relief)",
    status: "In Stock",
    priceRangePkr: "PKR 45 – 190 (Strip of 10 tablets)",
    prescriptionRequired: false,
    coldChain: false,
    storageEn: "Store below 25°C in a dry place out of reach of children.",
    storageUr: "25°C سے کم خشک جگہ اور بچوں کی پہنچ سے دور رکھیں۔",
  },
  {
    keywords: ["flagyl", "metronidazole"],
    name: "Flagyl 400mg (Metronidazole)",
    status: "Prescription Required",
    priceRangePkr: "PKR 45 – 75 (Strip of 10 tablets)",
    prescriptionRequired: true,
    coldChain: false,
    storageEn: "Protect from light and store below 25°C.",
    storageUr: "تیز روشنی سے بچائیں اور 25°C سے کم درجہ حرارت پر رکھیں۔",
  },
  {
    keywords: ["rigix", "cetirizine", "zyrtec"],
    name: "Rigix 10mg (Cetirizine)",
    status: "In Stock",
    priceRangePkr: "PKR 80 – 145 (Strip of 10 tablets)",
    prescriptionRequired: false,
    coldChain: false,
    storageEn: "Store in a cool, dry place below 30°C.",
    storageUr: "ٹھنڈی اور خشک جگہ (30°C سے کم) پر رکھیں۔",
  },
  {
    keywords: ["lipitor", "atorvastatin", "clopidogrel", "lowplat", "norvasc"],
    name: "Cardiovascular Maintenance Tablets (Statin / Antiplatelet / CCB)",
    status: "Prescription Required",
    priceRangePkr: "PKR 220 – 980 (Pack of 10–30 tablets depending on brand)",
    prescriptionRequired: true,
    coldChain: false,
    storageEn: "Store below 25°C in moisture-resistant blister packaging.",
    storageUr: "نمی سے محفوظ پٹی میں 25°C سے کم درجہ حرارت پر رکھیں۔",
  },
];

export function buildPharmacySearchLinks(medicineName, city = "Lahore") {
  const cleanMedicine = String(medicineName || "").trim();
  const cleanCity = String(city || "Lahore").trim();
  const encodedMed = encodeURIComponent(cleanMedicine);
  const encodedNearby = encodeURIComponent(
    cleanCity ? `pharmacy near ${cleanCity}` : "pharmacy near me"
  );

  return {
    dvago: `https://www.dvago.pk/search?q=${encodedMed}`,
    dawaai: `https://dawaai.pk/search?q=${encodedMed}`,
    servaid: `https://www.servaid.com.pk/search?q=${encodedMed}`,
    mapsNearMe: "https://www.google.com/maps/search/pharmacy+near+me",
    mapsCity: `https://www.google.com/maps/search/${encodedNearby}`,
  };
}

export function lookupMedicineAvailability(query, city = "Lahore") {
  const cleanQuery = String(query || "").trim();
  const normalized = cleanQuery.toLowerCase();
  const safeCity = PAKISTANI_CITIES.includes(city) ? city : "Lahore";

  const matched = AVAILABILITY_CATALOG.find((item) =>
    item.keywords.some((kw) => normalized.includes(kw))
  );

  const links = buildPharmacySearchLinks(cleanQuery || "Panadol", safeCity);

  if (matched) {
    const cityNoteEn =
      matched.cityNotes?.[safeCity] ||
      (matched.status === "Limited Stock"
        ? `Check major hospital pharmacies and licensed chains in ${safeCity} before visiting.`
        : `Generally available across licensed retail pharmacies and medical stores in ${safeCity}.`);

    const statusUr =
      matched.status === "In Stock"
        ? "دستیاب ہے (In Stock)"
        : matched.status === "Limited Stock"
          ? "محدود دستیابی (Limited Stock)"
          : "ڈاکٹر کا نسخہ درکار (Prescription Required)";

    const cityNoteUr =
      matched.status === "Limited Stock"
        ? `${safeCity} میں وزٹ سے پہلے بڑی ہسپتال فارمیسی یا مستند میڈیکل اسٹور پر فون کر کے تصدیق کر لیں۔`
        : `${safeCity} کی مستند فارمیسیوں اور میڈیکل اسٹورز پر عمومی طور پر دستیاب ہے۔`;

    return {
      medicineName: cleanQuery || matched.name,
      catalogTitle: matched.name,
      city: safeCity,
      status: matched.status,
      statusUr,
      priceRangePkr: matched.priceRangePkr,
      prescriptionRequired: matched.prescriptionRequired,
      coldChain: matched.coldChain,
      storageEn: matched.storageEn,
      storageUr: matched.storageUr,
      cityNoteEn,
      cityNoteUr,
      links,
    };
  }

  const looksRx =
    /(cillin|mycin|floxacin|vastatin|sartan|dipine|pril|insulin|clopidogrel|inject|vial|sachet)/i.test(
      normalized
    );

  return {
    medicineName: cleanQuery,
    catalogTitle: cleanQuery,
    city: safeCity,
    status: looksRx ? "Prescription Required" : "In Stock",
    statusUr: looksRx
      ? "ڈاکٹر کا نسخہ درکار (Prescription Required)"
      : "دستیاب ہو سکتی ہے (Check Store)",
    priceRangePkr: "PKR 80 – 650 (Estimated retail pack range; confirm at counter)",
    prescriptionRequired: looksRx,
    coldChain: /insulin|vaccine|biologic|drop|eye/i.test(normalized),
    storageEn:
      "Check the printed box/strip label for temperature guidance (typically below 25°C, dry storage, or 2°C–8°C for cold-chain vials).",
    storageUr:
      "پیکنگ پر درج درجہ حرارت کی ہدایت دیکھیں (عموماً 25°C سے کم خشک جگہ، یا مخصوص ادویات کے لیے 2°C–8°C فریج)۔",
    cityNoteEn: `Use the verified pharmacy links below to check live stock and exact MRPs in ${safeCity}.`,
    cityNoteUr: `${safeCity} میں لائیو دستیابی اور درست قیمت معلوم کرنے کے لیے نیچے دیے گئے مستند فارمیسی لنکس استعمال کریں۔`,
    links,
  };
}
