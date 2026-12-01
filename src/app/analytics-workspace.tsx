"use client";

import Link from "next/link";
import { useCallback, useEffect, useMemo, useState } from "react";
import { AppShell } from "@/src/components/app-shell";
import { getDashboardSummary, type DashboardSummary } from "@/src/lib/analytics";
import { createClient } from "@/src/lib/supabase/client";
import { getCurrentUser } from "@/src/lib/supabase/data";

type Goal = { id: string; title: string; progress: number; target: string | null };

function dateKey(date: Date) {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
}

export default function AnalyticsWorkspace() {
  const [summary, setSummary] = useState<DashboardSummary | null>(null);
  const [goals, setGoals] = useState<Goal[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const loadAnalytics = useCallback(async () => {
    try {
      const supabase = createClient();
      const user = await getCurrentUser();
      if (!user) throw new Error("Sign in to view your analytics.");
      const [nextSummary, goalsResult] = await Promise.all([
        getDashboardSummary(),
        supabase.from("goals").select("id, title, progress, target").eq("user_id", user.id).order("created_at", { ascending: false }).limit(20),
      ]);
      if (goalsResult.error) throw goalsResult.error;
      setSummary(nextSummary);
      setGoals((goalsResult.data ?? []).map((goal) => ({
        id: goal.id,
        title: goal.title,
        progress: Math.max(0, Math.min(100, Number(goal.progress ?? 0))),
        target: goal.target,
      })));
    } catch (loadError) {
      setError(loadError instanceof Error ? loadError.message : "Analytics could not be loaded.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    const timer = window.setTimeout(() => { void loadAnalytics(); }, 0);
    return () => window.clearTimeout(timer);
  }, [loadAnalytics]);

  const focusDays = useMemo(() => Array.from({ length: 30 }, (_, index) => {
    const date = new Date();
    date.setHours(0, 0, 0, 0);
    date.setDate(date.getDate() - (29 - index));
    const key = dateKey(date);
    const minutes = (summary?.focusSessions ?? [])
      .filter((session) => session.completed && dateKey(new Date(session.created_at)) === key)
      .reduce((total, session) => total + session.minutes, 0);
    return { date, minutes };
  }), [summary]);
  const maxMinutes = Math.max(25, ...focusDays.map((day) => day.minutes));
  const completedTasks = summary?.completedTasks ?? 0;
  const pendingTasks = Math.max(0, (summary?.totalTasks ?? 0) - completedTasks);
  const focusMinutes = summary?.focusMinutes ?? 0;
  const completedSessions = (summary?.focusSessions ?? []).filter((session) => session.completed).length;
  const goalProgress = goals.length
    ? Math.round(goals.reduce((total, goal) => total + goal.progress, 0) / goals.length)
    : null;

  return (
    <AppShell active="analytics">
      <header className="border-b border-[#dbe4ef] pb-6">
        <p className="text-sm font-medium text-[#1664d8]">A clearer view of your momentum</p>
        <h1 className="mt-2 text-3xl font-semibold tracking-tight sm:text-4xl">Your analytics</h1>
        <p className="mt-2 text-sm text-[#60738c]">A private summary built from your tasks, focus sessions, and goals.</p>
      </header>

      {error && <div className="mt-5 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[#f1c1bc] bg-[#fff7f6] p-4 text-sm text-[#8f2d24]" role="alert"><span>{error}</span><button type="button" onClick={() => void loadAnalytics()} className="font-semibold underline">Try again</button></div>}

      <section className="mt-6 grid gap-4 sm:grid-cols-2 xl:grid-cols-4" aria-label="Productivity overview">
        {[
          { label: "Tasks completed", value: loading ? "—" : completedTasks.toLocaleString(), detail: `${pendingTasks} still open`, accent: "from-[#286be0] to-[#668dec]" },
          { label: "Completion rate", value: loading ? "—" : `${summary?.completionRate ?? 0}%`, detail: "of your task list", accent: "from-[#755be0] to-[#a17ce9]" },
          { label: "Focus time", value: loading ? "—" : `${Math.floor(focusMinutes / 60)}h ${focusMinutes % 60}m`, detail: "last 30 days", accent: "from-[#159b76] to-[#54c4a0]" },
          { label: "Focus sessions", value: loading ? "—" : String(completedSessions), detail: "completed last 30 days", accent: "from-[#df9a3e] to-[#efbd66]" },
        ].map((metric) => <article key={metric.label} className="motion-lift overflow-hidden rounded-2xl border border-[#dbe4ef] bg-white shadow-sm">
          <div className={`h-1 bg-gradient-to-r ${metric.accent}`} />
          <div className="p-5"><p className="text-xs font-medium text-[#7b8da5]">{metric.label}</p><p className="mt-3 text-2xl font-semibold tracking-tight">{metric.value}</p><p className="mt-1 text-xs text-[#7b8da5]">{metric.detail}</p></div>
        </article>)}
      </section>

      <div className="mt-5 grid gap-5 xl:grid-cols-[minmax(0,1.3fr)_minmax(300px,0.7fr)]">
        <section className="rounded-2xl border border-[#dbe4ef] bg-white p-5 shadow-sm sm:p-6" aria-labelledby="focus-trend-title">
          <div className="flex flex-wrap items-end justify-between gap-3"><div><p className="text-xs font-semibold uppercase tracking-[0.14em] text-[#7b8da5]">Daily focus</p><h2 id="focus-trend-title" className="mt-1 text-lg font-semibold">Last 30 days</h2></div><p className="text-xs text-[#7b8da5]">Minutes from completed sessions</p></div>
          <div className="mt-6 flex h-48 items-end gap-[3px] overflow-hidden sm:gap-1" role="img" aria-label="Daily completed focus minutes over the last 30 days">
            {focusDays.map((day) => <div key={dateKey(day.date)} className="group relative flex h-full min-w-0 flex-1 items-end" title={`${new Intl.DateTimeFormat(undefined, { month: "short", day: "numeric" }).format(day.date)}: ${day.minutes} minutes`}>
              <div className={`progress-fill w-full rounded-t-sm ${day.minutes ? "bg-gradient-to-t from-[#286be0] to-[#839bea]" : "bg-[#edf2f8]"}`} style={{ height: `${day.minutes ? Math.max(4, day.minutes / maxMinutes * 100) : 2}%` }} />
            </div>)}
          </div>
          <div className="mt-2 flex justify-between text-[10px] text-[#9aa9ba]"><span>{focusDays.length ? new Intl.DateTimeFormat(undefined, { month: "short", day: "numeric" }).format(focusDays[0].date) : ""}</span><span>Today</span></div>
        </section>

        <section className="rounded-2xl border border-[#dbe4ef] bg-white p-5 shadow-sm sm:p-6" aria-labelledby="task-breakdown-title">
          <p className="text-xs font-semibold uppercase tracking-[0.14em] text-[#7b8da5]">All tasks</p><h2 id="task-breakdown-title" className="mt-1 text-lg font-semibold">Completed vs open</h2>
          <div className="mt-6 flex items-center gap-5">
            <div className="relative flex h-28 w-28 shrink-0 items-center justify-center rounded-full" style={{ background: `conic-gradient(#286be0 ${summary?.completionRate ?? 0}%, #e8eef6 0)` }} aria-label={`${summary?.completionRate ?? 0}% completed`}>
              <div className="flex h-[84px] w-[84px] items-center justify-center rounded-full bg-white text-xl font-semibold">{loading ? "—" : `${summary?.completionRate ?? 0}%`}</div>
            </div>
            <div className="space-y-3 text-sm"><p className="flex items-center gap-2"><span className="h-2.5 w-2.5 rounded-full bg-[#286be0]" />{completedTasks} completed</p><p className="flex items-center gap-2 text-[#7b8da5]"><span className="h-2.5 w-2.5 rounded-full bg-[#dbe4ef]" />{pendingTasks} open</p></div>
          </div>
          <p className="mt-5 text-xs leading-5 text-[#7b8da5]">The task schema records current status but not completion timestamps, so historical weekly completion counts aren’t available.</p>
        </section>
      </div>

      <section className="mt-5 rounded-2xl border border-[#dbe4ef] bg-white p-5 shadow-sm sm:p-6" aria-labelledby="goals-title">
        <div className="flex flex-wrap items-end justify-between gap-3"><div><p className="text-xs font-semibold uppercase tracking-[0.14em] text-[#7b8da5]">Personal goals</p><h2 id="goals-title" className="mt-1 text-lg font-semibold">Progress you’re building</h2></div><p className="text-sm text-[#7b8da5]">{goalProgress === null ? "No goals yet" : `${goalProgress}% average progress`}</p></div>
        {goals.length ? <div className="mt-5 grid gap-4 sm:grid-cols-2">{goals.map((goal) => <article key={goal.id} className="rounded-xl border border-[#edf1f6] p-4"><div className="flex items-start justify-between gap-3"><h3 className="text-sm font-semibold">{goal.title}</h3><span className="shrink-0 text-sm font-semibold text-[#286be0]">{goal.progress}%</span></div>{goal.target && <p className="mt-1 text-xs text-[#7b8da5]">Target: {goal.target}</p>}<div className="mt-3 h-2 overflow-hidden rounded-full bg-[#edf2f8]"><div className="progress-fill h-full rounded-full bg-gradient-to-r from-[#286be0] to-[#7b65df]" style={{ width: `${goal.progress}%` }} /></div></article>)}</div> : <div className="mt-5 rounded-xl border border-dashed border-[#dbe4ef] bg-[#f8fbff] p-5 text-center"><p className="text-sm font-medium">Your goals will show here.</p><p className="mt-1 text-xs text-[#7b8da5]">Add a goal to make long-term progress visible.</p><Link href="/goals-milestones" className="mt-3 inline-flex text-sm font-semibold text-[#1664d8]">Create your first goal →</Link></div>}
      </section>
    </AppShell>
  );
}
