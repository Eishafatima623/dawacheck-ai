"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import {
  AlertCircle,
  AlertTriangle,
  BriefcaseMedical,
  CheckCircle2,
  Loader2,
  PackageMinus,
  Pencil,
  Plus,
  Printer,
  ScanLine,
  ShieldAlert,
  ShieldCheck,
  Sparkles,
  Trash2,
  Users,
  X,
} from "lucide-react";
import CabinetAlertsBanner from "@/components/CabinetAlertsBanner";
import { getCabinetItemFlags } from "@/lib/cabinetAlerts";
import { findDuplicateSaltsLocally } from "@/lib/interactions";
import { getExpiryBadge } from "@/lib/scanFormatters";

const MEMBER_FILTERS = ["All", "Self", "Parents", "Children", "Other"];
const MEMBER_OPTIONS = ["Self", "Parents", "Children", "Other"];
const EXPIRY_OPTIONS = [
  { value: "safe", label: "Safe" },
  { value: "expiring_soon", label: "Expiring Soon" },
  { value: "expired", label: "Expired" },
  { value: "unreadable", label: "Unreadable" },
];

const EMPTY_FORM = {
  medicineName: "",
  genericFormula: "",
  expiryDate: "",
  expiryStatus: "safe",
  dosageSchedule: "",
  quantity: "",
  familyMember: "Self",
  notes: "",
};

