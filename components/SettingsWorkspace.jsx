"use client";

import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import {
  AlertCircle,
  CheckCircle2,
  Eye,
  EyeOff,
  Languages,
  Loader2,
  Lock,
  ShieldCheck,
  User,
} from "lucide-react";

export default function SettingsWorkspace({ initialUser }) {
  const router = useRouter();

  const [profile, setProfile] = useState({
    name: initialUser?.name || "",
    email: initialUser?.email || "",
    preferredLanguage: initialUser?.preferredLanguage || "en",
    createdAt: null,
  });
  const [loadingProfile, setLoadingProfile] = useState(true);

  const [savingProfile, setSavingProfile] = useState(false);
  const [profileMessage, setProfileMessage] = useState("");
  const [profileError, setProfileError] = useState("");

  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [showPasswords, setShowPasswords] = useState(false);
  const [savingPassword, setSavingPassword] = useState(false);
  const [passwordMessage, setPasswordMessage] = useState("");
  const [passwordError, setPasswordError] = useState("");

  useEffect(() => {
    const controller = new AbortController();
    async function loadSettings() {
      try {
        const response = await fetch("/api/settings", {
          signal: controller.signal,
        });
        const data = await response.json().catch(() => ({}));
        if (response.ok && data.user) {
          setProfile({
            name: data.user.name || "",
            email: data.user.email || "",
            preferredLanguage: data.user.preferredLanguage === "ur" ? "ur" : "en",
            createdAt: data.user.createdAt || null,
          });
        }
        setLoadingProfile(false);
      } catch (err) {
        if (err?.name === "AbortError") return;
        setLoadingProfile(false);
      }
    }
    loadSettings();
    return () => controller.abort();
  }, []);

  async function handleSaveProfile(event) {
    event.preventDefault();
    setProfileMessage("");
    setProfileError("");

    if (profile.name.trim().length < 2) {
      setProfileError("Name must be at least 2 characters.");
      return;
    }

    setSavingProfile(true);
    try {
      const response = await fetch("/api/settings", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: profile.name.trim(),
          preferredLanguage: profile.preferredLanguage,
        }),
      });
      const data = await response.json().catch(() => ({}));
      if (!response.ok) {
        setProfileError(data.error || "Unable to save profile preferences.");
        return;
      }

      setProfile((prev) => ({
        ...prev,
        name: data.user?.name || prev.name,
        preferredLanguage: data.user?.preferredLanguage || prev.preferredLanguage,
      }));
      setProfileMessage(data.message || "Profile preferences saved.");
      router.refresh();
    } catch {
      setProfileError("Network error while saving preferences.");
    } finally {
      setSavingProfile(false);
    }
  }

  async function handleUpdatePassword(event) {
    event.preventDefault();
    setPasswordMessage("");
    setPasswordError("");

    if (!currentPassword) {
      setPasswordError("Please enter your current password.");
      return;
    }
    if (newPassword.length < 8) {
      setPasswordError("New password must be at least 8 characters.");
      return;
    }
    if (newPassword !== confirmPassword) {
      setPasswordError("New password and confirmation do not match.");
      return;
    }

    setSavingPassword(true);
    try {
      const response = await fetch("/api/settings", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          currentPassword,
          newPassword,
        }),
      });
      const data = await response.json().catch(() => ({}));
      if (!response.ok) {
        setPasswordError(data.error || "Unable to update password.");
        return;
      }

      setCurrentPassword("");
      setNewPassword("");
      setConfirmPassword("");
      setPasswordMessage(data.message || "Password updated successfully.");
    } catch {
      setPasswordError("Network error while updating password.");
    } finally {
      setSavingPassword(false);
    }
  }

  const memberSince = profile.createdAt
    ? new Intl.DateTimeFormat("en-PK", { dateStyle: "long" }).format(
        new Date(profile.createdAt)
      )
    : "Active";

  return (
    <div className="grid gap-6 lg:grid-cols-12">
      <div className="space-y-6 lg:col-span-8">
        {/* Profile & Language Preferences */}
        <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-xs">
          <div className="flex items-center gap-3 border-b border-slate-100 pb-4">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-teal-50 text-teal-700">
              <User className="h-5 w-5" />
            </div>
            <div>
              <h2 className="text-base font-bold text-slate-900">
                Profile &amp; Language Preferences
              </h2>
              <p className="text-xs text-slate-500">
                Choose your display name and default English or Urdu guidance tab.
              </p>
            </div>
          </div>

          {profileError && (
            <div
              role="alert"
              className="mt-4 flex items-start gap-2 rounded-xl border border-red-200 bg-red-50 px-3.5 py-2.5 text-sm text-red-800"
            >
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-red-600" />
              <span>{profileError}</span>
            </div>
          )}

          {profileMessage && (
            <div
              role="status"
              className="mt-4 flex items-start gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-3.5 py-2.5 text-sm text-emerald-800"
            >
              <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600" />
              <span>{profileMessage}</span>
            </div>
          )}

          <form onSubmit={handleSaveProfile} className="mt-5 space-y-4">
            <div>
              <label
                htmlFor="settings-name"
                className="mb-1.5 block text-sm font-medium text-slate-700"
              >
                Full Name
              </label>
              <input
                id="settings-name"
                type="text"
                required
                disabled={savingProfile || loadingProfile}
                value={profile.name}
                onChange={(e) =>
                  setProfile((prev) => ({ ...prev, name: e.target.value }))
                }
                className="w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 focus:border-teal-600 focus:outline-none focus:ring-2 focus:ring-teal-600/20 disabled:bg-slate-50"
              />
            </div>

            <div>
              <label
                htmlFor="settings-email"
                className="mb-1.5 block text-sm font-medium text-slate-700"
              >
                Email Address
              </label>
              <input
                id="settings-email"
                type="email"
                disabled
                value={profile.email}
                className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-sm text-slate-500"
              />
            </div>

            <div>
              <span className="mb-2 flex items-center gap-1.5 text-sm font-medium text-slate-700">
                <Languages className="h-4 w-4 text-teal-700" />
                Default Guidance Language
              </span>
              <div className="grid gap-3 sm:grid-cols-2">
                {[
                  {
                    value: "en",
                    title: "English (en)",
                    subtitle: "Display English guidance first on scan results",
                  },
                  {
                    value: "ur",
                    title: "اردو / Urdu (ur)",
                    subtitle: "Display Urdu RTL guidance first for family reading",
                  },
                ].map((opt) => {
                  const selected = profile.preferredLanguage === opt.value;
                  return (
                    <button
                      key={opt.value}
                      type="button"
                      disabled={savingProfile}
                      onClick={() =>
                        setProfile((prev) => ({
                          ...prev,
                          preferredLanguage: opt.value,
                        }))
                      }
                      className={`rounded-xl border p-3.5 text-left transition-colors ${
                        selected
                          ? "border-teal-600 bg-teal-50/70 ring-1 ring-teal-600"
                          : "border-slate-200 bg-white hover:border-slate-300"
                      }`}
                    >
                      <p className="text-sm font-bold text-slate-900">
                        {opt.title}
                      </p>
                      <p className="mt-0.5 text-xs text-slate-600">
                        {opt.subtitle}
                      </p>
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="pt-2">
              <button
                type="submit"
                disabled={savingProfile || loadingProfile}
                className="inline-flex items-center gap-2 rounded-xl bg-teal-600 px-5 py-2.5 text-sm font-semibold text-white shadow-xs hover:bg-teal-700 disabled:opacity-60"
              >
                {savingProfile && <Loader2 className="h-4 w-4 animate-spin" />}
                <span>Save Preferences</span>
              </button>
            </div>
          </form>
        </section>

        {/* Password Update */}
        <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-xs">
          <div className="flex items-center justify-between border-b border-slate-100 pb-4">
            <div className="flex items-center gap-3">
              <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-slate-100 text-slate-700">
                <Lock className="h-5 w-5" />
              </div>
              <div>
                <h2 className="text-base font-bold text-slate-900">
                  Change Password
                </h2>
                <p className="text-xs text-slate-500">
                  Verify your current password before setting a new one.
                </p>
              </div>
            </div>

            <button
              type="button"
              onClick={() => setShowPasswords((prev) => !prev)}
              className="inline-flex items-center gap-1 text-xs font-medium text-slate-500 hover:text-slate-800"
            >
              {showPasswords ? (
                <>
                  <EyeOff className="h-3.5 w-3.5" />
                  <span>Hide</span>
                </>
              ) : (
                <>
                  <Eye className="h-3.5 w-3.5" />
                  <span>Show</span>
                </>
              )}
            </button>
          </div>

          {passwordError && (
            <div
              role="alert"
              className="mt-4 flex items-start gap-2 rounded-xl border border-red-200 bg-red-50 px-3.5 py-2.5 text-sm text-red-800"
            >
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-red-600" />
              <span>{passwordError}</span>
            </div>
          )}

          {passwordMessage && (
            <div
              role="status"
              className="mt-4 flex items-start gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-3.5 py-2.5 text-sm text-emerald-800"
            >
              <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600" />
              <span>{passwordMessage}</span>
            </div>
          )}

          <form onSubmit={handleUpdatePassword} className="mt-5 space-y-4">
            <div>
              <label
                htmlFor="current-password"
                className="mb-1.5 block text-sm font-medium text-slate-700"
              >
                Current Password
              </label>
              <input
                id="current-password"
                type={showPasswords ? "text" : "password"}
                required
                disabled={savingPassword}
                value={currentPassword}
                onChange={(e) => setCurrentPassword(e.target.value)}
                className="w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 focus:border-teal-600 focus:outline-none focus:ring-2 focus:ring-teal-600/20"
              />
            </div>

            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <label
                  htmlFor="new-password"
                  className="mb-1.5 block text-sm font-medium text-slate-700"
                >
                  New Password
                </label>
                <input
                  id="new-password"
                  type={showPasswords ? "text" : "password"}
                  required
                  disabled={savingPassword}
                  value={newPassword}
                  onChange={(e) => setNewPassword(e.target.value)}
                  placeholder="At least 8 characters"
                  className="w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 focus:border-teal-600 focus:outline-none focus:ring-2 focus:ring-teal-600/20"
                />
              </div>

              <div>
                <label
                  htmlFor="confirm-password"
                  className="mb-1.5 block text-sm font-medium text-slate-700"
                >
                  Confirm New Password
                </label>
                <input
                  id="confirm-password"
                  type={showPasswords ? "text" : "password"}
                  required
                  disabled={savingPassword}
                  value={confirmPassword}
                  onChange={(e) => setConfirmPassword(e.target.value)}
                  className="w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 focus:border-teal-600 focus:outline-none focus:ring-2 focus:ring-teal-600/20"
                />
              </div>
            </div>

            <div className="pt-2">
              <button
                type="submit"
                disabled={savingPassword}
                className="inline-flex items-center gap-2 rounded-xl bg-slate-900 px-5 py-2.5 text-sm font-semibold text-white shadow-xs hover:bg-slate-800 disabled:opacity-60"
              >
                {savingPassword && <Loader2 className="h-4 w-4 animate-spin" />}
                <span>Update Password</span>
              </button>
            </div>
          </form>
        </section>
      </div>

      {/* Account Summary */}
      <aside className="lg:col-span-4">
        <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-xs">
          <div className="flex items-center gap-3 border-b border-slate-100 pb-4">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-emerald-50 text-emerald-700">
              <ShieldCheck className="h-5 w-5" />
            </div>
            <div>
              <h2 className="text-base font-bold text-slate-900">
                Account Summary
              </h2>
              <p className="text-xs text-slate-500">Session &amp; security</p>
            </div>
          </div>

          <dl className="mt-5 space-y-4 text-sm">
            <div>
              <dt className="text-xs font-medium uppercase tracking-wider text-slate-500">
                Account Holder
              </dt>
              <dd className="mt-1 font-semibold text-slate-900">
                {profile.name || "—"}
              </dd>
            </div>
            <div>
              <dt className="text-xs font-medium uppercase tracking-wider text-slate-500">
                Email
              </dt>
              <dd className="mt-1 font-medium text-slate-700">
                {profile.email || "—"}
              </dd>
            </div>
            <div>
              <dt className="text-xs font-medium uppercase tracking-wider text-slate-500">
                Preferred Language
              </dt>
              <dd className="mt-1 font-semibold text-teal-700">
                {profile.preferredLanguage === "ur" ? "Urdu (ur)" : "English (en)"}
              </dd>
            </div>
            <div>
              <dt className="text-xs font-medium uppercase tracking-wider text-slate-500">
                Member Since
              </dt>
              <dd className="mt-1 font-medium text-slate-700">
                {loadingProfile ? "Loading..." : memberSince}
              </dd>
            </div>
          </dl>

          <div className="mt-6 rounded-xl bg-slate-50 p-3.5 text-xs leading-relaxed text-slate-600">
            Your session is protected using a signed{" "}
            <span className="font-mono font-semibold text-slate-800">
              httpOnly
            </span>{" "}
            JWT cookie and bcrypt password hashing.
          </div>
        </div>
      </aside>
    </div>
  );
}
