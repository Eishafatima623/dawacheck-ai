"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import {
  AlarmClock,
  Bell,
  BellRing,
  CheckCircle2,
  Clock,
  PauseCircle,
  PlayCircle,
  Plus,
  Trash2,
  Utensils,
  Volume2,
  VolumeX,
} from "lucide-react";
import {
  addQuickMedicineReminder,
  useDawaLanguage,
  useDawaReminders,
} from "@/lib/preferences";

const SLOT_CONFIG = [
  { id: "morning", en: "Morning", ur: "صبح", defaultTime: "08:00" },
  { id: "afternoon", en: "Afternoon", ur: "دوپہر", defaultTime: "14:00" },
  { id: "night", en: "Night", ur: "رات", defaultTime: "21:00" },
];

const MEAL_CONFIG = [
  { id: "before_meal", en: "Before Meal", ur: "کھانے سے پہلے" },
  { id: "after_meal", en: "After Meal", ur: "کھانے کے بعد" },
];

function getTodayIso() {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, "0");
  const d = String(now.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

function getCurrentHhMm() {
  const now = new Date();
  const h = String(now.getHours()).padStart(2, "0");
  const m = String(now.getMinutes()).padStart(2, "0");
  return `${h}:${m}`;
}

function playDueChime() {
  if (typeof window === "undefined") return;
  try {
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    const notes = [587.33, 880];
    notes.forEach((freq, idx) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = "sine";
      osc.frequency.value = freq;
      const start = ctx.currentTime + idx * 0.16;
      gain.gain.setValueAtTime(0.001, start);
      gain.gain.exponentialRampToValueAtTime(0.14, start + 0.03);
      gain.gain.exponentialRampToValueAtTime(0.001, start + 0.28);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(start);
      osc.stop(start + 0.3);
    });
  } catch {
    // Audio playback may be blocked until user interaction
  }
}

