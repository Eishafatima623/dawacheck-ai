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
    <div className="flex flex-wrap items-center gap-2">
      <button
        type="button"
        onClick={() => handleSpeak("en")}
        className={`inline-flex items-center gap-1.5 rounded-xl px-3 py-1.5 text-xs font-semibold transition-colors ${
          activeLang === "en"
            ? "bg-slate-900 text-white"
            : "border border-slate-200 bg-white text-slate-700 hover:bg-slate-100"
        }`}
      >
        {activeLang === "en" ? (
          <>
            <Square className="h-3.5 w-3.5 fill-current" />
            <span>Stop English</span>
          </>
        ) : (
          <>
            <Volume2 className="h-3.5 w-3.5 text-teal-600" />
            <span>Listen (English)</span>
          </>
        )}
      </button>

      <button
        type="button"
        dir="rtl"
        lang="ur"
        onClick={() => handleSpeak("ur")}
        className={`inline-flex items-center gap-1.5 rounded-xl px-3 py-1.5 text-xs font-semibold transition-colors ${
          activeLang === "ur"
            ? "bg-teal-700 text-white"
            : "border border-teal-200 bg-teal-50/70 text-teal-800 hover:bg-teal-100"
        }`}
      >
        {activeLang === "ur" ? (
          <>
            <Square className="h-3.5 w-3.5 fill-current" />
            <span>روکیں</span>
          </>
        ) : (
          <>
            <Volume2 className="h-3.5 w-3.5 text-teal-700" />
            <span>اردو میں سنیں</span>
          </>
        )}
      </button>
    </div>
  );
}
