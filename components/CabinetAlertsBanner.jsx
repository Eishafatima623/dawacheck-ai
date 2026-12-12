import Link from "next/link";
import { AlertTriangle, ArrowRight, PackageMinus, ShieldAlert } from "lucide-react";

export default function CabinetAlertsBanner({ alerts, showCabinetLink = false }) {
  if (!alerts) return null;

  const {
    expiredCount = 0,
    expiringSoonCount = 0,
    lowStockCount = 0,
    totalAlertItems = 0,
  } = alerts;

  if (expiredCount === 0 && expiringSoonCount === 0 && lowStockCount === 0) {
    return null;
  }

  return (
    <div
      role="status"
      className="flex flex-col gap-3 rounded-2xl border border-amber-200 bg-gradient-to-r from-amber-50 via-orange-50/60 to-red-50/40 p-4 shadow-xs sm:flex-row sm:items-center sm:justify-between"
    >
      <div className="flex items-start gap-3">
        <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-amber-100 text-amber-800">
          <AlertTriangle className="h-5 w-5" />
        </div>
        <div>
          <h2 className="text-sm font-bold text-slate-900">
            Cabinet Health Alerts ({totalAlertItems}{" "}
            {totalAlertItems === 1 ? "medicine needs" : "medicines need"} attention)
          </h2>
          <div className="mt-2 flex flex-wrap items-center gap-2">
            {expiredCount > 0 && (
              <span className="inline-flex items-center gap-1.5 rounded-full bg-red-100 px-2.5 py-1 text-xs font-semibold text-red-800 ring-1 ring-red-200">
                <ShieldAlert className="h-3.5 w-3.5" />
                {expiredCount} Expired
              </span>
            )}
            {expiringSoonCount > 0 && (
              <span className="inline-flex items-center gap-1.5 rounded-full bg-amber-100 px-2.5 py-1 text-xs font-semibold text-amber-900 ring-1 ring-amber-300">
                <AlertTriangle className="h-3.5 w-3.5" />
                {expiringSoonCount} Expiring Soon (≤30d)
              </span>
            )}
            {lowStockCount > 0 && (
              <span className="inline-flex items-center gap-1.5 rounded-full bg-orange-100 px-2.5 py-1 text-xs font-semibold text-orange-900 ring-1 ring-orange-200">
                <PackageMinus className="h-3.5 w-3.5" />
                {lowStockCount} Low Stock (≤2)
              </span>
            )}
          </div>
        </div>
      </div>

      {showCabinetLink && (
        <Link
          href="/cabinet"
          className="inline-flex shrink-0 items-center gap-1.5 self-start rounded-xl border border-amber-300 bg-white px-3.5 py-2 text-xs font-semibold text-amber-900 shadow-xs transition-colors hover:bg-amber-50 sm:self-center"
        >
          <span>Review Cabinet</span>
          <ArrowRight className="h-3.5 w-3.5" />
        </Link>
      )}
    </div>
  );
}
