import { ShieldAlert } from "lucide-react";

export default function DisclaimerBanner({ compact = false, className = "" }) {
  if (compact) {
    return (
      <div
        className={`inline-flex items-center gap-2 rounded-full border border-amber-200 bg-amber-50/90 px-3.5 py-1.5 text-xs font-medium text-amber-900 dark:border-amber-800/70 dark:bg-amber-950/50 dark:text-amber-200 ${className}`}
      >
        <ShieldAlert className="h-3.5 w-3.5 shrink-0 text-amber-600 dark:text-amber-400" />
        <span>For informational reference only; not medical advice.</span>
      </div>
    );
  }

  return (
    <div
      role="note"
      className={`flex items-start gap-3 rounded-xl border border-amber-200 bg-amber-50/80 px-4 py-3 text-sm text-amber-950 dark:border-amber-800/70 dark:bg-amber-950/50 dark:text-amber-100 ${className}`}
    >
      <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0 text-amber-600 dark:text-amber-400" />
      <p>
        <span className="font-semibold">Informational Reference Only:</span>{" "}
        For informational reference only; not medical advice. Always consult a
        licensed doctor or pharmacist before taking, stopping, or changing any
        medication.
      </p>
    </div>
  );
}
