const MONTHS = {
  jan: 0,
  january: 0,
  feb: 1,
  february: 1,
  mar: 2,
  march: 2,
  apr: 3,
  april: 3,
  may: 4,
  jun: 5,
  june: 5,
  jul: 6,
  july: 6,
  aug: 7,
  august: 7,
  sep: 8,
  sept: 8,
  september: 8,
  oct: 9,
  october: 9,
  nov: 10,
  november: 10,
  dec: 11,
  december: 11,
};

function endOfMonthUtc(year, monthIndex) {
  return new Date(Date.UTC(year, monthIndex + 1, 0, 23, 59, 59, 999));
}

function normalizeYear(rawYear) {
  const num = Number(rawYear);
  if (Number.isNaN(num)) return null;
  if (rawYear.length === 2) {
    return 2000 + num;
  }
  return num >= 1990 && num <= 2100 ? num : null;
}

/**
 * Parses common medicine expiry strings (YYYY-MM, YYYY-MM-DD, MM/YYYY, AUG 2027) into a Date.
 */
export function parseExpiryDate(expiryDateStr) {
  const raw = String(expiryDateStr || "").trim();
  if (!raw || /unreadable|unknown|n\/a/i.test(raw)) {
    return null;
  }

  // YYYY-MM-DD or YYYY/MM/DD
  let match = raw.match(/^(\d{4})[-/](\d{1,2})[-/](\d{1,2})$/);
  if (match) {
    const year = Number(match[1]);
    const month = Number(match[2]) - 1;
    const day = Number(match[3]);
    if (month >= 0 && month <= 11 && day >= 1 && day <= 31) {
      return new Date(Date.UTC(year, month, day, 23, 59, 59, 999));
    }
  }

  // YYYY-MM or YYYY/MM
  match = raw.match(/^(\d{4})[-/](\d{1,2})$/);
  if (match) {
    const year = Number(match[1]);
    const month = Number(match[2]) - 1;
    if (month >= 0 && month <= 11) {
      return endOfMonthUtc(year, month);
    }
  }

  // MM/YYYY, MM-YYYY, MM/YY, MM-YY (with optional EXP prefix)
  match = raw.match(/(?:EXP[:\s]*)?(\d{1,2})[-/](\d{2,4})/i);
  if (match) {
    const month = Number(match[1]) - 1;
    const year = normalizeYear(match[2]);
    if (year !== null && month >= 0 && month <= 11) {
      return endOfMonthUtc(year, month);
    }
  }

  // MON YYYY or MONTH YYYY or MON-YY (e.g., "AUG 2027", "Aug-26")
  match = raw.match(/([a-zA-Z]+)[\s,-]+(\d{2,4})/);
  if (match) {
    const month = MONTHS[match[1].toLowerCase()];
    const year = normalizeYear(match[2]);
    if (month !== undefined && year !== null) {
      return endOfMonthUtc(year, month);
    }
  }

  return null;
}

/**
 * Evaluates effective expiry status using a 30-day expiring soon window when a date is parseable.
 */
export function computeExpiryAlertStatus(item, now = new Date()) {
  const parsed = parseExpiryDate(item?.expiryDate);
  if (parsed) {
    const startOfToday = new Date(
      Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate())
    );
    const diffMs = parsed.getTime() - startOfToday.getTime();
    const diffDays = Math.ceil(diffMs / (1000 * 60 * 60 * 24));

    if (diffMs < 0) {
      return { status: "expired", daysUntilExpiry: diffDays };
    }
    if (diffDays <= 30) {
      return { status: "expiring_soon", daysUntilExpiry: diffDays };
    }
    return { status: "safe", daysUntilExpiry: diffDays };
  }

  const stored = item?.expiryStatus || "unreadable";
  return { status: stored, daysUntilExpiry: null };
}

/**
 * Checks whether a cabinet item is low in stock (quantity/strips <= 2).
 */
export function isLowStockItem(item) {
  if (typeof item?.quantity === "number" && !Number.isNaN(item.quantity)) {
    return item.quantity <= 2;
  }

  const notes = String(item?.notes || "");
  const stripMatch = notes.match(/\b([0-2])\s*(?:strip|strips|pack|packs|bottle|bottles)\b/i);
  return Boolean(stripMatch);
}

/**
 * Returns individual alert flags for a single cabinet item.
 */
export function getCabinetItemFlags(item, now = new Date()) {
  const { status: effectiveExpiryStatus, daysUntilExpiry } =
    computeExpiryAlertStatus(item, now);
  const isExpired = effectiveExpiryStatus === "expired";
  const isExpiringSoon = effectiveExpiryStatus === "expiring_soon";
  const isLowStock = isLowStockItem(item);

  return {
    effectiveExpiryStatus,
    daysUntilExpiry,
    isExpired,
    isExpiringSoon,
    isLowStock,
    hasAnyAlert: isExpired || isExpiringSoon || isLowStock,
  };
}

/**
 * Aggregates Expired, Expiring Soon (<=30d), and Low Stock (<=2) alerts across cabinet items.
 */
export function analyzeCabinetAlerts(items = [], now = new Date()) {
  const expiredItems = [];
  const expiringSoonItems = [];
  const lowStockItems = [];
  const alertItemIds = new Set();

  for (const item of items) {
    const flags = getCabinetItemFlags(item, now);
    const id = String(item?._id || item?.id || item?.medicineName || "");

    if (flags.isExpired) {
      expiredItems.push(item);
      alertItemIds.add(id);
    } else if (flags.isExpiringSoon) {
      expiringSoonItems.push(item);
      alertItemIds.add(id);
    }

    if (flags.isLowStock) {
      lowStockItems.push(item);
      alertItemIds.add(id);
    }
  }

  return {
    expiredItems,
    expiringSoonItems,
    lowStockItems,
    expiredCount: expiredItems.length,
    expiringSoonCount: expiringSoonItems.length,
    lowStockCount: lowStockItems.length,
    totalAlertItems: alertItemIds.size,
  };
}
