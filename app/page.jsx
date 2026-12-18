import Link from "next/link";
import {
  ArrowRight,
  BriefcaseMedical,
  CalendarClock,
  Camera,
  CheckCircle2,
  FileSearch,
  ShieldCheck,
  Sparkles,
} from "lucide-react";
import Navbar from "@/components/Navbar";
import DisclaimerBanner from "@/components/DisclaimerBanner";

const STEPS = [
  {
    number: "01",
    title: "Snap Any Medicine Strip",
    description:
      "Photograph the front or foil back of a blister strip, even if the outer box was thrown away.",
    icon: Camera,
  },
  {
    number: "02",
    title: "AI Reads & Verifies",
    description:
      "Gemini Vision extracts active ingredients, batch code, expiry status, and packaging clarity cues.",
    icon: Sparkles,
  },
  {
    number: "03",
    title: "Save to Family Cabinet",
    description:
      "Track household stock, assign family members, and spot expiring medicines before anyone takes them.",
    icon: BriefcaseMedical,
  },
];

const FEATURES = [
  {
    title: "Instant Strip Identification",
    description:
      "Reads brand names, generic salts, and dosage strengths from curved foil blister packs in seconds.",
    icon: FileSearch,
  },
  {
    title: "Expiry & Batch Guardrails",
    description:
      "Highlights valid, expiring-soon, and expired stamps clearly so elderly parents never have to squint.",
    icon: CalendarClock,
  },
  {
    title: "Family Health Cabinet",
    description:
      "Keep one organized inventory for parents, kids, and first-aid kits with private per-household access.",
    icon: ShieldCheck,
  },
];