export default function CabinetWorkspace() {
  const [items, setItems] = useState([]);
  const [summary, setSummary] = useState({
    total: 0,
    safeCount: 0,
    attentionCount: 0,
    expiredCount: 0,
    expiringSoonCount: 0,
    lowStockCount: 0,
    totalAlertItems: 0,
  });
  const [memberFilter, setMemberFilter] = useState("All");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [reloadKey, setReloadKey] = useState(0);

  // Add modal state
  const [showAddModal, setShowAddModal] = useState(false);
  const [addForm, setAddForm] = useState(EMPTY_FORM);
  const [submittingAdd, setSubmittingAdd] = useState(false);
  const [addError, setAddError] = useState("");

  // Edit modal state
  const [editingItem, setEditingItem] = useState(null);
  const [editForm, setEditForm] = useState(EMPTY_FORM);
  const [submittingEdit, setSubmittingEdit] = useState(false);
  const [editError, setEditError] = useState("");

  // Delete confirmation state
  const [confirmDeleteId, setConfirmDeleteId] = useState(null);
  const [deletingId, setDeletingId] = useState(null);

  // Interaction checker state
  const [checkingInteractions, setCheckingInteractions] = useState(false);
  const [interactionReport, setInteractionReport] = useState(null);
  const [interactionError, setInteractionError] = useState("");

  useEffect(() => {
    const controller = new AbortController();

    async function loadCabinet() {
      try {
        const params = new URLSearchParams();
        if (memberFilter !== "All") {
          params.set("familyMember", memberFilter);
        }

        const response = await fetch(`/api/cabinet?${params.toString()}`, {
          signal: controller.signal,
        });
        const data = await response.json().catch(() => ({}));
        if (!response.ok) {
          setError(data.error || "Failed to load Family Health Cabinet.");
          setLoading(false);
          return;
        }
        setError("");
        setItems(Array.isArray(data.items) ? data.items : []);
        if (data.summary) {
          setSummary(data.summary);
        }
        setLoading(false);
      } catch (err) {
        if (err?.name === "AbortError") return;
        setError("Network error while loading Family Health Cabinet.");
        setLoading(false);
      }
    }

    loadCabinet();
    return () => controller.abort();
  }, [memberFilter, reloadKey]);

  function refreshCabinet() {
    setLoading(true);
    setReloadKey((prev) => prev + 1);
  }

  async function handleAddSubmit(event) {
    event.preventDefault();
    setAddError("");
    if (!addForm.medicineName.trim()) {
      setAddError("Medicine name is required.");
      return;
    }

    setSubmittingAdd(true);
    try {
      const response = await fetch("/api/cabinet", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          medicineName: addForm.medicineName.trim(),
          genericFormula: addForm.genericFormula.trim(),
          expiryDate: addForm.expiryDate.trim() || "Unreadable",
          expiryStatus: addForm.expiryStatus,
          dosageSchedule: addForm.dosageSchedule.trim(),
          quantity: addForm.quantity === "" ? null : Number(addForm.quantity),
          familyMember: addForm.familyMember,
          notes: addForm.notes.trim(),
        }),
      });
      const data = await response.json().catch(() => ({}));
      if (!response.ok) {
        setAddError(data.error || "Failed to add medicine.");
        return;
      }
      setShowAddModal(false);
      setAddForm(EMPTY_FORM);
      refreshCabinet();
    } catch {
      setAddError("Network error while saving medicine.");
    } finally {
      setSubmittingAdd(false);
    }
  }

  function openEditModal(item) {
    setEditError("");
    setEditingItem(item);
    setEditForm({
      medicineName: item.medicineName || "",
      genericFormula: item.genericFormula || "",
      expiryDate: item.expiryDate || "",
      expiryStatus: item.expiryStatus || "unreadable",
      dosageSchedule: item.dosageSchedule || "",
      quantity:
        typeof item.quantity === "number" && !Number.isNaN(item.quantity)
          ? String(item.quantity)
          : "",
      familyMember: MEMBER_OPTIONS.includes(item.familyMember)
        ? item.familyMember
        : "Other",
      notes: item.notes || "",
    });
  }

  async function handleEditSubmit(event) {
    event.preventDefault();
    if (!editingItem) return;
    setEditError("");

    setSubmittingEdit(true);
    try {
      const response = await fetch(`/api/cabinet/${editingItem._id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          medicineName: editForm.medicineName.trim(),
          genericFormula: editForm.genericFormula.trim(),
          expiryDate: editForm.expiryDate.trim() || "Unreadable",
          expiryStatus: editForm.expiryStatus,
          dosageSchedule: editForm.dosageSchedule.trim(),
          quantity: editForm.quantity === "" ? null : Number(editForm.quantity),
          familyMember: editForm.familyMember,
          notes: editForm.notes.trim(),
        }),
      });
      const data = await response.json().catch(() => ({}));
      if (!response.ok) {
        setEditError(data.error || "Failed to update medicine.");
        return;
      }
      setEditingItem(null);
      refreshCabinet();
    } catch {
      setEditError("Network error while updating medicine.");
    } finally {
      setSubmittingEdit(false);
    }
  }

  async function handleDelete(itemId) {
    setDeletingId(itemId);
    setError("");
    try {
      const response = await fetch(`/api/cabinet/${itemId}`, {
        method: "DELETE",
      });
      const data = await response.json().catch(() => ({}));
      if (!response.ok) {
        setError(data.error || "Failed to remove cabinet item.");
        return;
      }
      setConfirmDeleteId(null);
      refreshCabinet();
    } catch {
      setError("Network error while removing cabinet item.");
    } finally {
      setDeletingId(null);
    }
  }

  const localDuplicates = findDuplicateSaltsLocally({
    cabinetItems: items,
    familyMember: memberFilter,
  });

  async function handleCheckCabinetInteractions() {
    setCheckingInteractions(true);
    setInteractionError("");
    try {
      const response = await fetch("/api/cabinet/interactions", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          familyMember: memberFilter,
          useAi: true,
        }),
      });
      const data = await response.json().catch(() => ({}));
      if (!response.ok) {
        setInteractionError(data.error || "Unable to check drug interactions.");
        return;
      }
      setInteractionReport(data);
    } catch {
      setInteractionError("Network error while checking drug interactions.");
    } finally {
      setCheckingInteractions(false);
    }
  }

  const printHref =
    memberFilter === "All"
      ? "/cabinet/print"
      : `/cabinet/print?familyMember=${encodeURIComponent(memberFilter)}`;

  return (
    <div className="space-y-6">
      {/* Cabinet Health Alerts Banner */}
      <CabinetAlertsBanner alerts={summary} />

      {/* Local Zero-Quota Duplicate Salt Alert */}
      {localDuplicates.length > 0 && (
        <div
          role="alert"
          className="rounded-2xl border border-red-200 bg-red-50/70 p-4 shadow-xs"
        >
          <div className="flex items-center gap-2 text-sm font-bold text-red-800">
            <ShieldAlert className="h-4 w-4 shrink-0 text-red-600" />
            <span>
              Duplicate Active Ingredient Detected ({localDuplicates.length})
            </span>
          </div>
          <div className="mt-2.5 space-y-2">
            {localDuplicates.map((dup, idx) => (
              <div
                key={`local-dup-${idx}`}
                className="rounded-xl border border-red-200 bg-white p-3 text-xs"
              >
                <p className="font-semibold text-red-700">
                  {dup.salt}: {dup.medicineA} &amp; {dup.medicineB}
                </p>
                <p className="mt-1 text-slate-700">{dup.summaryEnglish}</p>
                <p
                  dir="rtl"
                  lang="ur"
                  className="mt-1 text-right text-sm leading-7 text-slate-900"
                >
                  {dup.summaryUrdu}
                </p>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Summary Bar */}
      <section className="grid gap-4 sm:grid-cols-3">
        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold uppercase tracking-wider text-slate-500">
              Household Medicines
            </span>
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-teal-50 text-teal-700">
              <BriefcaseMedical className="h-4 w-4" />
            </div>
          </div>
          <p className="mt-2.5 text-3xl font-bold text-slate-900">
            {summary.total}
          </p>
        </div>

        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold uppercase tracking-wider text-slate-500">
              Safe Stock
            </span>
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-emerald-50 text-emerald-700">
              <CheckCircle2 className="h-4 w-4" />
            </div>
          </div>
          <p className="mt-2.5 text-3xl font-bold text-emerald-700">
            {summary.safeCount}
          </p>
        </div>

        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold uppercase tracking-wider text-slate-500">
              Expiry &amp; Stock Alerts
            </span>
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-amber-50 text-amber-700">
              <AlertTriangle className="h-4 w-4" />
            </div>
          </div>
          <p className="mt-2.5 text-3xl font-bold text-amber-700">
            {summary.totalAlertItems ?? summary.attentionCount}
          </p>
        </div>
      </section>

      {/* Filter Pills + Print + Add CTA */}
      <section className="flex flex-col gap-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-xs lg:flex-row lg:items-center lg:justify-between">
        <div className="flex flex-wrap items-center gap-1.5">
          {MEMBER_FILTERS.map((member) => (
            <button
              key={member}
              type="button"
              onClick={() => {
                setLoading(true);
                setMemberFilter(member);
              }}
              className={`rounded-xl px-3.5 py-2 text-xs font-semibold transition-colors ${
                memberFilter === member
                  ? "bg-teal-600 text-white shadow-xs"
                  : "bg-slate-100 text-slate-700 hover:bg-slate-200"
              }`}
            >
              {member}
            </button>
          ))}
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            onClick={handleCheckCabinetInteractions}
            disabled={checkingInteractions || items.length < 2}
            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-300 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-100 disabled:opacity-50"
          >
            {checkingInteractions ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
            ) : (
              <Sparkles className="h-3.5 w-3.5 text-teal-700" />
            )}
            <span>Check Drug Interactions</span>
          </button>
          <Link
            href={printHref}
            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-300 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-100"
          >
            <Printer className="h-3.5 w-3.5 text-teal-700" />
            <span>Print Doctor Summary</span>
          </Link>
          <Link
            href="/scan"
            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-300 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-100"
          >
            <ScanLine className="h-3.5 w-3.5" />
            <span>Scan Strip</span>
          </Link>
          <button
            type="button"
            onClick={() => {
              setAddError("");
              setAddForm({
                ...EMPTY_FORM,
                familyMember: memberFilter !== "All" ? memberFilter : "Self",
              });
              setShowAddModal(true);
            }}
            className="inline-flex items-center gap-1.5 rounded-xl bg-teal-600 px-4 py-2 text-xs font-semibold text-white shadow-xs hover:bg-teal-700"
          >
            <Plus className="h-4 w-4" />
            <span>Add Medicine Manually</span>
          </button>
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

      {interactionError && (
        <div
          role="alert"
          className="flex items-start gap-2.5 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800"
        >
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-red-600" />
          <span>{interactionError}</span>
        </div>
      )}

      {interactionReport && (
        <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
          <div className="flex items-center justify-between gap-2 border-b border-slate-100 pb-3">
            <div className="flex items-center gap-2">
              {interactionReport.overallRisk === "none" ? (
                <ShieldCheck className="h-5 w-5 text-emerald-600" />
              ) : (
                <ShieldAlert className="h-5 w-5 text-amber-600" />
              )}
              <h2 className="text-sm font-bold text-slate-900">
                Drug Interaction Screening (
                {memberFilter === "All" ? "All Members" : memberFilter})
              </h2>
            </div>
            <button
              type="button"
              onClick={() => setInteractionReport(null)}
              aria-label="Dismiss interaction report"
              className="rounded-lg p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
            >
              <X className="h-4 w-4" />
            </button>
          </div>

          {interactionReport.aiInteractions?.length === 0 &&
          interactionReport.duplicateSalts?.length === 0 ? (
            <p className="mt-3 text-sm font-medium text-emerald-700">
              No duplicate active salts or major drug-to-drug interactions were
              flagged across {interactionReport.checkedCount} medicines.
            </p>
          ) : (
            <div className="mt-3 space-y-2.5">
              {interactionReport.aiInteractions?.map((item, idx) => (
                <div
                  key={`cabinet-ai-${idx}`}
                  className="rounded-xl border border-amber-200 bg-amber-50/50 p-3.5 text-xs"
                >
                  <p className="font-bold text-amber-950">
                    {item.medicineA} + {item.medicineB} ({item.severity})
                  </p>
                  <p className="mt-1 text-slate-700">{item.summaryEnglish}</p>
                  <p
                    dir="rtl"
                    lang="ur"
                    className="mt-1.5 text-right text-sm leading-7 text-slate-900"
                  >
                    {item.summaryUrdu}
                  </p>
                </div>
              ))}
            </div>
          )}

          {interactionReport.aiNote && (
            <p className="mt-2 text-xs text-slate-500">
              {interactionReport.aiNote}
            </p>
          )}
          <p className="mt-3 text-[11px] font-medium text-amber-800">
            {interactionReport.disclaimer}
          </p>
        </section>
      )}

      {/* Cabinet Grid */}
      {loading ? (
        <div className="flex items-center justify-center rounded-2xl border border-slate-200 bg-white p-12 text-sm text-slate-500">
          <Loader2 className="mr-2 h-4 w-4 animate-spin text-teal-600" />
          Loading Family Health Cabinet...
        </div>
      ) : items.length === 0 ? (
        <div className="rounded-2xl border border-slate-200 bg-white p-10 text-center">
          <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-teal-50 text-teal-700">
            <BriefcaseMedical className="h-6 w-6" />
          </div>
          <h2 className="mt-4 text-lg font-bold text-slate-900">
            {memberFilter === "All"
              ? "Your Family Health Cabinet is empty"
              : `No medicines assigned to "${memberFilter}"`}
          </h2>
          <p className="mx-auto mt-2 max-w-md text-sm text-slate-600">
            Scan a medicine strip to save it directly with AI details, or add a
            household medicine manually.
          </p>
        </div>
      ) : (
        <div className="grid gap-4 md:grid-cols-2">
          {items.map((item) => {
            const flags = getCabinetItemFlags(item);
            const expiryBadge = getExpiryBadge(flags.effectiveExpiryStatus);
            const isConfirming = confirmDeleteId === item._id;
            const isDeleting = deletingId === item._id;

            return (
              <div
                key={item._id}
                className="flex flex-col justify-between rounded-2xl border border-slate-200 bg-white p-5 shadow-xs"
              >
                <div>
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-2">
                      <span
                        className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${expiryBadge.classes}`}
                      >
                        <span
                          className={`h-1.5 w-1.5 rounded-full ${expiryBadge.dot}`}
                        />
                        {expiryBadge.label}
                      </span>

                      {flags.isLowStock && (
                        <span className="inline-flex items-center gap-1 rounded-full bg-orange-50 px-2.5 py-0.5 text-[11px] font-semibold text-orange-800 ring-1 ring-orange-200">
                          <PackageMinus className="h-3 w-3" />
                          Low Stock
                        </span>
                      )}

                      <span className="inline-flex items-center gap-1 rounded-full bg-slate-100 px-2.5 py-0.5 text-[11px] font-semibold text-slate-700">
                        <Users className="h-3 w-3 text-slate-500" />
                        {item.familyMember || "Self"}
                      </span>
                    </div>

                    {item.sourceScanId && (
                      <span className="inline-flex items-center gap-1 rounded-full bg-teal-50 px-2.5 py-0.5 text-[11px] font-semibold text-teal-700 ring-1 ring-teal-200">
                        <Sparkles className="h-3 w-3" />
                        AI Scan
                      </span>
                    )}
                  </div>

                  <h3 className="mt-3 text-lg font-bold text-slate-900">
                    {item.medicineName}
                  </h3>
                  {item.genericFormula && (
                    <p className="text-xs font-medium text-teal-700">
                      {item.genericFormula}
                    </p>
                  )}

                  <dl className="mt-3 space-y-1.5 text-xs text-slate-600">
                    <div className="flex flex-wrap items-center gap-x-4 gap-y-1">
                      <div>
                        <dt className="inline font-semibold text-slate-700">
                          Expiry:{" "}
                        </dt>
                        <dd className="inline font-mono text-slate-800">
                          {item.expiryDate || "Unreadable"}
                        </dd>
                      </div>
                      {typeof item.quantity === "number" && (
                        <div>
                          <dt className="inline font-semibold text-slate-700">
                            Stock:{" "}
                          </dt>
                          <dd className="inline font-semibold text-slate-800">
                            {item.quantity}{" "}
                            {item.quantity === 1 ? "strip/unit" : "strips/units"}
                          </dd>
                        </div>
                      )}
                    </div>
                    {item.dosageSchedule && (
                      <div>
                        <dt className="inline font-semibold text-slate-700">
                          Schedule:{" "}
                        </dt>
                        <dd className="inline">{item.dosageSchedule}</dd>
                      </div>
                    )}
                    {item.notes && (
                      <div>
                        <dt className="inline font-semibold text-slate-700">
                          Notes:{" "}
                        </dt>
                        <dd className="inline">{item.notes}</dd>
                      </div>
                    )}
                  </dl>
                </div>

                <div className="mt-4 flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 pt-3">
                  <button
                    type="button"
                    onClick={() => openEditModal(item)}
                    className="inline-flex items-center gap-1.5 rounded-lg bg-slate-100 px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-200"
                  >
                    <Pencil className="h-3.5 w-3.5" />
                    <span>Edit</span>
                  </button>

                  {isConfirming ? (
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => handleDelete(item._id)}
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
                      onClick={() => setConfirmDeleteId(item._id)}
                      className="inline-flex items-center gap-1 rounded-lg px-2.5 py-1.5 text-xs font-medium text-slate-500 hover:bg-red-50 hover:text-red-700"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                      <span>Remove</span>
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Add Medicine Modal */}
      {showAddModal && (
        <CabinetFormModal
          title="Add Medicine to Family Cabinet"
          submitLabel="Save Medicine"
          form={addForm}
          setForm={setAddForm}
          error={addError}
          submitting={submittingAdd}
          onClose={() => setShowAddModal(false)}
          onSubmit={handleAddSubmit}
        />
      )}

      {/* Edit Medicine Modal */}
      {editingItem && (
        <CabinetFormModal
          title={`Edit ${editingItem.medicineName}`}
          submitLabel="Save Changes"
          form={editForm}
          setForm={setEditForm}
          error={editError}
          submitting={submittingEdit}
          onClose={() => setEditingItem(null)}
          onSubmit={handleEditSubmit}
        />
      )}
    </div>
  );
}

