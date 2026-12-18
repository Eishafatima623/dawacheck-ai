import { ShieldAlert } from "lucide-react";

export default function DisclaimerBanner({ compact = false, className = "" }) {
  if (compact) {
    return (
      <div
        className={`inline-flex items-center gap-2 rounded-full border border-[#FCD34D] bg-[#FEF3C7] px-3.5 py-1.5 text-xs font-semibold text-[#78350F] dark:border-amber-700/70 dark:bg-amber-950/50 dark:text-amber-200 ${className}`}
      >
        <ShieldAlert className="h-3.5 w-3.5 shrink-0 text-[#D97706] dark:text-amber-400" />
        <span>For informational reference only; not medical advice.</span>
      </div>
    );
  }

  return (
    <div
      role="note"
      className={`flex items-start gap-3 rounded-2xl border border-[#FCD34D] bg-[#FEF3C7] px-4 py-3 text-sm text-[#78350F] dark:border-amber-700/70 dark:bg-amber-950/50 dark:text-amber-100 ${className}`}
    >
      <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0 text-[#D97706] dark:text-amber-400" />
      <p>
        <span className="font-bold">Informational Reference Only:</span>{" "}
        For informational reference only; not medical advice. Always consult a
        licensed doctor or pharmacist before taking, stopping, or changing any
        medication.
      </p>
    </div>
  );
}