export default function LandingPage() {
  return (
    <div className="min-h-screen flex flex-col bg-[#F9F8F5] dark:bg-[#071A16]">
      <Navbar />

      <main className="flex-1">
        {/* Hero */}
        <section className="relative overflow-hidden border-b border-[#E2E8F0] bg-gradient-to-b from-white via-[#EAF5F2]/50 to-[#F9F8F5] dark:border-[#163830] dark:from-[#0D2620] dark:via-[#0B4B3E]/25 dark:to-[#071A16]">
          <div className="mx-auto grid max-w-5xl items-center gap-10 px-4 py-14 sm:px-6 lg:grid-cols-12 lg:py-20">
            <div className="lg:col-span-7">
              <DisclaimerBanner compact className="mb-5" />

              <h1 className="font-editorial text-4xl font-bold tracking-tight text-[#0F2922] dark:text-white sm:text-5xl">
                Verify any medicine strip in{" "}
                <span className="text-[#0B4B3E] dark:text-[#10B981]">10 seconds</span> with AI.
              </h1>

              <p className="mt-5 max-w-2xl text-lg leading-relaxed text-slate-600 dark:text-slate-300">
                DawaCheck helps families photograph medicine strips to read
                active ingredients, check expiry dates, inspect packaging cues,
                and track home medicines in one organized{" "}
                <span className="font-semibold text-slate-800 dark:text-slate-100">
                  Family Health Cabinet
                </span>
                .
              </p>

              <div className="mt-8 flex flex-wrap items-center gap-3.5">
                <Link
                  href="/register"
                  className="inline-flex items-center gap-2 rounded-xl bg-teal-600 px-6 py-3 text-sm font-semibold text-white shadow-sm transition-colors hover:bg-teal-700"
                >
                  <span>Start Free Verification</span>
                  <ArrowRight className="h-4 w-4" />
                </Link>
                <Link
                  href="/login"
                  className="inline-flex items-center gap-2 rounded-xl border border-slate-300 bg-white px-6 py-3 text-sm font-semibold text-slate-700 transition-colors hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800"
                >
                  <span>Sign In to Cabinet</span>
                </Link>
              </div>

              <div className="mt-7 flex flex-wrap items-center gap-x-6 gap-y-2 text-xs font-medium text-slate-500">
                <span className="inline-flex items-center gap-1.5">
                  <CheckCircle2 className="h-4 w-4 text-teal-600" />
                  Expiry &amp; batch extraction
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <CheckCircle2 className="h-4 w-4 text-teal-600" />
                  English &amp; Urdu friendly
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <CheckCircle2 className="h-4 w-4 text-teal-600" />
                  Private family cabinet
                </span>
              </div>
            </div>

            {/* Preview Card */}
            <div className="lg:col-span-5">
              <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-lg shadow-slate-200/60 dark:border-slate-800 dark:bg-slate-900 dark:shadow-none">
                <div className="flex items-center justify-between border-b border-slate-100 pb-3.5 dark:border-slate-800">
                  <div>
                    <p className="text-xs font-semibold uppercase tracking-wider text-teal-700 dark:text-teal-400">
                      Sample Verification
                    </p>
                    <h2 className="text-lg font-bold text-slate-900 dark:text-white">
                      Panadol Extra 500mg
                    </h2>
                  </div>
                  <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-50 px-3 py-1 text-xs font-semibold text-emerald-700 ring-1 ring-emerald-200 dark:bg-emerald-950 dark:text-emerald-300 dark:ring-emerald-800">
                    <span className="h-1.5 w-1.5 rounded-full bg-emerald-500" />
                    Valid Expiry
                  </span>
                </div>

                <dl className="mt-4 grid grid-cols-2 gap-3 text-sm">
                  <div className="rounded-xl bg-slate-50 p-3 dark:bg-slate-950">
                    <dt className="text-xs text-slate-500 dark:text-slate-400">Active Salt</dt>
                    <dd className="mt-0.5 font-semibold text-slate-900 dark:text-white">
                      Paracetamol + Caffeine
                    </dd>
                  </div>
                  <div className="rounded-xl bg-slate-50 p-3 dark:bg-slate-950">
                    <dt className="text-xs text-slate-500 dark:text-slate-400">Expiry Date</dt>
                    <dd className="mt-0.5 font-mono font-semibold text-slate-900 dark:text-white">
                      2027-08
                    </dd>
                  </div>
                  <div className="rounded-xl bg-slate-50 p-3 dark:bg-slate-950">
                    <dt className="text-xs text-slate-500 dark:text-slate-400">Batch Code</dt>
                    <dd className="mt-0.5 font-mono font-semibold text-slate-900 dark:text-white">
                      BN-8421K
                    </dd>
                  </div>
                  <div className="rounded-xl bg-slate-50 p-3 dark:bg-slate-950">
                    <dt className="text-xs text-slate-500 dark:text-slate-400">Packaging Cue</dt>
                    <dd className="mt-0.5 font-semibold text-teal-700 dark:text-teal-400">
                      Print Consistent
                    </dd>
                  </div>
                </dl>

                <div className="mt-4 rounded-xl border border-slate-100 bg-teal-50/50 p-3 text-xs leading-relaxed text-slate-700 dark:border-slate-800 dark:bg-teal-950/30 dark:text-slate-300">
                  Commonly referenced for mild-to-moderate pain and fever relief.
                  Saved to <span className="font-semibold">Parents First-Aid</span>.
                </div>

                <p className="mt-3 text-[11px] font-medium text-amber-800 dark:text-amber-300">
                  For informational reference only; not medical advice.
                </p>
              </div>
            </div>
          </div>
        </section>

        {/* How It Works */}
        <section id="how-it-works" className="mx-auto max-w-6xl px-4 py-14 sm:px-6">
          <div className="max-w-2xl">
            <p className="text-xs font-bold uppercase tracking-widest text-teal-700 dark:text-teal-400">
              How DawaCheck Works
            </p>
            <h2 className="mt-2 text-2xl font-bold tracking-tight text-slate-900 dark:text-white sm:text-3xl">
              From loose blister strip to peace of mind in three steps
            </h2>
          </div>

          <div className="mt-8 grid gap-6 md:grid-cols-3">
            {STEPS.map(({ number, title, description, icon: Icon }) => (
              <div
                key={number}
                className="rounded-2xl border border-slate-200 bg-white p-6 shadow-xs dark:border-slate-800 dark:bg-slate-900"
              >
                <div className="flex items-center justify-between">
                  <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-teal-50 text-teal-700 dark:bg-teal-950 dark:text-teal-300">
                    <Icon className="h-5 w-5" />
                  </div>
                  <span className="font-mono text-sm font-bold text-slate-300 dark:text-slate-600">
                    {number}
                  </span>
                </div>
                <h3 className="mt-4 text-lg font-bold text-slate-900 dark:text-white">{title}</h3>
                <p className="mt-2 text-sm leading-relaxed text-slate-600 dark:text-slate-400">
                  {description}
                </p>
              </div>
            ))}
          </div>
        </section>

        {/* Features */}
        <section
          id="features"
          className="border-y border-slate-200 bg-white py-14 dark:border-slate-800 dark:bg-slate-900"
        >
          <div className="mx-auto max-w-6xl px-4 sm:px-6">
            <div className="grid gap-8 md:grid-cols-3">
              {FEATURES.map(({ title, description, icon: Icon }) => (
                <div key={title} className="flex flex-col">
                  <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-[#062825] text-teal-300 dark:bg-teal-500 dark:text-slate-950">
                    <Icon className="h-5 w-5" />
                  </div>
                  <h3 className="mt-4 text-lg font-bold text-slate-900 dark:text-white">{title}</h3>
                  <p className="mt-2 text-sm leading-relaxed text-slate-600 dark:text-slate-400">
                    {description}
                  </p>
                </div>
              ))}
            </div>
          </div>
        </section>

        {/* Safety & Disclaimer */}
        <section id="safety" className="mx-auto max-w-6xl px-4 py-12 sm:px-6">
          <DisclaimerBanner />
        </section>
      </main>

      <footer className="border-t border-slate-200 bg-white py-6 dark:border-slate-800 dark:bg-slate-900">
        <div className="mx-auto flex max-w-6xl flex-col items-start justify-between gap-3 px-4 text-xs text-slate-500 dark:text-slate-400 sm:flex-row sm:items-center sm:px-6">
          <p>
            DawaCheck — Built by Eisha Fatima (SAP ID: 70177780)
          </p>
          <p className="font-medium text-slate-600 dark:text-slate-300">
            For informational reference only; not medical advice.
          </p>
        </div>
      </footer>
    </div>
  );
}