export default function MedicineReminder({
  activeLanguage = null,
  prefillMedicine = null,
}) {
  const [storedLang] = useDawaLanguage("en");
  const lang = activeLanguage === "ur" || activeLanguage === "en" ? activeLanguage : storedLang;
  const isUrdu = lang === "ur";

  const [reminders, saveReminders] = useDawaReminders();

  const [medicineName, setMedicineName] = useState(prefillMedicine || "");
  const [dosage, setDosage] = useState("1 Tablet");
  const [timeSlot, setTimeSlot] = useState("morning");
  const [mealTiming, setMealTiming] = useState("after_meal");
  const [customTime, setCustomTime] = useState("08:00");
  const [formFeedback, setFormFeedback] = useState("");

  const [soundEnabled, setSoundEnabled] = useState(true);
  const [notificationPermission, setNotificationPermission] = useState(() =>
    typeof window !== "undefined" && "Notification" in window
      ? Notification.permission
      : "unsupported"
  );
  const [clockState, setClockState] = useState(() => ({
    hhMm: getCurrentHhMm(),
    today: getTodayIso(),
  }));
  const alertedMinuteRef = useRef("");

  useEffect(() => {
    const tick = () => {
      setClockState({
        hhMm: getCurrentHhMm(),
        today: getTodayIso(),
      });
    };
    const interval = setInterval(tick, 15000);
    return () => clearInterval(interval);
  }, []);

  const dueReminders = useMemo(() => {
    return reminders.filter(
      (rem) =>
        rem.active &&
        rem.takenDate !== clockState.today &&
        rem.customTime === clockState.hhMm
    );
  }, [reminders, clockState]);

  useEffect(() => {
    if (dueReminders.length === 0) return;
    const key = `${clockState.today}_${clockState.hhMm}_${dueReminders
      .map((r) => r.id)
      .join(",")}`;
    if (alertedMinuteRef.current === key) return;
    alertedMinuteRef.current = key;

    if (soundEnabled) {
      playDueChime();
    }

    if (
      typeof window !== "undefined" &&
      "Notification" in window &&
      Notification.permission === "granted"
    ) {
      try {
        const names = dueReminders.map((r) => `${r.medicineName} (${r.dosage})`).join(", ");
        new Notification("DawaCheck Medicine Reminder", {
          body: `Time to take: ${names}`,
        });
      } catch {
        // Ignore browser notification exceptions
      }
    }
  }, [dueReminders, clockState, soundEnabled]);

  function handleSlotSelect(nextSlotId) {
    setTimeSlot(nextSlotId);
    const matched = SLOT_CONFIG.find((s) => s.id === nextSlotId);
    if (matched) {
      setCustomTime(matched.defaultTime);
    }
  }

  function handleCreateReminder(event) {
    event.preventDefault();
    const cleanName = medicineName.trim();
    if (cleanName.length < 2) {
      setFormFeedback(
        isUrdu
          ? "براہ کرم دوا کا نام کم از کم 2 حروف میں درج کریں۔"
          : "Please enter a medicine name (at least 2 characters)."
      );
      return;
    }

    const res = addQuickMedicineReminder({
      medicineName: cleanName,
      dosage: dosage.trim() || "1 Tablet",
      timeSlot,
      mealTiming,
      customTime,
    });

    if (res?.duplicate) {
      setFormFeedback(
        isUrdu
          ? "اس دوا اور وقت کی یاددہانی پہلے سے موجود ہے۔"
          : "A reminder for this medicine and time slot already exists."
      );
      return;
    }

    setMedicineName("");
    setDosage("1 Tablet");
    setFormFeedback(
      isUrdu
        ? `"${cleanName}" کی یاددہانی شامل کر دی گئی۔`
        : `Reminder scheduled for "${cleanName}" at ${customTime}.`
    );
  }

  function handleToggleActive(id) {
    saveReminders(
      reminders.map((rem) =>
        rem.id === id ? { ...rem, active: !rem.active } : rem
      )
    );
  }

  function handleToggleTakenToday(id) {
    const today = getTodayIso();
    saveReminders(
      reminders.map((rem) =>
        rem.id === id
          ? { ...rem, takenDate: rem.takenDate === today ? "" : today }
          : rem
      )
    );
  }

  function handleDelete(id) {
    saveReminders(reminders.filter((rem) => rem.id !== id));
  }

  async function handleEnableNotifications() {
    if (typeof window === "undefined" || !("Notification" in window)) {
      setNotificationPermission("unsupported");
      return;
    }
    const result = await Notification.requestPermission();
    setNotificationPermission(result);
  }

  const takenCount = reminders.filter((r) => r.takenDate === clockState.today).length;
  const activeCount = reminders.filter((r) => r.active).length;

  return (
    <div dir={isUrdu ? "rtl" : undefined} className="space-y-5">
      {/* Due Dose In-App Alert Banner */}
      {dueReminders.length > 0 && (
        <div
          role="alert"
          className="rounded-2xl border-2 border-amber-400 bg-amber-50 p-4 shadow-sm dark:border-amber-600 dark:bg-amber-950/60"
        >
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex items-start gap-3">
              <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-amber-500 text-white animate-pulse">
                <BellRing className="h-5 w-5" />
              </div>
              <div>
                <h3 className="text-sm font-bold text-amber-950 dark:text-amber-100">
                  {isUrdu
                    ? "دوا لینے کا وقت ہو گیا ہے!"
                    : `Scheduled Dose Due Now (${clockState.hhMm})`}
                </h3>
                <p className="mt-0.5 text-xs leading-relaxed text-amber-900 dark:text-amber-200">
                  {dueReminders
                    .map((r) => `${r.medicineName} — ${r.dosage}`)
                    .join(" • ")}
                </p>
              </div>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={playDueChime}
                className="inline-flex items-center gap-1.5 rounded-xl border border-amber-300 bg-white px-3 py-1.5 text-xs font-semibold text-amber-900 hover:bg-amber-100 dark:border-amber-700 dark:bg-slate-900 dark:text-amber-200"
              >
                <Volume2 className="h-3.5 w-3.5" />
                <span>{isUrdu ? "گھنٹی بجائیں" : "Play Chime"}</span>
              </button>
              {dueReminders.map((r) => (
                <button
                  key={r.id}
                  type="button"
                  onClick={() => handleToggleTakenToday(r.id)}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-emerald-700"
                >
                  <CheckCircle2 className="h-3.5 w-3.5" />
                  <span>
                    {isUrdu ? `${r.medicineName} لے لی` : `Mark ${r.medicineName} Taken`}
                  </span>
                </button>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* Top Bento Summary & Controls */}
      <div className="grid gap-4 md:grid-cols-3">
        <div className="card-apothecary rounded-2xl border border-[#E2E8F0] bg-white p-4 dark:border-[#163830] dark:bg-[#0D2620]">
          <p className="text-xs font-bold uppercase tracking-wider text-[#047857] dark:text-emerald-400">
            {isUrdu ? "فعال یاددہانیاں" : "Active Schedules"}
          </p>
          <p className="mt-1.5 font-mono text-2xl font-extrabold text-[#0B4B3E] dark:text-white">
            {activeCount} / {reminders.length}
          </p>
          <p className="mt-0.5 text-xs text-[#475E57] dark:text-emerald-200/75">
            {isUrdu
              ? `آج مکمل خوراکیں: ${takenCount}`
              : `${takenCount} marked taken today`}
          </p>
        </div>

        <div className="card-apothecary md:col-span-2 flex flex-col justify-between gap-3 rounded-2xl border border-[#E2E8F0] bg-white p-4 dark:border-[#163830] dark:bg-[#0D2620] sm:flex-row sm:items-center">
          <div className="flex items-start gap-3">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#EAF5F2] text-[#0B4B3E] dark:bg-[#0F332B] dark:text-[#10B981]">
              <AlarmClock className="h-5 w-5" />
            </div>
            <div>
              <h2 className="font-editorial text-sm font-bold text-[#0F2922] dark:text-white">
                {isUrdu
                  ? "براؤزر الرٹس اور آڈیو گھنٹی"
                  : "Browser Notifications & Audio Chime"}
              </h2>
              <p className="mt-0.5 text-xs leading-relaxed text-[#475E57] dark:text-emerald-200/75">
                {isUrdu
                  ? "جب خوراک کا مقررہ وقت آئے تو ایپ اور براؤزر الرٹ حاصل کریں۔"
                  : "Receive an in-app banner, optional Web Audio chime, and browser popup at dose time."}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => setSoundEnabled((prev) => !prev)}
              className={`inline-flex items-center gap-1.5 rounded-xl border px-3 py-2 text-xs font-semibold transition-colors ${
                soundEnabled
                  ? "border-teal-300 bg-teal-50 text-teal-800 dark:border-teal-700 dark:bg-teal-950 dark:text-teal-200"
                  : "border-slate-300 bg-slate-100 text-slate-700 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300"
              }`}
            >
              {soundEnabled ? (
                <Volume2 className="h-3.5 w-3.5" />
              ) : (
                <VolumeX className="h-3.5 w-3.5" />
              )}
              <span>
                {soundEnabled
                  ? isUrdu
                    ? "آواز آن"
                    : "Chime On"
                  : isUrdu
                    ? "آواز بند"
                    : "Muted"}
              </span>
            </button>

            <button
              type="button"
              onClick={playDueChime}
              className="inline-flex items-center gap-1.5 rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
            >
              <Bell className="h-3.5 w-3.5 text-teal-600 dark:text-teal-400" />
              <span>{isUrdu ? "ٹیسٹ" : "Test Chime"}</span>
            </button>

            {notificationPermission !== "unsupported" && (
              <button
                type="button"
                onClick={handleEnableNotifications}
                disabled={notificationPermission === "granted"}
                className={`inline-flex items-center gap-1.5 rounded-xl px-3 py-2 text-xs font-semibold transition-colors ${
                  notificationPermission === "granted"
                    ? "bg-emerald-600 text-white"
                    : "bg-[#062825] text-white hover:bg-teal-900 dark:bg-teal-600 dark:hover:bg-teal-500"
                }`}
              >
                <BellRing className="h-3.5 w-3.5" />
                <span>
                  {notificationPermission === "granted"
                    ? isUrdu
                      ? "الرٹس فعال"
                      : "Alerts Enabled"
                    : isUrdu
                      ? "نوٹیفکیشن آن کریں"
                      : "Enable Alerts"}
                </span>
              </button>
            )}
          </div>
        </div>
      </div>

      {/* Create Reminder Form */}
      <form
        onSubmit={handleCreateReminder}
        className="card-apothecary rounded-2xl border border-[#E2E8F0] bg-white p-5 dark:border-[#163830] dark:bg-[#0D2620]"
      >
        <div className="mb-4 flex items-center justify-between gap-2">
          <h3 className="font-editorial text-base font-bold text-[#0F2922] dark:text-white">
            {isUrdu ? "نئی دوا کی یاددہانی شامل کریں" : "Add Medicine Reminder"}
          </h3>
          <span className="text-xs font-mono text-slate-500 dark:text-slate-400">
            {clockState.hhMm}
          </span>
        </div>

        <div className="grid gap-3.5 sm:grid-cols-2 lg:grid-cols-5">
          <div className="lg:col-span-2">
            <label
              htmlFor="rem-med-name"
              className="mb-1 block text-xs font-semibold text-slate-700 dark:text-slate-300"
            >
              {isUrdu ? "دوا کا نام" : "Medicine Name"}
            </label>
            <input
              id="rem-med-name"
              type="text"
              value={medicineName}
              onChange={(e) => setMedicineName(e.target.value)}
              placeholder={isUrdu ? "مثلاً Panadol 500mg" : "e.g., Diabetrol 500mg"}
              className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:border-teal-600 focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-white"
            />
          </div>

          <div>
            <label
              htmlFor="rem-dosage"
              className="mb-1 block text-xs font-semibold text-slate-700 dark:text-slate-300"
            >
              {isUrdu ? "خوراک (Dosage)" : "Dosage"}
            </label>
            <input
              id="rem-dosage"
              type="text"
              value={dosage}
              onChange={(e) => setDosage(e.target.value)}
              placeholder="1 Tablet / 500mg"
              className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:border-teal-600 focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-white"
            />
          </div>

          <div>
            <label
              htmlFor="rem-time"
              className="mb-1 block text-xs font-semibold text-slate-700 dark:text-slate-300"
            >
              {isUrdu ? "مقررہ وقت (HH:MM)" : "Custom Time (HH:MM)"}
            </label>
            <input
              id="rem-time"
              type="time"
              value={customTime}
              onChange={(e) => setCustomTime(e.target.value)}
              className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-teal-600 focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-white"
            />
          </div>

          <div className="flex items-end">
            <button
              type="submit"
              className="inline-flex w-full items-center justify-center gap-1.5 rounded-xl bg-teal-600 px-4 py-2.5 text-sm font-semibold text-white shadow-xs transition-colors hover:bg-teal-700"
            >
              <Plus className="h-4 w-4" />
              <span>{isUrdu ? "شامل کریں" : "Add Reminder"}</span>
            </button>
          </div>
        </div>

        <div className="mt-4 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-xs font-semibold text-slate-600 dark:text-slate-400">
              {isUrdu ? "وقت:" : "Time Slot:"}
            </span>
            {SLOT_CONFIG.map((slot) => (
              <button
                key={slot.id}
                type="button"
                onClick={() => handleSlotSelect(slot.id)}
                className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors ${
                  timeSlot === slot.id
                    ? "bg-teal-600 text-white"
                    : "bg-slate-100 text-slate-700 hover:bg-slate-200 dark:bg-slate-800 dark:text-slate-300 dark:hover:bg-slate-700"
                }`}
              >
                {slot.en} / {slot.ur}
              </button>
            ))}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <span className="text-xs font-semibold text-slate-600 dark:text-slate-400">
              {isUrdu ? "کھانے کی ترتیب:" : "Meal Timing:"}
            </span>
            {MEAL_CONFIG.map((meal) => (
              <button
                key={meal.id}
                type="button"
                onClick={() => setMealTiming(meal.id)}
                className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors ${
                  mealTiming === meal.id
                    ? "bg-[#062825] text-white dark:bg-teal-500 dark:text-slate-950"
                    : "bg-slate-100 text-slate-700 hover:bg-slate-200 dark:bg-slate-800 dark:text-slate-300 dark:hover:bg-slate-700"
                }`}
              >
                {meal.en} / {meal.ur}
              </button>
            ))}
          </div>
        </div>

        {formFeedback && (
          <p className="mt-3 text-xs font-semibold text-teal-700 dark:text-teal-400">
            {formFeedback}
          </p>
        )}
      </form>

      {/* Reminders List */}
      {reminders.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-slate-300 bg-white p-8 text-center dark:border-slate-700 dark:bg-slate-900">
          <AlarmClock className="mx-auto h-8 w-8 text-slate-400" />
          <p className="mt-2 text-sm font-semibold text-slate-800 dark:text-slate-200">
            {isUrdu
              ? "ابھی تک کوئی یاددہانی محفوظ نہیں کی گئی۔"
              : "No medicine reminders scheduled yet."}
          </p>
          <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
            {isUrdu
              ? "اوپر دیے گئے فارم سے یا دوا اسکین کر کے 1 کلک میں یاددہانی شامل کریں۔"
              : "Use the form above or tap Set Reminder directly on any scanned medicine result."}
          </p>
        </div>
      ) : (
        <div className="grid gap-3 sm:grid-cols-2">
          {reminders.map((rem) => {
            const slotMeta =
              SLOT_CONFIG.find((s) => s.id === rem.timeSlot) || SLOT_CONFIG[0];
            const mealMeta =
              MEAL_CONFIG.find((m) => m.id === rem.mealTiming) || MEAL_CONFIG[1];
            const isTakenToday = rem.takenDate === clockState.today;
            const isDueNow =
              rem.active && !isTakenToday && rem.customTime === clockState.hhMm;

            return (
              <div
                key={rem.id}
                className={`rounded-2xl border p-4 shadow-xs transition-colors ${
                  isDueNow
                    ? "border-amber-400 bg-amber-50/70 dark:border-amber-600 dark:bg-amber-950/30"
                    : rem.active
                      ? "border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900"
                      : "border-slate-200/70 bg-slate-100/70 opacity-75 dark:border-slate-800/70 dark:bg-slate-900/50"
                }`}
              >
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <h4 className="truncate text-base font-bold text-slate-900 dark:text-white">
                        {rem.medicineName}
                      </h4>
                      {isTakenToday && (
                        <span className="inline-flex items-center gap-1 rounded-full bg-emerald-100 px-2 py-0.5 text-[11px] font-bold text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300">
                          <CheckCircle2 className="h-3 w-3" />
                          {isUrdu ? "آج لے لی گئی" : "Taken Today"}
                        </span>
                      )}
                    </div>
                    <p className="mt-0.5 text-xs font-semibold text-teal-700 dark:text-teal-400">
                      {rem.dosage}
                    </p>
                  </div>

                  <span className="inline-flex shrink-0 items-center gap-1 rounded-xl bg-[#062825] px-2.5 py-1 font-mono text-xs font-bold text-white dark:bg-teal-600">
                    <Clock className="h-3 w-3" />
                    {rem.customTime}
                  </span>
                </div>

                <div className="mt-3 flex flex-wrap items-center gap-2 text-xs text-slate-600 dark:text-slate-300">
                  <span className="rounded-lg bg-slate-100 px-2.5 py-1 font-medium dark:bg-slate-800">
                    {slotMeta.en} / {slotMeta.ur}
                  </span>
                  <span className="inline-flex items-center gap-1 rounded-lg bg-slate-100 px-2.5 py-1 font-medium dark:bg-slate-800">
                    <Utensils className="h-3 w-3 text-teal-600 dark:text-teal-400" />
                    {mealMeta.en} / {mealMeta.ur}
                  </span>
                </div>

                <div className="mt-4 flex flex-wrap items-center gap-2 border-t border-slate-100 pt-3 dark:border-slate-800">
                  <button
                    type="button"
                    onClick={() => handleToggleTakenToday(rem.id)}
                    className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors ${
                      isTakenToday
                        ? "bg-emerald-600 text-white"
                        : "bg-teal-600 text-white hover:bg-teal-700"
                    }`}
                  >
                    <CheckCircle2 className="h-3.5 w-3.5" />
                    <span>
                      {isTakenToday
                        ? isUrdu
                          ? "مکمل شدہ"
                          : "Marked Taken"
                        : isUrdu
                          ? "آج لے لی"
                          : "Mark Taken Today"}
                    </span>
                  </button>

                  <button
                    type="button"
                    onClick={() => handleToggleActive(rem.id)}
                    className="inline-flex items-center gap-1 rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
                  >
                    {rem.active ? (
                      <>
                        <PauseCircle className="h-3.5 w-3.5 text-amber-600" />
                        <span>{isUrdu ? "روکیں" : "Pause"}</span>
                      </>
                    ) : (
                      <>
                        <PlayCircle className="h-3.5 w-3.5 text-emerald-600" />
                        <span>{isUrdu ? "چلائیں" : "Resume"}</span>
                      </>
                    )}
                  </button>

                  <button
                    type="button"
                    onClick={() => handleDelete(rem.id)}
                    aria-label={`Delete reminder for ${rem.medicineName}`}
                    className="ml-auto inline-flex items-center gap-1 rounded-lg border border-red-200 bg-red-50 px-2.5 py-1.5 text-xs font-semibold text-red-700 hover:bg-red-100 dark:border-red-900/60 dark:bg-red-950/40 dark:text-red-300"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                    <span>{isUrdu ? "حذف" : "Delete"}</span>
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
