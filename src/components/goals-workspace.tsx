"use client";

import { useCallback, useEffect, useState, type FormEvent } from "react";
import Link from "next/link";
import { AppShell } from "@/src/components/app-shell";
import { createGoal, deleteGoal, getGoals, updateGoal, type UserGoal } from "@/src/lib/supabase/data";

function failureMessage(error: unknown) {
  if (error instanceof Error) return error.message;
  return typeof error === "string" ? error : "Your goals could not be updated.";
}

export function GoalsWorkspace() {
  const [goals, setGoals] = useState<UserGoal[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [editorOpen, setEditorOpen] = useState(false);
  const [editingGoalId, setEditingGoalId] = useState<string | null>(null);
  const [title, setTitle] = useState("");
  const [target, setTarget] = useState("");
  const [progressDrafts, setProgressDrafts] = useState<Record<string, string>>({});

  const loadGoals = useCallback(async () => {
    try {
      const currentGoals = await getGoals();
      setGoals(currentGoals);
      setProgressDrafts(Object.fromEntries(currentGoals.map((goal) => [goal.id, String(goal.progress)])));
    } catch (loadError) {
      setError(failureMessage(loadError));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    const timer = window.setTimeout(() => { void loadGoals(); }, 0);
    return () => window.clearTimeout(timer);
  }, [loadGoals]);

  function beginEdit(goal?: UserGoal) {
    setEditingGoalId(goal?.id ?? null);
    setTitle(goal?.title ?? "");
    setTarget(goal?.target ?? "");
    setEditorOpen(true);
    setError("");
    setNotice("");
  }

  async function saveGoal(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const cleanTitle = title.trim();
    if (!cleanTitle) {
      setError("Give your goal a title.");
      return;
    }
    setSaving(true);
    setError("");
    try {
      if (editingGoalId) {
        const { data, error: saveError } = await updateGoal(editingGoalId, { title: cleanTitle, target: target.trim() || null });
        if (saveError) throw saveError;
        if (!data) throw new Error("The updated goal was not returned.");
        setGoals((current) => current.map((goal) => goal.id === editingGoalId ? { ...goal, ...data } : goal));
        setNotice("Goal updated.");
      } else {
        const { data, error: saveError } = await createGoal(cleanTitle, target.trim());
        if (saveError) throw saveError;
        if (!data) throw new Error("The new goal was not returned.");
        setGoals((current) => [data, ...current]);
        setProgressDrafts((current) => ({ ...current, [data.id]: "0" }));
        setNotice("Goal created.");
      }
      setEditorOpen(false);
      setEditingGoalId(null);
    } catch (saveError) {
      setError(failureMessage(saveError));
    } finally {
      setSaving(false);
    }
  }

  async function saveProgress(goal: UserGoal) {
    const value = Number(progressDrafts[goal.id]);
    if (!Number.isInteger(value) || value < 0 || value > 100) {
      setError("Progress must be a whole number from 0 to 100.");
      return;
    }
    setSaving(true);
    setError("");
    try {
      const { data, error: saveError } = await updateGoal(goal.id, { progress: value });
      if (saveError) throw saveError;
      if (!data) throw new Error("Goal progress was not returned.");
      setGoals((current) => current.map((item) => item.id === goal.id ? { ...item, ...data } : item));
      setNotice(`Progress saved for “${goal.title}”.`);
    } catch (saveError) {
      setError(failureMessage(saveError));
    } finally {
      setSaving(false);
    }
  }

  async function removeGoal(goal: UserGoal) {
    if (!window.confirm(`Delete “${goal.title}”?`)) return;
    setSaving(true);
    setError("");
    try {
      const { error: deleteError } = await deleteGoal(goal.id);
      if (deleteError) throw deleteError;
      setGoals((current) => current.filter((item) => item.id !== goal.id));
      setNotice("Goal deleted.");
    } catch (deleteError) {
      setError(failureMessage(deleteError));
    } finally {
      setSaving(false);
    }
  }

  const average = goals.length
    ? Math.round(goals.reduce((total, goal) => total + goal.progress, 0) / goals.length)
    : 0;

  return (
    <AppShell active="profile">
      <header className="flex flex-col gap-4 border-b border-[#dbe4ef] pb-6 sm:flex-row sm:items-end sm:justify-between">
        <div><p className="text-sm font-medium text-[#1664d8]">A steady path, one milestone at a time</p><h1 className="mt-2 text-3xl font-semibold tracking-tight sm:text-4xl">Goals & milestones</h1><p className="mt-2 text-sm text-[#60738c]">Your goals are private and connected to your account.</p></div>
        <button type="button" onClick={() => beginEdit()} className="w-fit rounded-xl bg-[#155fcf] px-4 py-3 text-sm font-semibold text-white shadow-sm transition hover:-translate-y-0.5 hover:bg-[#0d4fac]">＋ Add a goal</button>
      </header>

      {notice && <p className="mt-4 text-sm text-[#2e8b61]" role="status">{notice}</p>}
      {error && <div className="mt-4 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[#f1c1bc] bg-[#fff7f6] p-3 text-sm text-[#8f2d24]" role="alert"><span>{error}</span><button type="button" onClick={() => { setLoading(true); setError(""); void loadGoals(); }} className="font-semibold underline">Reload goals</button></div>}

      {editorOpen && <form onSubmit={saveGoal} className="mt-5 grid gap-3 rounded-2xl border border-[#b9d2f4] bg-[#f7faff] p-4 sm:grid-cols-2 sm:p-5">
        <h2 className="text-base font-semibold sm:col-span-2">{editingGoalId ? "Edit your goal" : "Name a meaningful goal"}</h2>
        <label className="text-xs font-semibold text-[#48627e]">Goal title<input required maxLength={120} value={title} onChange={(event) => setTitle(event.target.value)} className="mt-1.5 w-full rounded-lg border border-[#dbe4ef] bg-white px-3 py-2.5 text-sm outline-none focus:border-[#5b9bea]" placeholder="Build a daily reading habit" /></label>
        <label className="text-xs font-semibold text-[#48627e]">Target or milestone<input maxLength={160} value={target} onChange={(event) => setTarget(event.target.value)} className="mt-1.5 w-full rounded-lg border border-[#dbe4ef] bg-white px-3 py-2.5 text-sm outline-none focus:border-[#5b9bea]" placeholder="Read 12 books this year" /></label>
        <div className="flex gap-2 sm:col-span-2"><button type="submit" disabled={saving} className="rounded-lg bg-[#155fcf] px-4 py-2.5 text-sm font-semibold text-white disabled:opacity-60">{saving ? "Saving…" : editingGoalId ? "Save changes" : "Create goal"}</button><button type="button" onClick={() => setEditorOpen(false)} className="rounded-lg px-4 py-2.5 text-sm font-medium text-[#60738c] hover:bg-white">Cancel</button></div>
      </form>}

      <div className="mt-6 grid gap-5 lg:grid-cols-[minmax(0,1fr)_300px]">
        <section className="space-y-4" aria-label="Your goals">
          {loading ? [1, 2].map((item) => <div key={item} className="h-36 animate-pulse rounded-2xl bg-[#eaf0f7]" />) : goals.length ? goals.map((goal) => (
            <article key={goal.id} className="motion-lift rounded-2xl border border-[#dbe4ef] bg-white p-5 shadow-sm sm:p-6">
              <div className="flex flex-wrap items-start justify-between gap-3"><div className="min-w-0"><h2 className="text-base font-semibold">{goal.title}</h2><p className="mt-1 text-sm text-[#7b8da5]">{goal.target || "Add a target that makes this goal measurable."}</p></div><div className="flex gap-1"><button type="button" onClick={() => beginEdit(goal)} className="rounded-lg px-2.5 py-1.5 text-xs font-medium text-[#60738c] hover:bg-[#f1f5fa]">Edit</button><button type="button" onClick={() => void removeGoal(goal)} disabled={saving} className="rounded-lg px-2.5 py-1.5 text-xs font-medium text-[#9a6a6a] hover:bg-[#fff1ec] disabled:opacity-50">Delete</button></div></div>
              <div className="mt-5 flex items-center justify-between text-xs"><span className="font-medium text-[#7b8da5]">Progress</span><span className="font-semibold text-[#286be0]">{goal.progress}%</span></div>
              <div className="mt-2 h-2.5 overflow-hidden rounded-full bg-[#edf2f8]"><div className="progress-fill h-full rounded-full bg-gradient-to-r from-[#286be0] to-[#7b65df]" style={{ width: `${goal.progress}%` }} /></div>
              <div className="mt-4 flex flex-wrap items-end gap-3"><label className="text-xs font-medium text-[#7b8da5]">Update progress<input type="number" min={0} max={100} step={1} value={progressDrafts[goal.id] ?? String(goal.progress)} onChange={(event) => setProgressDrafts((current) => ({ ...current, [goal.id]: event.target.value }))} className="mt-1 block w-24 rounded-lg border border-[#dbe4ef] px-3 py-2 text-sm text-[#243b5a] outline-none focus:border-[#5b9bea]" /></label><button type="button" onClick={() => void saveProgress(goal)} disabled={saving} className="rounded-lg border border-[#dbe4ef] px-3 py-2 text-xs font-semibold text-[#155fcf] transition hover:bg-[#f5f8fc] disabled:opacity-50">Save progress</button></div>
            </article>
          )) : <div className="rounded-2xl border border-dashed border-[#dbe4ef] bg-white px-6 py-12 text-center"><div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-[#eaf2ff] text-xl text-[#286be0]">◎</div><h2 className="mt-4 text-base font-semibold">Start with one thing you care about.</h2><p className="mx-auto mt-1 max-w-sm text-sm text-[#7b8da5]">A clear goal makes it easier to notice progress. Add a goal and update it as you move forward.</p><button type="button" onClick={() => beginEdit()} className="mt-4 rounded-lg bg-[#155fcf] px-4 py-2.5 text-sm font-semibold text-white">Create your first goal</button></div>}
        </section>

        <aside className="h-fit rounded-2xl border border-[#dbe4ef] bg-white p-5 shadow-sm sm:p-6">
          <p className="text-xs font-semibold uppercase tracking-[0.14em] text-[#7b8da5]">Big-picture momentum</p>
          <p className="mt-3 text-4xl font-semibold tracking-tight">{loading ? "—" : `${average}%`}</p>
          <p className="mt-2 text-sm leading-6 text-[#60738c]">{goals.length ? `Average progress across ${goals.length} ${goals.length === 1 ? "goal" : "goals"}.` : "Your average will appear when you add a goal."}</p>
          <div className="mt-5 h-2 overflow-hidden rounded-full bg-[#edf2f8]"><div className="progress-fill h-full rounded-full bg-gradient-to-r from-[#286be0] to-[#7b65df]" style={{ width: `${average}%` }} /></div>
          <Link href="/analytics" className="mt-5 inline-flex text-sm font-semibold text-[#1664d8]">View your analytics <span className="ml-2">→</span></Link>
        </aside>
      </div>
    </AppShell>
  );
}
