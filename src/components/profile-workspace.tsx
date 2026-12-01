"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useState, type FormEvent } from "react";
import { AppShell } from "@/src/components/app-shell";
import { getDashboardSummary, type DashboardSummary } from "@/src/lib/analytics";
import { getCurrentUser, getProfile, saveProfile, type UserProfile } from "@/src/lib/supabase/data";
import { createClient } from "@/src/lib/supabase/client";

const preferenceDefaults = {
  taskReminders: true,
  focusUpdates: true,
  weeklyReview: false,
};

export function ProfileWorkspace({ initialEditing = false }: { initialEditing?: boolean }) {
  const router = useRouter();
  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [email, setEmail] = useState("");
  const [summary, setSummary] = useState<DashboardSummary | null>(null);
  const [name, setName] = useState("");
  const [editing, setEditing] = useState(initialEditing);
  const [preferences, setPreferences] = useState(preferenceDefaults);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [signingOut, setSigningOut] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  const loadProfile = useCallback(async () => {
    try {
      const [nextProfile, user, nextSummary] = await Promise.all([
        getProfile(),
        getCurrentUser(),
        getDashboardSummary(),
      ]);
      setProfile(nextProfile);
      setEmail(user?.email ?? nextProfile?.email ?? "");
      setName(nextProfile?.full_name ?? user?.user_metadata?.full_name ?? "");
      setSummary(nextSummary);
    } catch (loadError) {
      setError(loadError instanceof Error ? loadError.message : "Your profile could not be loaded.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    const timer = window.setTimeout(() => { void loadProfile(); }, 0);
    const preferenceFrame = window.requestAnimationFrame(() => {
      try {
        const savedPreferences = window.localStorage.getItem("zenvyx-notification-preferences");
        if (savedPreferences) {
          const parsed: unknown = JSON.parse(savedPreferences);
          if (!parsed || typeof parsed !== "object") throw new Error("Invalid saved preferences");
          const values = parsed as Record<string, unknown>;
          setPreferences({
            taskReminders: typeof values.taskReminders === "boolean" ? values.taskReminders : preferenceDefaults.taskReminders,
            focusUpdates: typeof values.focusUpdates === "boolean" ? values.focusUpdates : preferenceDefaults.focusUpdates,
            weeklyReview: typeof values.weeklyReview === "boolean" ? values.weeklyReview : preferenceDefaults.weeklyReview,
          });
        }
      } catch {
        setError("Saved notification preferences could not be read.");
      }
    });
    return () => {
      window.clearTimeout(timer);
      window.cancelAnimationFrame(preferenceFrame);
    };
  }, [loadProfile]);

  async function handleSave(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!name.trim()) {
      setError("Add your name before saving.");
      return;
    }
    setSaving(true);
    setError("");
    setNotice("");
    try {
      const { data, error: saveError } = await saveProfile(name.trim());
      if (saveError) throw saveError;
      if (!data) throw new Error("The updated profile was not returned.");
      setProfile(data as UserProfile);
      setName(data.full_name ?? "");
      setNotice("Your profile has been updated.");
      setEditing(false);
    } catch (saveError) {
      setError(saveError instanceof Error ? saveError.message : typeof saveError === "string" ? saveError : "Your profile could not be saved.");
    } finally {
      setSaving(false);
    }
  }

  function togglePreference(key: keyof typeof preferenceDefaults) {
    setPreferences((current) => {
      const next = { ...current, [key]: !current[key] };
      window.localStorage.setItem("zenvyx-notification-preferences", JSON.stringify(next));
      return next;
    });
    setNotice("Notification preferences saved on this device.");
  }

  async function signOut() {
    setSigningOut(true);
    setError("");
    try {
      const { error: signOutError } = await createClient().auth.signOut();
      if (signOutError) throw signOutError;
      router.replace("/Login");
    } catch (signOutError) {
      setError(signOutError instanceof Error ? signOutError.message : "You could not be signed out.");
      setSigningOut(false);
    }
  }

  const completedFocus = (summary?.focusSessions ?? []).filter((session) => session.completed);
  const focusMinutes = completedFocus.reduce((total, session) => total + session.minutes, 0);

  return (
    <AppShell active="profile">
      <header className="border-b border-[#dbe4ef] pb-6">
        <p className="text-sm font-medium text-[#1664d8]">A workspace that feels like yours</p>
        <h1 className="mt-2 text-3xl font-semibold tracking-tight sm:text-4xl">Profile & preferences</h1>
        <p className="mt-2 text-sm text-[#60738c]">Manage your account details and how Zenvyx fits your day.</p>
      </header>

      {notice && <p className="mt-4 text-sm text-[#2e8b61]" role="status">{notice}</p>}
      {error && <div className="mt-4 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[#f1c1bc] bg-[#fff7f6] p-3 text-sm text-[#8f2d24]" role="alert"><span>{error}</span><button type="button" onClick={() => { setLoading(true); setError(""); void loadProfile(); }} className="font-semibold underline">Retry</button></div>}

      <div className="mt-6 grid items-start gap-5 xl:grid-cols-[minmax(0,1.25fr)_minmax(300px,0.75fr)]">
        <section className="rounded-2xl border border-[#dbe4ef] bg-white p-5 shadow-sm sm:p-7">
          <div className="flex flex-wrap items-center justify-between gap-4 border-b border-[#edf1f6] pb-5">
            <div className="flex items-center gap-4">
              <div className="flex h-16 w-16 items-center justify-center rounded-full bg-gradient-to-br from-[#286be0] to-[#765ce0] text-xl font-semibold text-white shadow-[0_8px_20px_rgba(54,96,206,0.18)]" aria-label="Profile photo placeholder">
                {(name || email || "Z").slice(0, 1).toUpperCase()}
              </div>
              <div><h2 className="text-lg font-semibold">{loading ? "Loading profile…" : name || "Your profile"}</h2><p className="mt-1 text-sm text-[#7b8da5]">{email || "No account email available"}</p><p className="mt-1 text-xs text-[#1664d8]">Your private workspace</p></div>
            </div>
            <button type="button" onClick={() => setEditing((current) => !current)} className="rounded-lg border border-[#dbe4ef] px-3 py-2 text-sm font-medium text-[#48627e] transition hover:border-[#9cb2cb] hover:bg-[#f8fbff]">{editing ? "Close editor" : "Edit profile"}</button>
          </div>

          {editing ? (
            <form onSubmit={handleSave} className="mt-6 space-y-5">
              <label className="block text-sm font-semibold text-[#243b5a]">Full name
                <input required maxLength={100} value={name} onChange={(event) => setName(event.target.value)} className="mt-2 w-full rounded-lg border border-[#dbe4ef] bg-white px-3.5 py-3 text-sm outline-none transition focus:border-[#5b9bea] focus:ring-4 focus:ring-[#5b9bea]/15" />
              </label>
              <label className="block text-sm font-semibold text-[#243b5a]">Email address
                <input value={email} readOnly aria-describedby="email-note" className="mt-2 w-full cursor-not-allowed rounded-lg border border-[#dbe4ef] bg-[#f5f8fc] px-3.5 py-3 text-sm text-[#7b8da5]" />
              </label>
              <p id="email-note" className="text-xs text-[#7b8da5]">Email is managed by your sign-in provider.</p>
              <button type="submit" disabled={saving || loading} className="rounded-lg bg-[#155fcf] px-4 py-3 text-sm font-semibold text-white transition hover:bg-[#0d4fac] disabled:opacity-60">{saving ? "Saving…" : "Save profile"}</button>
              {profile?.avatar_url && <p className="text-xs text-[#7b8da5]">An avatar URL is saved on your profile. Photo uploads need an avatars bucket configured in Supabase Storage.</p>}
            </form>
          ) : (
            <div className="mt-6 grid gap-4 sm:grid-cols-2">
              <div className="rounded-xl bg-[#f8fbff] p-4"><p className="text-xs font-medium text-[#7b8da5]">Name</p><p className="mt-1 text-sm font-semibold">{name || "Add your name"}</p></div>
              <div className="rounded-xl bg-[#f8fbff] p-4"><p className="text-xs font-medium text-[#7b8da5]">Account email</p><p className="mt-1 truncate text-sm font-semibold">{email || "Not available"}</p></div>
            </div>
          )}
        </section>

        <aside className="space-y-5">
          <section className="rounded-2xl border border-[#dbe4ef] bg-white p-5 shadow-sm sm:p-6">
            <p className="text-xs font-semibold uppercase tracking-[0.14em] text-[#7b8da5]">Your progress</p>
            <div className="mt-4 grid grid-cols-3 gap-3 text-center">
              <div><p className="text-xl font-semibold">{summary?.completedTasks ?? "—"}</p><p className="mt-1 text-[11px] text-[#7b8da5]">Tasks done</p></div>
              <div><p className="text-xl font-semibold">{focusMinutes}</p><p className="mt-1 text-[11px] text-[#7b8da5]">Focus min</p></div>
              <div><p className="text-xl font-semibold">{summary?.completionRate ?? "—"}{summary ? "%" : ""}</p><p className="mt-1 text-[11px] text-[#7b8da5]">Completion</p></div>
            </div>
            <Link href="/analytics" className="mt-5 inline-flex text-sm font-semibold text-[#1664d8]">Explore your analytics <span className="ml-2">→</span></Link>
          </section>

          <section className="rounded-2xl border border-[#dbe4ef] bg-white p-5 shadow-sm sm:p-6">
            <p className="text-xs font-semibold uppercase tracking-[0.14em] text-[#7b8da5]">Preferences</p>
            <h2 className="mt-1 text-base font-semibold">Gentle reminders</h2>
            <div className="mt-4 space-y-3">
              {([
                ["taskReminders", "Task reminders"],
                ["focusUpdates", "Focus session updates"],
                ["weeklyReview", "Weekly progress review"],
              ] as const).map(([key, label]) => (
                <label key={key} className="flex cursor-pointer items-center justify-between gap-3 rounded-lg py-2">
                  <span className="text-sm text-[#48627e]">{label}</span>
                  <input type="checkbox" checked={preferences[key]} onChange={() => togglePreference(key)} className="h-4 w-4 accent-[#286be0]" />
                </label>
              ))}
            </div>
            <p className="mt-3 text-[11px] leading-5 text-[#9aa9ba]">Preferences are saved in this browser; this project does not currently have a notification delivery service.</p>
          </section>

          <section className="rounded-2xl border border-[#dbe4ef] bg-white p-5 shadow-sm sm:p-6">
            <p className="text-xs font-semibold uppercase tracking-[0.14em] text-[#7b8da5]">Make it yours</p>
            <p className="mt-2 text-sm leading-6 text-[#60738c]">Use the appearance controls in the workspace header to switch light or dark themes and cycle through blue, violet, and teal accents. Your choices stay on this device.</p>
            <Link href="/settings" className="mt-3 inline-flex text-sm font-semibold text-[#1664d8]">Workspace settings <span className="ml-2">→</span></Link>
          </section>
          <button type="button" onClick={() => void signOut()} disabled={signingOut} className="w-full rounded-xl border border-[#f1c1bc] bg-white px-4 py-3 text-left text-sm font-semibold text-[#8f2d24] transition hover:bg-[#fff7f6] disabled:opacity-60">{signingOut ? "Signing out…" : "Sign out"}</button>
        </aside>
      </div>
    </AppShell>
  );
}
