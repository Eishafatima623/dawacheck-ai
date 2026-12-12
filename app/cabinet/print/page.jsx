import Link from "next/link";
import { redirect } from "next/navigation";
import { Suspense } from "react";
import { ArrowLeft, ShieldCheck } from "lucide-react";
import PrintTriggerButton from "@/components/PrintTriggerButton";
import { getServerSession } from "@/lib/auth";
import { getCabinetItemFlags } from "@/lib/cabinetAlerts";
import { connectDB } from "@/lib/db";
import { getExpiryBadge } from "@/lib/scanFormatters";
import CabinetItem from "@/models/CabinetItem";

export const metadata = {
  title: "Doctor Visit Summary — DawaCheck",
};

async function DoctorSummaryContent({ searchParamsPromise }) {
  const session = await getServerSession();
  if (!session) {
    redirect("/login?next=/cabinet/print");
  }

  const resolvedParams = await searchParamsPromise;
  const rawMember = String(resolvedParams?.familyMember || "All").trim();
  const memberFilter = rawMember || "All";

  await connectDB();

  const allItems = await CabinetItem.find({ userId: session.userId })
    .sort({ createdAt: -1 })
    .lean();

  const filteredItems = allItems.filter((item) => {
    if (memberFilter.toLowerCase() === "all") return true;
    return (
      (item.familyMember || "Self").toLowerCase() === memberFilter.toLowerCase()
    );
  });

  const generatedAt = new Intl.DateTimeFormat("en-PK", {
    dateStyle: "long",
    timeStyle: "short",
  }).format(new Date());

  return (
    <div className="min-h-screen bg-slate-100 py-8 px-4 print:bg-white print:p-0">
      {/* Screen-only Action Toolbar */}
      <div className="mx-auto mb-6 flex max-w-4xl items-center justify-between gap-3 print:hidden">
        <Link
          href="/cabinet"
          className="inline-flex items-center gap-1.5 rounded-xl border border-slate-300 bg-white px-3.5 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-50"
        >
          <ArrowLeft className="h-4 w-4" />
          <span>Back to Family Cabinet</span>
        </Link>
        <PrintTriggerButton />
      </div>

      {/* Printable Sheet */}
      <article className="mx-auto max-w-4xl rounded-2xl border border-slate-200 bg-white p-6 shadow-sm sm:p-10 print:max-w-none print:rounded-none print:border-0 print:p-0 print:shadow-none">
        <header className="flex flex-col gap-4 border-b-2 border-slate-900 pb-5 sm:flex-row sm:items-start sm:justify-between">
          <div className="flex items-center gap-3">
            <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-teal-600 text-white print:border print:border-teal-700 print:bg-teal-700">
              <ShieldCheck className="h-6 w-6" />
            </div>
            <div>
              <h1 className="text-xl font-bold tracking-tight text-slate-900 sm:text-2xl">
                DawaCheck — Doctor Visit Medicine Summary
              </h1>
              <p className="text-xs text-slate-600">
                Household Medication &amp; Expiry Reference Sheet
              </p>
            </div>
          </div>

          <dl className="text-xs text-slate-700 sm:text-right">
            <div>
              <dt className="inline font-semibold text-slate-900">Account: </dt>
              <dd className="inline">
                {session.name} ({session.email})
              </dd>
            </div>
            <div className="mt-1">
              <dt className="inline font-semibold text-slate-900">
                Patient / Filter:{" "}
              </dt>
              <dd className="inline font-semibold text-teal-800">
                {memberFilter === "All" ? "All Family Members" : memberFilter}
              </dd>
            </div>
            <div className="mt-1">
              <dt className="inline font-semibold text-slate-900">
                Date Generated:{" "}
              </dt>
              <dd className="inline">{generatedAt}</dd>
            </div>
          </dl>
        </header>

        <section className="mt-6">
          {filteredItems.length === 0 ? (
            <div className="rounded-xl border border-slate-200 bg-slate-50 p-8 text-center text-sm text-slate-600">
              No medicines found in this cabinet filter (
              {memberFilter === "All" ? "All Members" : memberFilter}).
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full border-collapse text-left text-xs sm:text-sm">
                <thead>
                  <tr className="border-b-2 border-slate-300 bg-slate-50 text-slate-800">
                    <th className="py-2.5 px-3 font-bold">#</th>
                    <th className="py-2.5 px-3 font-bold">Medicine Name</th>
                    <th className="py-2.5 px-3 font-bold">Generic Formula</th>
                    <th className="py-2.5 px-3 font-bold">Member</th>
                    <th className="py-2.5 px-3 font-bold">Dosage / Schedule</th>
                    <th className="py-2.5 px-3 font-bold">Stock</th>
                    <th className="py-2.5 px-3 font-bold">Expiry Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200">
                  {filteredItems.map((item, idx) => {
                    const flags = getCabinetItemFlags(item);
                    const badge = getExpiryBadge(flags.effectiveExpiryStatus);
                    return (
                      <tr key={String(item._id)} className="align-top">
                        <td className="py-3 px-3 font-mono text-slate-500">
                          {idx + 1}
                        </td>
                        <td className="py-3 px-3">
                          <p className="font-bold text-slate-900">
                            {item.medicineName}
                          </p>
                          {item.notes && (
                            <p className="mt-0.5 text-[11px] text-slate-500">
                              Notes: {item.notes}
                            </p>
                          )}
                        </td>
                        <td className="py-3 px-3 text-slate-700">
                          {item.genericFormula || "—"}
                        </td>
                        <td className="py-3 px-3 font-medium text-slate-800">
                          {item.familyMember || "Self"}
                        </td>
                        <td className="py-3 px-3 text-slate-700">
                          {item.dosageSchedule || "Not specified"}
                        </td>
                        <td className="py-3 px-3 text-slate-700">
                          {typeof item.quantity === "number"
                            ? `${item.quantity}${flags.isLowStock ? " (Low)" : ""}`
                            : "—"}
                        </td>
                        <td className="py-3 px-3">
                          <span
                            className={`inline-flex items-center rounded-full px-2 py-0.5 text-[11px] font-semibold ${badge.classes}`}
                          >
                            {badge.label}
                          </span>
                          <p className="mt-1 font-mono text-[11px] text-slate-600">
                            {item.expiryDate || "Unreadable"}
                          </p>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </section>

        <footer className="mt-8 border-t border-slate-200 pt-4 text-xs text-slate-600">
          <p className="font-semibold text-slate-800">
            Informational Medical Disclaimer:
          </p>
          <p className="mt-1">
            For informational and educational reference only; does not replace
            licensed medical advice. Share physical medicine strips and
            prescriptions directly with your doctor or pharmacist during your
            visit.
          </p>
        </footer>
      </article>
    </div>
  );
}

export default function CabinetPrintPage({ searchParams }) {
  return (
    <Suspense
      fallback={
        <div className="min-h-screen flex items-center justify-center bg-slate-50 text-sm text-slate-500">
          Preparing printable Doctor Visit Summary...
        </div>
      }
    >
      <DoctorSummaryContent searchParamsPromise={searchParams} />
    </Suspense>
  );
}
