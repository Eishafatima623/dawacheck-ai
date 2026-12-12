import { Settings } from "lucide-react";
import ProtectedView from "@/components/ProtectedView";

export const metadata = {
  title: "Settings — DawaCheck",
};

export default function SettingsPage() {
  return (
    <ProtectedView
      title="Settings"
      subtitle="Manage your profile and preferred summary language."
      loginRedirect="/login?next=/settings"
    >
      {(session) => (
        <div className="max-w-xl rounded-2xl border border-slate-200 bg-white p-6 shadow-xs">
          <div className="flex items-center gap-3 border-b border-slate-100 pb-4">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-teal-50 text-teal-700">
              <Settings className="h-5 w-5" />
            </div>
            <div>
              <h2 className="text-base font-bold text-slate-900">
                Account Profile
              </h2>
              <p className="text-xs text-slate-500">
                Authenticated session settings
              </p>
            </div>
          </div>

          <dl className="mt-5 space-y-4 text-sm">
            <div>
              <dt className="text-xs font-medium uppercase tracking-wider text-slate-500">
                Full Name
              </dt>
              <dd className="mt-1 font-semibold text-slate-900">
                {session.name}
              </dd>
            </div>
            <div>
              <dt className="text-xs font-medium uppercase tracking-wider text-slate-500">
                Email Address
              </dt>
              <dd className="mt-1 font-semibold text-slate-900">
                {session.email}
              </dd>
            </div>
            <div>
              <dt className="text-xs font-medium uppercase tracking-wider text-slate-500">
                Preferred Language
              </dt>
              <dd className="mt-1 font-semibold text-slate-900">
                {session.preferredLanguage === "ur" ? "Urdu (ur)" : "English (en)"}
              </dd>
            </div>
          </dl>
        </div>
      )}
    </ProtectedView>
  );
}
