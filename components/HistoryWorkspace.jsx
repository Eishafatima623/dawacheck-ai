"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import {
  AlertCircle,
  Eye,
  History,
  Loader2,
  ScanLine,
  Search,
  Trash2,
  X,
} from "lucide-react";
import PrescriptionResultCard from "@/components/PrescriptionResultCard";
import ScanResultCard from "@/components/ScanResultCard";
import {
  formatScanDate,
  getAuthenticityBadge,
  getExpiryBadge,
} from "@/lib/scanFormatters";

const FILTER_TABS = [
  { id: "all", label: "All" },
  { id: "safe", label: "Safe" },
  { id: "expiring_soon", label: "Expiring Soon" },
  { id: "expired", label: "Expired" },
];

export default function HistoryWorkspace({ preferredLanguage = "en" }) {
  const [scans, setScans] = useState([]);
  const [search, setSearch] = useState("");
  const [debouncedSearch, setDebouncedSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("all");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [selectedScan, setSelectedScan] = useState(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState(null);
  const [deletingId, setDeletingId] = useState(null);

  useEffect(() => {
    const timer = setTimeout(() => {
      setLoading(true);
      setDebouncedSearch(search.trim());
    }, 250);
    return () => clearTimeout(timer);
  }, [search]);

  useEffect(() => {
    const controller = new AbortController();

    async function loadScans() {
      try {
        const params = new URLSearchParams();
        if (debouncedSearch) params.set("search", debouncedSearch);
        if (statusFilter !== "all") params.set("status", statusFilter);

        const response = await fetch(`/api/scans?${params.toString()}`, {
          signal: controller.signal,
        });
        const data = await response.json().catch(() => ({}));
        if (!response.ok) {
          setError(data.error || "Failed to load scan history.");
          setLoading(false);
          return;
        }
        setError("");
        setScans(Array.isArray(data.scans) ? data.scans : []);
        setLoading(false);
      } catch (err) {
        if (err?.name === "AbortError") return;
        setError("Network error while loading scan history.");
        setLoading(false);
      }
    }

    loadScans();
    return () => controller.abort();
  }, [debouncedSearch, statusFilter]);

  async function handleDelete(scanId) {
    setDeletingId(scanId);
    setError("");
    try {
      const response = await fetch(`/api/scans/${scanId}`, {
        method: "DELETE",
      });
      const data = await response.json().catch(() => ({}));
      if (!response.ok) {
        setError(data.error || "Unable to delete scan.");
        return;
      }
      setScans((prev) => prev.filter((item) => item._id !== scanId));
      if (selectedScan?._id === scanId) {
        setSelectedScan(null);
      }
      setConfirmDeleteId(null);
    } catch {
      setError("Network error while deleting scan.");
    } finally {
      setDeletingId(null);
    }
  }

  return (
    <div className="space-y-6">
      {/* Controls */}
      <div className="flex flex-col gap-4 rounded-2xl border border-slate-200 bg-white p-4 shadow-xs sm:flex-row sm:items-center sm:justify-between">
        <div className="relative flex-1 max-w-md">
          <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search by medicine name or generic salt..."
            className="w-full rounded-xl border border-slate-300 bg-white py-2 pl-10 pr-3.5 text-sm text-slate-900 placeholder:text-slate-400 focus:border-teal-600 focus:outline-none focus:ring-2 focus:ring-teal-600/20"
          />
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          {FILTER_TABS.map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => {
                setLoading(true);
                setStatusFilter(tab.id);
              }}
              className={`rounded-xl px-3.5 py-2 text-xs font-semibold transition-colors ${
                statusFilter === tab.id
                  ? "bg-teal-600 text-white shadow-xs"
                  : "bg-slate-100 text-slate-700 hover:bg-slate-200"
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>
      </div>

      {error && (
        <div
          role="alert"
          className="flex items-start gap-2.5 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800"
        >
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-red-600" />
          <span>{error}</span>
        </div>
      )}

      {loading ? (
        <div className="flex items-center justify-center rounded-2xl border border-slate-200 bg-white p-12 text-sm text-slate-500">
          <Loader2 className="mr-2 h-4 w-4 animate-spin text-teal-600" />
          Loading scan history...
        </div>
      ) : scans.length === 0 ? (
        <div className="rounded-2xl border border-slate-200 bg-white p-10 text-center">
          <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-slate-100 text-slate-600">
            <History className="h-6 w-6" />
          </div>
          <h2 className="mt-4 text-lg font-bold text-slate-900">
            {debouncedSearch || statusFilter !== "all"
              ? "No matching scans found"
              : "No scans recorded yet"}
          </h2>
          <p className="mx-auto mt-2 max-w-md text-sm text-slate-600">
            {debouncedSearch || statusFilter !== "all"
              ? "Try clearing your search or switching expiry status filters."
              : "Upload a medicine strip photo to inspect expiry, packaging cues, and English/Urdu guidance."}
          </p>
          <Link
            href="/scan"
            className="mt-5 inline-flex items-center gap-2 rounded-xl bg-teal-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-teal-700"
          >
            <ScanLine className="h-4 w-4" />
            <span>Scan Medicine Strip</span>
          </Link>
        </div>
      ) : (
        <div className="grid gap-4 md:grid-cols-2">
          {scans.map((scan) => {
            const expiryBadge = getExpiryBadge(scan.expiryStatus);
            const authBadge = getAuthenticityBadge(scan.authenticityStatus);
            const isConfirming = confirmDeleteId === scan._id;
            const isDeleting = deletingId === scan._id;

            return (
              <div
                key={scan._id}
                className="flex flex-col justify-between rounded-2xl border border-slate-200 bg-white p-5 shadow-xs transition-shadow hover:shadow-sm"
              >
                <div className="flex items-start gap-4">
                  {scan.imagePreview ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img
                      src={scan.imagePreview}
                      alt={scan.medicineName}
                      className="h-16 w-16 shrink-0 rounded-xl border border-slate-200 object-cover bg-slate-100"
                    />
                  ) : (
                    <div className="flex h-16 w-16 shrink-0 items-center justify-center rounded-xl border border-slate-200 bg-teal-50 text-teal-700">
                      <ScanLine className="h-6 w-6" />
                    </div>
                  )}

                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span
                        className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${expiryBadge.classes}`}
                      >
                        <span
                          className={`h-1.5 w-1.5 rounded-full ${expiryBadge.dot}`}
                        />
                        {expiryBadge.label}
                      </span>
                      <span
                        className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${authBadge.classes}`}
                      >
                        {authBadge.label}
                      </span>
                    </div>

                    <h3 className="mt-2 truncate text-base font-bold text-slate-900">
                      {scan.medicineName}
                    </h3>
                    {scan.genericFormula && (
                      <p className="truncate text-xs font-medium text-teal-700">
                        {scan.genericFormula}
                      </p>
                    )}
                    <p className="mt-1 text-xs text-slate-500">
                      Expiry:{" "}
                      <span className="font-mono font-semibold text-slate-700">
                        {scan.expiryDate || "Check foil print"}
                      </span>{" "}
                      • {formatScanDate(scan.createdAt)}
                    </p>
                  </div>
                </div>

                <div className="mt-4 flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 pt-3">
                  <button
                    type="button"
                    onClick={() => setSelectedScan(scan)}
                    className="inline-flex items-center gap-1.5 rounded-lg bg-teal-50 px-3 py-1.5 text-xs font-semibold text-teal-700 hover:bg-teal-100"
                  >
                    <Eye className="h-3.5 w-3.5" />
                    <span>View Bilingual Details</span>
                  </button>

                  {isConfirming ? (
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => handleDelete(scan._id)}
                        disabled={isDeleting}
                        className="inline-flex items-center gap-1 rounded-lg bg-red-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-red-700 disabled:opacity-60"
                      >
                        {isDeleting ? (
                          <Loader2 className="h-3.5 w-3.5 animate-spin" />
                        ) : (
                          <Trash2 className="h-3.5 w-3.5" />
                        )}
                        <span>Confirm Delete</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => setConfirmDeleteId(null)}
                        disabled={isDeleting}
                        className="rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs font-medium text-slate-600 hover:bg-slate-100"
                      >
                        Cancel
                      </button>
                    </div>
                  ) : (
                    <button
                      type="button"
                      onClick={() => setConfirmDeleteId(scan._id)}
                      className="inline-flex items-center gap-1 rounded-lg px-2.5 py-1.5 text-xs font-medium text-slate-500 hover:bg-red-50 hover:text-red-700"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                      <span>Delete</span>
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Expandable Detail Modal */}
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
            {selectedScan.scanType === "prescription" && selectedScan.prescriptionData ? (
              <PrescriptionResultCard
                prescription={selectedScan.prescriptionData}
                imagePreview={selectedScan.imagePreview}
                sourceScanId={selectedScan._id ? String(selectedScan._id) : null}
                initialLanguage={preferredLanguage}
              />
            ) : (
              <ScanResultCard
                scan={selectedScan}
                initialLanguage={preferredLanguage}
              />
            )}
          </div>
        </div>
      )}
    </div>
  );
}
