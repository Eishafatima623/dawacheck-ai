"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import {
  AlertCircle,
  AlertTriangle,
  ArrowRight,
  BriefcaseMedical,
  CheckCircle2,
  Eye,
  History,
  Loader2,
  ScanLine,
  X,
} from "lucide-react";
import CabinetAlertsBanner from "@/components/CabinetAlertsBanner";
import ScanResultCard from "@/components/ScanResultCard";
import {
  formatScanDate,
  getAuthenticityBadge,
  getExpiryBadge,
} from "@/lib/scanFormatters";

export default function DashboardWorkspace({ user }) {
  const [metrics, setMetrics] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [selectedScan, setSelectedScan] = useState(null);

  useEffect(() => {
    let active = true;
    async function loadDashboard() {
      setLoading(true);
      setError("");
      try {
        const response = await fetch("/api/dashboard");
        const data = await response.json().catch(() => ({}));
        if (!response.ok) {
          if (active) setError(data.error || "Unable to load dashboard stats.");
          return;
        }
        if (active) setMetrics(data);
      } catch {
        if (active) setError("Network error while loading dashboard.");
      } finally {
        if (active) setLoading(false);
      }
    }
    loadDashboard();
    return () => {
      active = false;
    };
  }, []);

  const statCards = [
    {
      label: "Total Scans",
      value: metrics?.totalScans ?? 0,
      icon: ScanLine,
      tone: "bg-teal-50 text-teal-700",
    },
    {
      label: "Safe Medicines",
      value: metrics?.safeCount ?? 0,
      icon: CheckCircle2,
      tone: "bg-emerald-50 text-emerald-700",
    },
    {
      label: "Needs Attention",
      value: metrics?.attentionCount ?? 0,
      icon: AlertTriangle,
      tone: "bg-amber-50 text-amber-700",
    },
    {
      label: "Family Cabinet",
      value: metrics?.cabinetCount ?? 0,
      icon: BriefcaseMedical,
      tone: "bg-sky-50 text-sky-700",
    },
  ];

  return (
    <div className="space-y-6">
      {/* Hero Banner */}
      <section className="rounded-2xl border border-teal-200/80 bg-gradient-to-r from-teal-600 to-emerald-600 p-6 text-white shadow-sm">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <p className="text-xs font-semibold uppercase tracking-wider text-teal-100">
              Signed in as {user?.email}
            </p>
            <h2 className="mt-1 text-2xl font-bold">
              Hello, {user?.name || "User"}
            </h2>
            <p className="mt-1.5 max-w-2xl text-sm text-teal-50">
              Verify medicine strips with Gemini Vision, read guidance in English
              and Urdu, and monitor expiring family medicines.
            </p>
          </div>
          <Link
            href="/scan"
            className="inline-flex shrink-0 items-center gap-2 rounded-xl bg-white px-5 py-3 text-sm font-semibold text-teal-800 shadow-sm transition-colors hover:bg-teal-50"
          >
            <ScanLine className="h-4 w-4" />
            <span>Scan New Medicine</span>
          </Link>
        </div>
      </section>

      {error && (
        <div
          role="alert"
          className="flex items-start gap-2.5 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800"
        >
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-red-600" />
          <span>{error}</span>
        </div>
      )}

      <CabinetAlertsBanner alerts={metrics?.cabinetAlerts} showCabinetLink />

      {/* Live Metrics */}
      <section className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {statCards.map(({ label, value, icon: Icon, tone }) => (
          <div
            key={label}
            className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs"
          >
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold uppercase tracking-wider text-slate-500">
                {label}
              </span>
              <div
                className={`flex h-9 w-9 items-center justify-center rounded-xl ${tone}`}
              >
                <Icon className="h-4 w-4" />
              </div>
            </div>
            <p className="mt-3 text-3xl font-bold tracking-tight text-slate-900">
              {loading ? "—" : value}
            </p>
          </div>
        ))}
      </section>

      {/* Recent Scans */}
      <section className="rounded-2xl border border-slate-200 bg-white shadow-xs overflow-hidden">
        <div className="flex items-center justify-between border-b border-slate-100 px-5 py-4">
          <div className="flex items-center gap-2">
            <History className="h-4 w-4 text-teal-700" />
            <h3 className="text-base font-bold text-slate-900">Recent Scans</h3>
          </div>
          <Link
            href="/history"
            className="inline-flex items-center gap-1 text-xs font-semibold text-teal-700 hover:text-teal-800"
          >
            <span>View All History</span>
            <ArrowRight className="h-3.5 w-3.5" />
          </Link>
        </div>

        {loading ? (
          <div className="flex items-center justify-center p-10 text-sm text-slate-500">
            <Loader2 className="mr-2 h-4 w-4 animate-spin text-teal-600" />
            Loading recent scans...
          </div>
        ) : !metrics?.recentScans?.length ? (
          <div className="p-8 text-center">
            <p className="text-sm font-medium text-slate-700">
              No medicine scans yet.
            </p>
            <p className="mt-1 text-xs text-slate-500">
              Scan your first blister strip to see live expiry and bilingual
              insights here.
            </p>
            <Link
              href="/scan"
              className="mt-4 inline-flex items-center gap-2 rounded-xl bg-teal-600 px-4 py-2 text-xs font-semibold text-white hover:bg-teal-700"
            >
              <ScanLine className="h-3.5 w-3.5" />
              <span>Start First Scan</span>
            </Link>
          </div>
        ) : (
          <div className="divide-y divide-slate-100">
            {metrics.recentScans.map((scan) => {
              const expiryBadge = getExpiryBadge(scan.expiryStatus);
              const authBadge = getAuthenticityBadge(scan.authenticityStatus);
              return (
                <div
                  key={scan._id}
                  className="flex flex-col gap-3 px-5 py-4 sm:flex-row sm:items-center sm:justify-between hover:bg-slate-50/70"
                >
                  <div className="flex items-center gap-3.5 min-w-0">
                    {scan.imagePreview ? (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img
                        src={scan.imagePreview}
                        alt={scan.medicineName}
                        className="h-12 w-12 shrink-0 rounded-xl border border-slate-200 object-cover bg-slate-100"
                      />
                    ) : (
                      <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl bg-teal-50 text-teal-700">
                        <ScanLine className="h-5 w-5" />
                      </div>
                    )}
                    <div className="min-w-0">
                      <p className="truncate text-sm font-bold text-slate-900">
                        {scan.medicineName}
                      </p>
                      <p className="truncate text-xs text-slate-500">
                        {scan.genericFormula || "Formula not listed"} • Expiry:{" "}
                        <span className="font-mono font-medium text-slate-700">
                          {scan.expiryDate || "Unreadable"}
                        </span>{" "}
                        • {formatScanDate(scan.createdAt)}
                      </p>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    <span
                      className={`inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-[11px] font-semibold ${expiryBadge.classes}`}
                    >
                      <span
                        className={`h-1.5 w-1.5 rounded-full ${expiryBadge.dot}`}
                      />
                      {expiryBadge.label}
                    </span>
                    <span
                      className={`inline-flex items-center rounded-full px-2.5 py-1 text-[11px] font-semibold ${authBadge.classes}`}
                    >
                      {authBadge.label}
                    </span>
                    <button
                      type="button"
                      onClick={() => setSelectedScan(scan)}
                      className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-xs font-semibold text-slate-700 hover:bg-slate-100"
                    >
                      <Eye className="h-3.5 w-3.5" />
                      <span>Inspect</span>
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </section>

      {selectedScan && (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-50 flex items-start justify-center overflow-y-auto bg-slate-900/60 p-4 backdrop-blur-xs sm:p-6"
        >
          <div className="relative my-6 w-full max-w-4xl">
            <button
              type="button"
              onClick={() => setSelectedScan(null)}
              aria-label="Close scan details"
              className="absolute right-4 top-4 z-10 inline-flex h-9 w-9 items-center justify-center rounded-full border border-slate-200 bg-white text-slate-600 shadow-sm hover:bg-slate-100"
            >
              <X className="h-4 w-4" />
            </button>
            <ScanResultCard
              scan={selectedScan}
              initialLanguage={user?.preferredLanguage || "en"}
            />
          </div>
        </div>
      )}
    </div>
  );
}
