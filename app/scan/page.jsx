import { ScanLine } from "lucide-react";
import ProtectedView from "@/components/ProtectedView";

export const metadata = {
  title: "Scan Medicine Strip — DawaCheck",
};

export default function ScanPage() {
  return (
    <ProtectedView
      title="Scan Medicine Strip"
      subtitle="Upload or photograph a blister strip to extract active ingredients, expiry date, and packaging cues."
      loginRedirect="/login?next=/scan"
    >
      <div className="rounded-2xl border border-dashed border-slate-300 bg-white p-10 text-center">
        <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-teal-50 text-teal-700">
          <ScanLine className="h-6 w-6" />
        </div>
        <h2 className="mt-4 text-lg font-bold text-slate-900">
          AI Vision Scanner Ready for Milestone 2
        </h2>
        <p className="mx-auto mt-2 max-w-md text-sm text-slate-600">
          This protected route is authenticated and ready to connect with the
          Gemini Vision (`gemini-2.5-flash`) strip verification pipeline.
        </p>
      </div>
    </ProtectedView>
  );
}
