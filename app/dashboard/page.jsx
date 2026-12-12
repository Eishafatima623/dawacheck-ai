import Link from "next/link";
import {
  ArrowRight,
  BriefcaseMedical,
  History,
  ScanLine,
  Settings,
} from "lucide-react";
import ProtectedView from "@/components/ProtectedView";

export const metadata = {
  title: "Dashboard — DawaCheck",
};

const QUICK_ACTIONS = [
  {
    href: "/scan",
    title: "Scan Medicine Strip",
    description:
      "Capture or upload a strip photo to inspect active salt, expiry date, and packaging cues.",
    icon: ScanLine,
    cta: "Open Scanner",
  },
  {
    href: "/cabinet",
    title: "Family Health Cabinet",
    description:
      "Organize household medicines by family member and monitor upcoming expiry dates.",
    icon: BriefcaseMedical,
    cta: "View Cabinet",
  },
  {
    href: "/history",
    title: "Scan History",
    description:
      "Review past verification results, batch codes, and AI packaging notes.",
    icon: History,
    cta: "Browse History",
  },
  {
    href: "/settings",
    title: "Account & Language",
    description:
      "Configure preferred summary language (English or Urdu) and profile preferences.",
    icon: Settings,
    cta: "Manage Settings",
  },
];

export default function DashboardPage() {
  return (
    <ProtectedView
      title="Dashboard"
      subtitle="Welcome to your DawaCheck workspace."
      loginRedirect="/login?next=/dashboard"
    >
      {(session) => (
        <div className="space-y-6">
          <section className="rounded-2xl border border-teal-200/80 bg-gradient-to-r from-teal-600 to-emerald-600 p-6 text-white shadow-sm">
            <p className="text-xs font-semibold uppercase tracking-wider text-teal-100">
              Signed in as {session.email}
            </p>
            <h2 className="mt-1 text-2xl font-bold">
              Hello, {session.name || "User"}
            </h2>
            <p className="mt-2 max-w-2xl text-sm text-teal-50">
              Ready to verify a medicine strip or check your Family Health
              Cabinet? Start a new scan below.
            </p>
            <div className="mt-5">
              <Link
                href="/scan"
                className="inline-flex items-center gap-2 rounded-xl bg-white px-4 py-2.5 text-sm font-semibold text-teal-800 shadow-sm transition-colors hover:bg-teal-50"
              >
                <ScanLine className="h-4 w-4" />
                <span>Scan New Strip</span>
              </Link>
            </div>
          </section>

          <section className="grid gap-4 sm:grid-cols-2">
            {QUICK_ACTIONS.map(({ href, title, description, icon: Icon, cta }) => (
              <Link
                key={href}
                href={href}
                className="group rounded-2xl border border-slate-200 bg-white p-5 shadow-xs transition-all hover:border-teal-300 hover:shadow-sm"
              >
                <div className="flex items-center justify-between">
                  <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-teal-50 text-teal-700">
                    <Icon className="h-5 w-5" />
                  </div>
                  <ArrowRight className="h-4 w-4 text-slate-400 transition-transform group-hover:translate-x-0.5 group-hover:text-teal-700" />
                </div>
                <h3 className="mt-4 text-base font-bold text-slate-900">
                  {title}
                </h3>
                <p className="mt-1.5 text-sm text-slate-600">{description}</p>
                <span className="mt-4 inline-block text-xs font-semibold text-teal-700">
                  {cta} →
                </span>
              </Link>
            ))}
          </section>
        </div>
      )}
    </ProtectedView>
  );
}
