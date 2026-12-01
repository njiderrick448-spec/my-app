"use client";

import Link from "next/link";
import { useCallback, useEffect, useMemo, useState } from "react";
import { AppShell } from "@/src/components/app-shell";
import { getDashboardSummary, type DashboardSummary } from "@/src/lib/analytics";
import { getCurrentUser, getProfile, toggleTask, type UserProfile } from "@/src/lib/supabase/data";

function dayKey(date: Date) {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

function formatDueDate(value: string) {
  const date = new Date(`${value}T00:00:00`);
  if (Number.isNaN(date.getTime())) return value;
  return new Intl.DateTimeFormat(undefined, { month: "short", day: "numeric" }).format(date);
}

const cardClass = "motion-lift rounded-2xl border border-[#dbe4ef] bg-white p-5 shadow-[0_6px_22px_rgba(16,35,63,0.04)] sm:p-6";

export default function DashboardWorkspace() {
  const [summary, setSummary] = useState<DashboardSummary | null>(null);
  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [userName, setUserName] = useState("");
  const [clock, setClock] = useState<Date | null>(null);
  const [loading, setLoading] = useState(true);
  const [updatingTaskId, setUpdatingTaskId] = useState<string | null>(null);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  const loadDashboard = useCallback(async () => {
    try {
      const [nextSummary, nextProfile, user] = await Promise.all([
        getDashboardSummary(),
        getProfile(),
        getCurrentUser(),
      ]);
      setSummary(nextSummary);
      setProfile(nextProfile);
      setUserName(
        nextProfile?.full_name?.trim() ||
          user?.user_metadata?.full_name?.trim() ||
          user?.email?.split("@")[0] ||
          "",
      );
    } catch (loadError) {
      setError(loadError instanceof Error ? loadError.message : "Your workspace could not be loaded.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    const loadTimer = window.setTimeout(() => { void loadDashboard(); }, 0);
    const timer = window.setInterval(() => setClock(new Date()), 1000);
    return () => {
      window.clearTimeout(loadTimer);
      window.clearInterval(timer);
    };
  }, [loadDashboard]);

  const todayKey = clock ? dayKey(clock) : "";
  const tasksDueToday = useMemo(
    () => summary?.recentTasks.filter((task) => task.due_date === todayKey) ?? [],
    [summary, todayKey],
  );
  const openTasks = useMemo(
    () =>
      (summary?.recentTasks ?? [])
        .filter((task) => task.status !== "done")
        .sort((left, right) => {
          const priorityRank = (value: string | null) =>
            value === "high" ? 0 : value === "medium" ? 1 : 2;
          const priorityDifference = priorityRank(left.priority) - priorityRank(right.priority);
          if (priorityDifference !== 0) return priorityDifference;
          return (left.due_date ?? "9999-12-31").localeCompare(right.due_date ?? "9999-12-31");
        }),
    [summary],
  );
  const nextTask = openTasks[0];
  const todayFocusMinutes = (summary?.focusSessions ?? [])
    .filter((session) => session.completed && dayKey(new Date(session.created_at)) === todayKey)
    .reduce((total, session) => total + session.minutes, 0);
  const weeklyFocus = Array.from({ length: 7 }, (_, index) => {
    const date = new Date();
    date.setHours(0, 0, 0, 0);
    date.setDate(date.getDate() - (6 - index));
    const key = dayKey(date);
    const minutes = (summary?.focusSessions ?? [])
      .filter((session) => session.completed && dayKey(new Date(session.created_at)) === key)
      .reduce((total, session) => total + session.minutes, 0);
    return { date, minutes };
  });
  const maxFocus = Math.max(25, ...weeklyFocus.map((day) => day.minutes));
  const upcomingTasks = [...(summary?.recentTasks ?? [])]
    .filter((task) => task.status !== "done" && task.due_date)
    .sort((left, right) => (left.due_date ?? "").localeCompare(right.due_date ?? ""))
    .slice(0, 4);
  const todayEvents = (summary?.upcomingEvents ?? []).filter(
    (event) => event.start && dayKey(new Date(event.start)) === todayKey,
  );
  const todayActivity = [
    ...(summary?.recentTasks ?? [])
      .filter((task) => task.created_at && dayKey(new Date(task.created_at)) === todayKey)
      .map((task) => ({
        id: `task-${task.id}`,
        time: new Date(task.created_at).getTime(),
        label: "Task added",
        detail: task.title,
      })),
    ...(summary?.focusSessions ?? [])
      .filter((session) => dayKey(new Date(session.created_at)) === todayKey)
      .map((session) => ({
        id: `focus-${session.id}`,
        time: new Date(session.created_at).getTime(),
        label: session.completed ? "Focus session completed" : "Focus session logged",
        detail: `${session.minutes} minutes`,
      })),
    ...todayEvents.map((event, index) => ({
      id: `event-${index}-${event.title}`,
      time: new Date(event.start ?? 0).getTime(),
      label: "Calendar event",
      detail: event.title,
    })),
  ]
    .sort((left, right) => left.time - right.time)
    .slice(-5)
    .reverse();

  async function handleToggleTask(taskId: string, currentlyDone: boolean) {
    setUpdatingTaskId(taskId);
    setNotice("");
    try {
      const { data, error: updateError } = await toggleTask(taskId, currentlyDone);
      if (updateError) throw updateError;
      if (!data) throw new Error("The task could not be updated.");
      setSummary((current) => {
        if (!current) return current;
        const completedTasks = current.completedTasks + (currentlyDone ? -1 : 1);
        return {
          ...current,
          completedTasks,
          completionRate: current.totalTasks
            ? Math.round((completedTasks / current.totalTasks) * 100)
            : 0,
          recentTasks: current.recentTasks.map((task) =>
            task.id === taskId ? { ...task, status: data.status } : task,
          ),
        };
      });
      setNotice(currentlyDone ? "Task moved back to your list." : "Task complete. Nice work.");
    } catch (updateError) {
      setNotice(updateError instanceof Error ? updateError.message : "Could not update that task.");
    } finally {
      setUpdatingTaskId(null);
    }
  }

  const motivationalMessages = [
    "A little progress, repeated consistently, becomes remarkable.",
    "Choose one meaningful thing. Give it your full attention.",
    "You do not need a perfect day to make real progress.",
    "Make the next step small enough to start right now.",
  ];
  const messageIndex = clock
    ? Math.floor(clock.getTime() / (24 * 60 * 60 * 1000)) % motivationalMessages.length
    : 0;

  return (
    <AppShell active="home">
      <header className="mb-7 flex flex-col gap-5 border-b border-[#dbe4ef] pb-6 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="text-sm font-medium text-[#1664d8]">
            {clock ? new Intl.DateTimeFormat(undefined, { weekday: "long", month: "long", day: "numeric", year: "numeric" }).format(clock) : "Your day"}
          </p>
          <h1 className="mt-2 text-3xl font-semibold tracking-tight sm:text-4xl">Good {clock && clock.getHours() >= 17 ? "evening" : clock && clock.getHours() >= 12 ? "afternoon" : "morning"}{userName ? `, ${userName.split(/\s+/)[0]}` : ""}.</h1>
          <p className="mt-2 text-sm text-[#60738c]">A clear view of what matters, and the space to make it happen.</p>
        </div>
        <div className="flex items-center gap-3 rounded-xl border border-[#dbe4ef] bg-white px-4 py-3 shadow-sm">
          <span className="flex h-9 w-9 items-center justify-center rounded-full bg-[#eaf2ff] text-[#155fcf]" aria-hidden="true">◷</span>
          <div>
            <p className="text-lg font-semibold tabular-nums">{clock ? new Intl.DateTimeFormat(undefined, { hour: "numeric", minute: "2-digit", second: "2-digit" }).format(clock) : "--:--:--"}</p>
            <p className="text-[11px] text-[#7b8da5]">Your local time</p>
          </div>
        </div>
      </header>

      {error && (
        <section className="mb-6 flex flex-col gap-3 rounded-xl border border-[#f1c1bc] bg-[#fff7f6] p-4 text-sm text-[#8f2d24] sm:flex-row sm:items-center sm:justify-between" role="alert">
          <p>{error}</p>
          <button type="button" onClick={() => void loadDashboard()} className="w-fit rounded-lg bg-white px-3 py-2 font-semibold text-[#8f2d24] shadow-sm">Try again</button>
        </section>
      )}
      {notice && <p className="mb-4 text-sm text-[#2e8b61]" role="status">{notice}</p>}

      <section className="relative overflow-hidden rounded-3xl bg-gradient-to-br from-[#1c54ae] via-[#286be0] to-[#6954db] p-6 text-white shadow-[0_20px_48px_rgba(36,94,198,0.22)] sm:p-8 lg:p-9" aria-labelledby="next-step-title">
        <div className="pointer-events-none absolute -right-14 -top-20 h-64 w-64 rounded-full border border-white/10 bg-white/5" />
        <div className="pointer-events-none absolute right-20 top-24 h-28 w-28 rounded-full bg-[#a7c8ff]/10 blur-2xl" />
        <div className="relative flex flex-col justify-between gap-6 lg:flex-row lg:items-end">
          <div className="max-w-2xl">
            <p className="flex items-center gap-2 text-sm font-medium text-blue-100"><span className="h-2 w-2 rounded-full bg-[#74f0bf]" />Your next best step</p>
            <h2 id="next-step-title" className="mt-3 text-2xl font-semibold tracking-tight sm:text-3xl">
              {loading ? "Finding your next priority…" : nextTask ? nextTask.title : "Make space for what matters."}
            </h2>
            <p className="mt-3 max-w-xl text-sm leading-6 text-blue-100">
              {nextTask
                ? `${nextTask.priority === "high" ? "High priority" : "Up next"}${nextTask.due_date ? ` · Due ${formatDueDate(nextTask.due_date)}` : ""}. Start with one focused block and keep your momentum simple.`
                : "Your task list is clear. Add a task when something important comes up, or use this time for a focus session."}
            </p>
          </div>
          <div className="flex flex-wrap gap-3">
            {nextTask ? (
              <button type="button" onClick={() => void handleToggleTask(nextTask.id, false)} disabled={updatingTaskId === nextTask.id} className="rounded-xl bg-white px-4 py-3 text-sm font-semibold text-[#1557b5] transition hover:-translate-y-0.5 hover:bg-blue-50 disabled:opacity-60">Mark complete</button>
            ) : <Link href="/task-creation" className="rounded-xl bg-white px-4 py-3 text-sm font-semibold text-[#1557b5] transition hover:-translate-y-0.5 hover:bg-blue-50">Create a task</Link>}
            <Link href="/focus-home" className="rounded-xl border border-white/30 bg-white/10 px-4 py-3 text-sm font-semibold text-white transition hover:bg-white/20">Start focus <span aria-hidden="true" className="ml-1">→</span></Link>
          </div>
        </div>
      </section>

      <section className="mt-6 grid gap-4 sm:grid-cols-2 xl:grid-cols-4" aria-label="Today's productivity summary">
        {[
          { label: "Tasks due today", value: loading ? "—" : `${tasksDueToday.filter((task) => task.status === "done").length}/${tasksDueToday.length}`, detail: tasksDueToday.length ? "completed" : "Nothing due today", icon: "✓", color: "text-[#286be0]", href: "/tasks" },
          { label: "Open tasks", value: loading ? "—" : String(Math.max(0, (summary?.totalTasks ?? 0) - (summary?.completedTasks ?? 0))), detail: "across your workspace", icon: "◌", color: "text-[#8061df]", href: "/tasks" },
          { label: "Focus today", value: loading ? "—" : `${todayFocusMinutes}m`, detail: "completed focus time", icon: "◷", color: "text-[#1f9a74]", href: "/focus-stats" },
          { label: "All-time completion", value: loading ? "—" : `${summary?.completionRate ?? 0}%`, detail: `${summary?.completedTasks ?? 0} tasks completed`, icon: "↗", color: "text-[#cf8b2e]", href: "/analytics" },
        ].map((metric) => (
          <Link key={metric.label} href={metric.href} className={`${cardClass} block`}>
            <div className="flex items-start justify-between"><span className="text-xs font-medium text-[#7b8da5]">{metric.label}</span><span className={`flex h-9 w-9 items-center justify-center rounded-xl bg-[#f1f5fa] text-base ${metric.color}`} aria-hidden="true">{metric.icon}</span></div>
            <p className="mt-4 text-2xl font-semibold tracking-tight">{metric.value}</p>
            <p className="mt-1 text-xs text-[#7b8da5]">{metric.detail}</p>
          </Link>
        ))}
      </section>

      <div className="mt-6 grid gap-5 xl:grid-cols-[minmax(0,1.35fr)_minmax(300px,0.65fr)]">
        <section className={cardClass} aria-labelledby="priorities-heading">
          <div className="flex flex-wrap items-end justify-between gap-3">
            <div><p className="text-xs font-semibold uppercase tracking-[0.14em] text-[#7b8da5]">A thoughtful start</p><h2 id="priorities-heading" className="mt-1 text-lg font-semibold">Your priorities</h2></div>
            <Link href="/tasks" className="text-sm font-semibold text-[#1664d8] hover:text-[#0d4fac]">All tasks <span aria-hidden="true">→</span></Link>
          </div>
          {loading ? (
            <div className="mt-5 space-y-3" aria-label="Loading tasks">{[1, 2, 3].map((item) => <div key={item} className="h-[58px] animate-pulse rounded-xl bg-[#f1f5fa]" />)}</div>
          ) : openTasks.length === 0 ? (
            <div className="mt-5 rounded-xl border border-dashed border-[#cbd8e7] bg-[#f8fbff] p-6 text-center">
              <p className="text-sm font-medium">Your task list is clear.</p><p className="mt-1 text-xs text-[#7b8da5]">Capture a next step when you’re ready.</p>
              <Link href="/task-creation" className="mt-4 inline-flex rounded-lg bg-[#155fcf] px-4 py-2.5 text-sm font-semibold text-white">Add a task</Link>
            </div>
          ) : (
            <ul className="mt-4 divide-y divide-[#edf1f6]">
              {openTasks.slice(0, 5).map((task) => (
                <li key={task.id} className="group flex items-start gap-3 py-4 first:pt-3">
                  <button type="button" onClick={() => void handleToggleTask(task.id, false)} disabled={updatingTaskId === task.id} aria-label={`Complete ${task.title}`} aria-pressed={false} className="mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full border-2 border-[#b4c3d4] text-xs text-white transition hover:border-[#286be0] hover:bg-[#286be0] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#286be0] disabled:opacity-50">
                    {updatingTaskId === task.id ? "…" : ""}
                  </button>
                  <div className="min-w-0 flex-1"><p className="truncate text-sm font-medium">{task.title}</p><p className="mt-1 text-xs text-[#7b8da5]">{task.due_date ? `Due ${formatDueDate(task.due_date)}` : "No due date"}{task.priority === "high" && <span className="ml-2 rounded-full bg-[#fff1ec] px-2 py-0.5 text-[10px] font-medium text-[#c65a39]">High priority</span>}</p></div>
                  <span className="mt-2 h-2 w-2 shrink-0 rounded-full bg-[#286be0]" aria-hidden="true" />
                </li>
              ))}
            </ul>
          )}
        </section>

        <section className={cardClass} aria-labelledby="focus-trend-heading">
          <div className="flex items-start justify-between gap-3"><div><p className="text-xs font-semibold uppercase tracking-[0.14em] text-[#7b8da5]">Last 7 days</p><h2 id="focus-trend-heading" className="mt-1 text-lg font-semibold">Focus rhythm</h2></div><Link href="/focus-stats" className="text-sm font-semibold text-[#1664d8]">Details</Link></div>
          <p className="mt-4 text-3xl font-semibold tracking-tight">{loading ? "—" : `${weeklyFocus.reduce((sum, day) => sum + day.minutes, 0)}m`}<span className="ml-2 text-sm font-normal text-[#7b8da5]">focused</span></p>
          <div className="mt-5 flex h-28 items-end justify-between gap-2" role="img" aria-label="Completed focus minutes for each of the past seven days">
            {weeklyFocus.map((day) => {
              const height = day.minutes ? Math.max(8, (day.minutes / maxFocus) * 100) : 4;
              return <div key={dayKey(day.date)} className="flex h-full flex-1 flex-col items-center justify-end gap-2" title={`${day.minutes} focused minutes`}>
                <div className="flex h-full w-full items-end rounded-t-lg bg-[#eef3fb]"><div className={`progress-fill w-full rounded-t-lg ${day.minutes ? "bg-gradient-to-t from-[#286be0] to-[#6c8fe8]" : "bg-[#dce5f1]"}`} style={{ height: `${height}%` }} /></div>
                <span className="text-[10px] text-[#7b8da5]">{new Intl.DateTimeFormat(undefined, { weekday: "narrow" }).format(day.date)}</span>
              </div>;
            })}
          </div>
        </section>
      </div>

      <div className="mt-5 grid gap-5 xl:grid-cols-3">
        <section className={`${cardClass} xl:col-span-2`} aria-labelledby="timeline-heading">
          <div className="flex items-end justify-between gap-3"><div><p className="text-xs font-semibold uppercase tracking-[0.14em] text-[#7b8da5]">A little momentum</p><h2 id="timeline-heading" className="mt-1 text-lg font-semibold">Today’s activity</h2></div><span className="text-xs text-[#7b8da5]">From your workspace</span></div>
          {todayActivity.length ? <ol className="mt-5 space-y-4">{todayActivity.map((item) => <li key={item.id} className="flex items-start gap-3"><span className="mt-1 h-2.5 w-2.5 shrink-0 rounded-full bg-[#6c8fe8] ring-4 ring-[#eaf2ff]" /><div className="min-w-0 flex-1"><p className="text-sm font-medium">{item.label}</p><p className="mt-0.5 truncate text-xs text-[#7b8da5]">{item.detail}</p></div><time className="shrink-0 text-xs tabular-nums text-[#7b8da5]">{new Intl.DateTimeFormat(undefined, { hour: "numeric", minute: "2-digit" }).format(item.time)}</time></li>)}</ol> : <p className="mt-5 rounded-xl bg-[#f8fbff] p-4 text-sm text-[#7b8da5]">Your activity will appear here as you add tasks and complete focus sessions.</p>}
        </section>

        <section className={cardClass} aria-labelledby="upcoming-heading">
          <div className="flex items-end justify-between gap-2"><div><p className="text-xs font-semibold uppercase tracking-[0.14em] text-[#7b8da5]">Stay ahead</p><h2 id="upcoming-heading" className="mt-1 text-lg font-semibold">Upcoming</h2></div><Link href="/tasks-calendar" className="text-xs font-semibold text-[#1664d8]">Calendar</Link></div>
          {upcomingTasks.length ? <ul className="mt-4 space-y-3">{upcomingTasks.map((task) => <li key={task.id} className="flex items-start gap-3 border-b border-[#edf1f6] pb-3 last:border-0 last:pb-0"><span className="mt-1.5 h-2 w-2 shrink-0 rounded-full bg-[#f2a33a]" /><div className="min-w-0 flex-1"><p className="truncate text-sm font-medium">{task.title}</p><p className="mt-1 text-xs text-[#7b8da5]">{task.due_date ? formatDueDate(task.due_date) : "No deadline"}</p></div></li>)}</ul> : <p className="mt-4 text-sm text-[#7b8da5]">No upcoming task deadlines.</p>}
          <div className="mt-5 rounded-xl bg-gradient-to-br from-[#f1f6ff] to-[#f7f4ff] p-4">
            <p className="text-xs font-semibold uppercase tracking-[0.12em] text-[#6555b5]">A thought for today</p>
            <p className="mt-2 text-sm leading-6 text-[#40516b]">{motivationalMessages[messageIndex]}</p>
          </div>
          <Link href="/ai-chat" className="mt-4 inline-flex text-sm font-semibold text-[#1664d8]">Ask Zenvyx AI for a plan <span className="ml-2">→</span></Link>
        </section>
      </div>
      <p className="sr-only" aria-live="polite">{profile?.full_name ? `Workspace for ${profile.full_name}` : ""}</p>
    </AppShell>
  );
}
