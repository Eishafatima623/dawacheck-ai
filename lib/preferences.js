"use client";

import { useSyncExternalStore } from "react";

export const LANG_STORAGE_KEY = "dawacheck_lang";
export const LANG_EVENT = "dawacheck-lang-change";

export const THEME_STORAGE_KEY = "dawacheck_theme";
export const THEME_EVENT = "dawacheck-theme-change";

export const REMINDERS_STORAGE_KEY = "dawacheck_reminders";
export const REMINDERS_EVENT = "dawacheck-reminders-change";

function subscribeTo(eventName) {
  return (callback) => {
    if (typeof window === "undefined") return () => {};
    window.addEventListener("storage", callback);
    window.addEventListener(eventName, callback);
    return () => {
      window.removeEventListener("storage", callback);
      window.removeEventListener(eventName, callback);
    };
  };
}

const subscribeLang = subscribeTo(LANG_EVENT);
const subscribeTheme = subscribeTo(THEME_EVENT);
const subscribeReminders = subscribeTo(REMINDERS_EVENT);

export function getLangSnapshot(defaultLang = "en") {
  try {
    const saved = localStorage.getItem(LANG_STORAGE_KEY);
    if (saved === "en" || saved === "ur") return saved;
  } catch {}
  return defaultLang === "ur" ? "ur" : "en";
}

export function setStoredLanguage(nextLang) {
  const resolved = nextLang === "ur" ? "ur" : "en";
  try {
    localStorage.setItem(LANG_STORAGE_KEY, resolved);
  } catch {}
  if (typeof window !== "undefined") {
    window.dispatchEvent(new Event(LANG_EVENT));
  }
  return resolved;
}

export function useDawaLanguage(defaultLang = "en") {
  const fallback = defaultLang === "ur" ? "ur" : "en";
  const lang = useSyncExternalStore(
    subscribeLang,
    () => getLangSnapshot(fallback),
    () => fallback
  );
  return [lang, setStoredLanguage];
}

export function getThemeSnapshot() {
  try {
    const saved = localStorage.getItem(THEME_STORAGE_KEY);
    if (saved === "dark" || saved === "light") return saved;
  } catch {}
  return "light";
}

export function setStoredTheme(nextTheme) {
  const resolved = nextTheme === "dark" ? "dark" : "light";
  try {
    localStorage.setItem(THEME_STORAGE_KEY, resolved);
  } catch {}
  if (typeof document !== "undefined") {
    document.documentElement.classList.toggle("dark", resolved === "dark");
  }
  if (typeof window !== "undefined") {
    window.dispatchEvent(new Event(THEME_EVENT));
  }
  return resolved;
}

export function useDawaTheme() {
  const theme = useSyncExternalStore(
    subscribeTheme,
    getThemeSnapshot,
    () => "light"
  );
  return [theme, setStoredTheme];
}

let cachedRemindersRaw = null;
let cachedRemindersParsed = [];

function getRemindersSnapshot() {
  try {
    const raw = localStorage.getItem(REMINDERS_STORAGE_KEY) || "[]";
    if (raw === cachedRemindersRaw) {
      return cachedRemindersParsed;
    }
    const parsed = JSON.parse(raw);
    cachedRemindersRaw = raw;
    cachedRemindersParsed = Array.isArray(parsed) ? parsed : [];
    return cachedRemindersParsed;
  } catch {
    return cachedRemindersParsed;
  }
}

const EMPTY_REMINDERS = [];

export function saveStoredReminders(reminders) {
  const safeList = Array.isArray(reminders) ? reminders : [];
  try {
    const serialized = JSON.stringify(safeList);
    cachedRemindersRaw = serialized;
    cachedRemindersParsed = safeList;
    localStorage.setItem(REMINDERS_STORAGE_KEY, serialized);
  } catch {}
  if (typeof window !== "undefined") {
    window.dispatchEvent(new Event(REMINDERS_EVENT));
  }
  return safeList;
}

export function addQuickMedicineReminder({
  medicineName,
  dosage = "1 Tablet",
  timeSlot = "morning",
  mealTiming = "after_meal",
  customTime = "08:00",
}) {
  const cleanName = String(medicineName || "").trim();
  if (!cleanName) return null;

  const existing = getRemindersSnapshot();
  const normalizedName = cleanName.toLowerCase();
  const alreadyExists = existing.some(
    (item) =>
      String(item.medicineName || "").trim().toLowerCase() === normalizedName &&
      item.timeSlot === timeSlot
  );

  if (alreadyExists) {
    return { added: false, duplicate: true, total: existing.length };
  }

  const newReminder = {
    id: `rem_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
    medicineName: cleanName,
    dosage: String(dosage || "1 Tablet").trim() || "1 Tablet",
    timeSlot: ["morning", "afternoon", "night"].includes(timeSlot)
      ? timeSlot
      : "morning",
    mealTiming: mealTiming === "before_meal" ? "before_meal" : "after_meal",
    customTime: /^\d{2}:\d{2}$/.test(String(customTime || ""))
      ? customTime
      : "08:00",
    active: true,
    takenDate: "",
    createdAt: new Date().toISOString(),
  };

  const next = [newReminder, ...existing];
  saveStoredReminders(next);
  return { added: true, reminder: newReminder, total: next.length };
}

export function useDawaReminders() {
  const reminders = useSyncExternalStore(
    subscribeReminders,
    getRemindersSnapshot,
    () => EMPTY_REMINDERS
  );
  return [reminders, saveStoredReminders];
}
