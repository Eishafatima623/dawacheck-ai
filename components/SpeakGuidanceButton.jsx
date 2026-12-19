"use client";

import { useEffect, useState } from "react";
import { Square, Volume2 } from "lucide-react";

function pickVoice(voices, preferredLangPrefix) {
  if (!Array.isArray(voices) || voices.length === 0) return null;
  const lowerPrefix = preferredLangPrefix.toLowerCase();
  const exact = voices.find((v) => v.lang?.toLowerCase() === lowerPrefix);
  if (exact) return exact;
  const baseLang = lowerPrefix.split("-")[0];
  return (
    voices.find((v) => v.lang?.toLowerCase().startsWith(baseLang)) || null
  );
}

function buildEnglishScript(scan) {
  const parts = [`Medicine: ${scan.medicineName || "Unknown medicine"}.`];
  if (scan.genericFormula) {
    parts.push(`Active ingredient: ${scan.genericFormula}.`);
  }
  if (scan.expiryDate && scan.expiryDate !== "Unreadable") {
    parts.push(`Expiry date: ${scan.expiryDate}.`);
  }
  if (scan.usesEnglish) {
    parts.push(`Common uses: ${scan.usesEnglish}.`);
  }
  if (scan.dosageGuidanceEnglish) {
    parts.push(`Dosage guidance: ${scan.dosageGuidanceEnglish}.`);
  }
  if (Array.isArray(scan.warningsEnglish) && scan.warningsEnglish.length > 0) {
    parts.push(`Warnings: ${scan.warningsEnglish.join(". ")}.`);
  }
  parts.push("For informational reference only; not medical advice.");
  return parts.join(" ");
}

function buildUrduScript(scan) {
  const parts = [`دوا کا نام: ${scan.medicineName || "نامعلوم دوا"}۔`];
  if (scan.genericFormula) {
    parts.push(`فعال فارمولا: ${scan.genericFormula}۔`);
  }
  if (scan.usesUrdu) {
    parts.push(`عام استعمال: ${scan.usesUrdu}۔`);
  }
  if (scan.dosageGuidanceUrdu) {
    parts.push(`خوراک کی رہنمائی: ${scan.dosageGuidanceUrdu}۔`);
  }
  if (Array.isArray(scan.warningsUrdu) && scan.warningsUrdu.length > 0) {
    parts.push(`اہم احتیاطی تدابیر: ${scan.warningsUrdu.join("۔ ")}۔`);
  }
  parts.push("یہ معلومات صرف رہنمائی کے لیے ہیں، طبی مشورے کا متبادل نہیں۔");
  return parts.join(" ");
}

export default function SpeakGuidanceButton({ scan }) {
  const [activeLang, setActiveLang] = useState(null); // "en" | "ur" | null
  const [voices, setVoices] = useState([]);
  const [supported] = useState(
    () => typeof window !== "undefined" && "speechSynthesis" in window
  );

  useEffect(() => {
    if (!supported) return;

    const updateVoices = () => {
      const list = window.speechSynthesis.getVoices();
      if (Array.isArray(list) && list.length > 0) {
        setVoices(list);
      }
    };

    updateVoices();
    window.speechSynthesis.addEventListener?.("voiceschanged", updateVoices);

    return () => {
      window.speechSynthesis.removeEventListener?.(
        "voiceschanged",
        updateVoices
      );
      window.speechSynthesis.cancel();
    };
  }, [supported]);

  function stopSpeaking() {
    if (supported) {
      window.speechSynthesis.cancel();
    }
    setActiveLang(null);
  }

  function handleSpeak(lang) {
    if (!supported || !scan) return;

    if (activeLang === lang) {
      stopSpeaking();
      return;
    }

    window.speechSynthesis.cancel();

    const text =
      lang === "ur" ? buildUrduScript(scan) : buildEnglishScript(scan);
    const utterance = new SpeechSynthesisUtterance(text);
    const targetLang = lang === "ur" ? "ur-PK" : "en-US";
    utterance.lang = targetLang;
    utterance.rate = lang === "ur" ? 0.95 : 1;

    const matchedVoice = pickVoice(voices, targetLang);
    if (matchedVoice) {
      utterance.voice = matchedVoice;
    }

    utterance.onend = () => setActiveLang(null);
    utterance.onerror = () => setActiveLang(null);

    setActiveLang(lang);
    window.speechSynthesis.speak(utterance);
  }

  if (!supported) {
    return (
      <span className="text-[11px] text-slate-400">
        Voice playback unavailable on this browser
      </span>
    );
  }

  return (
    <div dir="ltr" className="flex flex-wrap items-center gap-2">
      <button
        type="button"
        dir="ltr"
        lang="en"
        onClick={() => handleSpeak("en")}
        className={`inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-full px-3 py-1.5 text-xs font-bold transition-colors ${
          activeLang === "en"
            ? "bg-[#0B4B3E] text-white"
            : "border border-[#E2E8F0] bg-white text-[#0F2922] hover:bg-[#EAF5F2] dark:border-[#163830] dark:bg-[#071A16] dark:text-emerald-100"
        }`}
      >
        {activeLang === "en" ? (
          <>
            <Square className="h-3.5 w-3.5 shrink-0 fill-current" />
            <span>Stop English</span>
          </>
        ) : (
          <>
            <Volume2 className="h-3.5 w-3.5 shrink-0 text-[#047857] dark:text-[#10B981]" />
            <span>Listen (English)</span>
          </>
        )}
      </button>

      <button
        type="button"
        dir="rtl"
        lang="ur"
        onClick={() => handleSpeak("ur")}
        className={`inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-full px-3 py-1.5 text-xs font-bold transition-colors ${
          activeLang === "ur"
            ? "bg-[#0B4B3E] text-white"
            : "border border-[#E2E8F0] bg-[#EAF5F2] text-[#063B30] hover:bg-emerald-100 dark:border-[#163830] dark:bg-[#0F332B] dark:text-emerald-200"
        }`}
      >
        {activeLang === "ur" ? (
          <>
            <Square className="h-3.5 w-3.5 shrink-0 fill-current" />
            <span>روکیں</span>
          </>
        ) : (
          <>
            <Volume2 className="h-3.5 w-3.5 shrink-0 text-[#047857] dark:text-[#10B981]" />
            <span>اردو میں سنیں</span>
          </>
        )}
      </button>
    </div>
  );
}
