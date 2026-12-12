import { BriefcaseMedical } from "lucide-react";
import ProtectedView from "@/components/ProtectedView";

export const metadata = {
  title: "Family Health Cabinet — DawaCheck",
};

export default function CabinetPage() {
  return (
    <ProtectedView
      title="Family Health Cabinet"
      subtitle="Track home medicines, quantities, and upcoming expiry alerts."
      loginRedirect="/login?next=/cabinet"
    >
      <div className="rounded-2xl border border-slate-200 bg-white p-10 text-center">
        <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-teal-50 text-teal-700">
          <BriefcaseMedical className="h-6 w-6" />
        </div>
        <h2 className="mt-4 text-lg font-bold text-slate-900">
          Your Family Health Cabinet is empty
        </h2>
        <p className="mx-auto mt-2 max-w-md text-sm text-slate-600">
          Save scanned medicines here to keep track of expiry dates and
          household stock.
        </p>
      </div>
    </ProtectedView>
  );
}
