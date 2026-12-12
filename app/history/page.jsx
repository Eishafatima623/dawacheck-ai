import { History } from "lucide-react";
import ProtectedView from "@/components/ProtectedView";

export const metadata = {
  title: "Scan History — DawaCheck",
};

export default function HistoryPage() {
  return (
    <ProtectedView
      title="Scan History"
      subtitle="Chronological log of your verified medicine strips."
      loginRedirect="/login?next=/history"
    >
      <div className="rounded-2xl border border-slate-200 bg-white p-10 text-center">
        <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-slate-100 text-slate-700">
          <History className="h-6 w-6" />
        </div>
        <h2 className="mt-4 text-lg font-bold text-slate-900">
          No scans recorded yet
        </h2>
        <p className="mx-auto mt-2 max-w-md text-sm text-slate-600">
          Verified strips from your account will appear here once you complete
          your first AI scan.
        </p>
      </div>
    </ProtectedView>
  );
}
