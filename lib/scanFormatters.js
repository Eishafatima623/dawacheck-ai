export const EXPIRY_BADGES = {
  safe: {
    label: "Safe",
    classes: "bg-emerald-50 text-emerald-700 ring-1 ring-emerald-200",
    dot: "bg-emerald-500",
  },
  expiring_soon: {
    label: "Expiring Soon",
    classes: "bg-amber-50 text-amber-800 ring-1 ring-amber-200",
    dot: "bg-amber-500",
  },
  expired: {
    label: "Expired",
    classes: "bg-red-50 text-red-700 ring-1 ring-red-200",
    dot: "bg-red-500",
  },
  unreadable: {
    label: "Unreadable",
    classes: "bg-slate-100 text-slate-700 ring-1 ring-slate-200",
    dot: "bg-slate-400",
  },
};

export const AUTHENTICITY_BADGES = {
  looks_authentic: {
    label: "Looks Authentic",
    classes: "bg-teal-50 text-teal-800 ring-1 ring-teal-200",
  },
  suspicious: {
    label: "Suspicious Packaging",
    classes: "bg-red-50 text-red-700 ring-1 ring-red-200",
  },
  unverified: {
    label: "Unverified",
    classes: "bg-slate-100 text-slate-700 ring-1 ring-slate-200",
  },
};

export function getExpiryBadge(status) {
  return EXPIRY_BADGES[status] || EXPIRY_BADGES.unreadable;
}

export function getAuthenticityBadge(status) {
  return AUTHENTICITY_BADGES[status] || AUTHENTICITY_BADGES.unverified;
}

export function formatScanDate(dateInput) {
  if (!dateInput) return "";
  try {
    return new Intl.DateTimeFormat("en-PK", {
      dateStyle: "medium",
      timeStyle: "short",
    }).format(new Date(dateInput));
  } catch {
    return String(dateInput);
  }
}