function CabinetFormModal({
  title,
  submitLabel,
  form,
  setForm,
  error,
  submitting,
  onClose,
  onSubmit,
}) {
  return (
    <div
      role="dialog"
      aria-modal="true"
      className="fixed inset-0 z-50 flex items-center justify-center overflow-y-auto bg-slate-900/60 p-4 backdrop-blur-xs"
    >
      <div className="w-full max-w-lg rounded-2xl border border-slate-200 bg-white p-6 shadow-xl">
        <div className="flex items-center justify-between border-b border-slate-100 pb-3">
          <h2 className="text-lg font-bold text-slate-900">{title}</h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close modal"
            className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {error && (
          <div
            role="alert"
            className="mt-4 flex items-start gap-2 rounded-xl border border-red-200 bg-red-50 px-3 py-2.5 text-xs text-red-800"
          >
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-red-600" />
            <span>{error}</span>
          </div>
        )}

        <form onSubmit={onSubmit} className="mt-4 space-y-3.5">
          <div>
            <label className="mb-1 block text-xs font-semibold text-slate-700">
              Medicine Name *
            </label>
            <input
              type="text"
              required
              disabled={submitting}
              value={form.medicineName}
              onChange={(e) =>
                setForm((prev) => ({ ...prev, medicineName: e.target.value }))
              }
              placeholder="e.g., Panadol Extra 500mg"
              className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:border-teal-600 focus:outline-none"
            />
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            <div className="sm:col-span-2">
              <label className="mb-1 block text-xs font-semibold text-slate-700">
                Generic Salt / Formula
              </label>
              <input
                type="text"
                disabled={submitting}
                value={form.genericFormula}
                onChange={(e) =>
                  setForm((prev) => ({ ...prev, genericFormula: e.target.value }))
                }
                placeholder="e.g., Paracetamol + Caffeine"
                className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:border-teal-600 focus:outline-none"
              />
            </div>

            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-700">
                Remaining Strips
              </label>
              <input
                type="number"
                min={0}
                max={9999}
                disabled={submitting}
                value={form.quantity}
                onChange={(e) =>
                  setForm((prev) => ({ ...prev, quantity: e.target.value }))
                }
                placeholder="e.g., 2"
                className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:border-teal-600 focus:outline-none"
              />
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-700">
                Printed Expiry Date
              </label>
              <input
                type="text"
                disabled={submitting}
                value={form.expiryDate}
                onChange={(e) =>
                  setForm((prev) => ({ ...prev, expiryDate: e.target.value }))
                }
                placeholder="e.g., 2027-08"
                className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:border-teal-600 focus:outline-none"
              />
            </div>

            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-700">
                Expiry Status
              </label>
              <select
                disabled={submitting}
                value={form.expiryStatus}
                onChange={(e) =>
                  setForm((prev) => ({ ...prev, expiryStatus: e.target.value }))
                }
                className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-teal-600 focus:outline-none"
              >
                {EXPIRY_OPTIONS.map((opt) => (
                  <option key={opt.value} value={opt.value}>
                    {opt.label}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-700">
                Family Member
              </label>
              <select
                disabled={submitting}
                value={form.familyMember}
                onChange={(e) =>
                  setForm((prev) => ({ ...prev, familyMember: e.target.value }))
                }
                className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-teal-600 focus:outline-none"
              >
                {MEMBER_OPTIONS.map((m) => (
                  <option key={m} value={m}>
                    {m}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-700">
                Dosage / Schedule
              </label>
              <input
                type="text"
                disabled={submitting}
                value={form.dosageSchedule}
                onChange={(e) =>
                  setForm((prev) => ({
                    ...prev,
                    dosageSchedule: e.target.value,
                  }))
                }
                placeholder="e.g., After meals as prescribed"
                className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:border-teal-600 focus:outline-none"
              />
            </div>
          </div>

          <div>
            <label className="mb-1 block text-xs font-semibold text-slate-700">
              Notes
            </label>
            <textarea
              rows={2}
              disabled={submitting}
              value={form.notes}
              onChange={(e) =>
                setForm((prev) => ({ ...prev, notes: e.target.value }))
              }
              placeholder="Storage location, strip count, or doctor instructions..."
              className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:border-teal-600 focus:outline-none"
            />
          </div>

          <div className="flex items-center justify-end gap-2.5 pt-2">
            <button
              type="button"
              onClick={onClose}
              disabled={submitting}
              className="rounded-xl border border-slate-300 px-4 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-100"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="inline-flex items-center gap-2 rounded-xl bg-teal-600 px-4 py-2 text-sm font-semibold text-white hover:bg-teal-700 disabled:opacity-60"
            >
              {submitting && <Loader2 className="h-4 w-4 animate-spin" />}
              <span>{submitLabel}</span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
