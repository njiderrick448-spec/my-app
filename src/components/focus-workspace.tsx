"use client";

import Link from "next/link";
import { useCallback, useEffect, useMemo, useState } from "react";
import { AppShell } from "@/src/components/app-shell";
import { getDashboardSummary, type DashboardSummary } from "@/src/lib/analytics";
import { createFocusSession } from "@/src/lib/supabase/data";

const presets = [25, 45, 60];

function formatTime(seconds: number) {
  return `${Math.floor(seconds / 60).toString().padStart(2, "0")}:${(seconds % 60).toString().padStart(2, "0")}`;
}

function dateKey(value: string) {
  const date = new Date(value);
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
}

export function FocusWorkspace() {
  const [workMinutes, setWorkMinutes] = useState(25);
  const [breakMinutes, setBreakMinutes] = useState(5);
  const [durationDraft, setDurationDraft] = useState("25");
  const [breakDraft, setBreakDraft] = useState("5");
  const [seconds, setSeconds] = useState(25 * 60);
  const [running, setRunning] = useState(false);
  const [mode, setMode] = useState<"work" | "break">("work");
  const [showSettings, setShowSettings] = useState(false);
  const [summary, setSummary] = useState<DashboardSummary | null>(null);
  const [loadedAt, setLoadedAt] = useState<number | null>(null);
  const [notice, setNotice] = useState("");
  const [error, setError] = useState("");
  const [savingSession, setSavingSession] = useState(false);
  const [sessionSaved, setSessionSaved] = useState(false);

  const loadSummary = useCallback(async () => {
    try {
      const nextSummary = await getDashboardSummary();
      setSummary(nextSummary);
      setLoadedAt(Date.now());
    } catch (loadError) {
      setError(loadError instanceof Error ? loadError.message : "Focus history could not be loaded.");
    }
  }, []);

  useEffect(() => {
    const frame = window.requestAnimationFrame(() => {
      const stored = window.localStorage.getItem("zenvyx-focus-durations");
      if (stored) {
        try {
          const values = JSON.parse(stored) as { work?: number; break?: number };
          if (Number.isInteger(values.work) && values.work! >= 5 && values.work! <= 120) {
            setWorkMinutes(values.work!);
            setSeconds(values.work! * 60);
            setDurationDraft(String(values.work));
          }
          if (Number.isInteger(values.break) && values.break! >= 1 && values.break! <= 30) {
            setBreakMinutes(values.break!);
            setBreakDraft(String(values.break));
          }
        } catch {
          window.localStorage.removeItem("zenvyx-focus-durations");
        }
      }
      void loadSummary();
    });
    return () => window.cancelAnimationFrame(frame);
  }, [loadSummary]);

  useEffect(() => {
    if (!running) return;
    const timer = window.setTimeout(() => {
      const remaining = Math.max(0, seconds - 1);
      setSeconds(remaining);
      if (remaining > 0) return;

      setRunning(false);
      if (mode === "break") {
        setNotice("Break complete. You’re ready for another focused block.");
        return;
      }
      if (sessionSaved) return;

      setSavingSession(true);
      setSessionSaved(true);
      void createFocusSession(workMinutes)
        .then(({ error: saveError }) => {
          if (saveError) throw saveError;
          setNotice("Focus session complete and added to your history. Great work.");
          void loadSummary();
        })
        .catch((saveError: unknown) => {
          setError(saveError instanceof Error ? saveError.message : "Session finished, but could not be saved.");
          setSessionSaved(false);
        })
        .finally(() => setSavingSession(false));
    }, 1000);
    return () => window.clearTimeout(timer);
  }, [loadSummary, mode, running, seconds, sessionSaved, workMinutes]);

  const totalSeconds = (mode === "work" ? workMinutes : breakMinutes) * 60;
  const progress = totalSeconds > 0 ? (totalSeconds - seconds) / totalSeconds : 0;
  const circumference = 2 * Math.PI * 54;
  const todayKey = dateKey(new Date().toISOString());
  const todayMinutes = (summary?.focusSessions ?? [])
    .filter((session) => session.completed && dateKey(session.created_at) === todayKey)
    .reduce((total, session) => total + session.minutes, 0);
  const weeklySessions = useMemo(() => (summary?.focusSessions ?? []).filter((session) => {
    const date = new Date(session.created_at);
    return session.completed && loadedAt !== null && date.getTime() >= loadedAt - 7 * 24 * 60 * 60 * 1000;
  }), [loadedAt, summary]);
  const weeklyMinutes = weeklySessions.reduce((total, session) => total + session.minutes, 0);

  function chooseWorkDuration(minutes: number) {
    setWorkMinutes(minutes);
    setDurationDraft(String(minutes));
    setMode("work");
    setSeconds(minutes * 60);
    setRunning(false);
    setSessionSaved(false);
    setNotice("");
  }

  function saveDurations() {
    const work = Number(durationDraft);
    const rest = Number(breakDraft);
    if (!Number.isInteger(work) || work < 5 || work > 120 || !Number.isInteger(rest) || rest < 1 || rest > 30) {
      setError("Choose a work duration from 5 to 120 minutes and a break from 1 to 30 minutes.");
      return;
    }
    setError("");
    setWorkMinutes(work);
    setBreakMinutes(rest);
    setMode("work");
    setSeconds(work * 60);
    setRunning(false);
    setSessionSaved(false);
    window.localStorage.setItem("zenvyx-focus-durations", JSON.stringify({ work, break: rest }));
    setShowSettings(false);
    setNotice("Your focus durations are saved on this device.");
  }

  function startBreak() {
    setMode("break");
    setSeconds(breakMinutes * 60);
    setSessionSaved(false);
    setNotice("");
    setRunning(true);
  }

  async function toggleFullscreen() {
    try {
      if (document.fullscreenElement) await document.exitFullscreen();
      else await document.documentElement.requestFullscreen();
    } catch {
      setError("Fullscreen mode is not available in this browser.");
    }
  }

  return (
    <AppShell active="focus">
      <header className="flex flex-col gap-3 border-b border-[#dbe4ef] pb-6 sm:flex-row sm:items-end sm:justify-between">
        <div><p className="text-sm font-medium text-[#1664d8]">A little more room to think</p><h1 className="mt-2 text-3xl font-semibold tracking-tight sm:text-4xl">Focus</h1><p className="mt-2 text-sm text-[#60738c]">Choose one thing. Give it your attention. Let the timer hold the boundary.</p></div>
        <Link href="/focus-stats" className="text-sm font-semibold text-[#1664d8] hover:text-[#0d4fac]">View focus history <span aria-hidden="true">→</span></Link>
      </header>

      {notice && <p className="mt-4 text-sm text-[#2e8b61]" role="status">{notice}</p>}
      {error && <p className="mt-4 rounded-lg border border-[#f1c1bc] bg-[#fff7f6] p-3 text-sm text-[#8f2d24]" role="alert">{error}</p>}

      <div className="mt-6 grid items-start gap-5 xl:grid-cols-[minmax(0,1.35fr)_minmax(300px,0.65fr)]">
        <section className="relative overflow-hidden rounded-3xl bg-gradient-to-br from-[#172d54] via-[#183b72] to-[#3d3d8b] p-6 text-white shadow-[0_20px_48px_rgba(20,46,87,0.22)] sm:p-9" aria-labelledby="timer-heading">
          <div className="pointer-events-none absolute -right-20 -top-20 h-72 w-72 rounded-full bg-[#709eff]/10 blur-2xl" />
          <div className="relative flex items-start justify-between gap-4">
            <div><p className="text-xs font-semibold uppercase tracking-[0.16em] text-blue-200">{mode === "work" ? "Focus session" : "Rest and reset"}</p><h2 id="timer-heading" className="mt-2 text-xl font-semibold">{mode === "work" ? "Deep work" : "Short break"}</h2><p className="mt-1 text-sm text-blue-100/70">{mode === "work" ? `${workMinutes} minutes, at your pace` : `${breakMinutes} minutes to recharge`}</p></div>
            <button type="button" onClick={() => void toggleFullscreen()} className="rounded-lg border border-white/15 px-3 py-2 text-xs font-medium text-blue-100 transition hover:bg-white/10">Full screen</button>
          </div>
          <div className="relative my-8 flex justify-center sm:my-10">
            <div className="relative flex h-60 w-60 items-center justify-center sm:h-72 sm:w-72">
              <svg className="absolute inset-0 h-full w-full -rotate-90" viewBox="0 0 120 120" aria-hidden="true">
                <circle cx="60" cy="60" r="54" fill="none" stroke="rgba(255,255,255,0.12)" strokeWidth="2" />
                <circle cx="60" cy="60" r="54" fill="none" stroke="#92b9ff" strokeWidth="2.5" strokeLinecap="round" strokeDasharray={circumference} strokeDashoffset={circumference * (1 - progress)} className="transition-[stroke-dashoffset] duration-700" />
              </svg>
              <div className="text-center"><p className="text-5xl font-semibold tracking-tight tabular-nums sm:text-6xl" aria-live="off">{formatTime(seconds)}</p><p className="mt-3 text-[10px] font-semibold uppercase tracking-[0.2em] text-blue-200">{running ? "In progress" : seconds === 0 ? "Complete" : "Ready when you are"}</p></div>
            </div>
          </div>
          <div className="relative flex flex-wrap justify-center gap-3">
            <button type="button" onClick={() => { setError(""); setRunning((current) => !current); }} disabled={seconds === 0 || savingSession} className="min-w-32 rounded-xl bg-white px-5 py-3 text-sm font-semibold text-[#173c78] shadow-sm transition hover:-translate-y-0.5 hover:bg-blue-50 disabled:opacity-50">{running ? "Pause" : "Start session"}</button>
            <button type="button" onClick={() => { setRunning(false); setMode("work"); setSeconds(workMinutes * 60); setSessionSaved(false); setNotice(""); }} className="rounded-xl border border-white/20 bg-white/10 px-5 py-3 text-sm font-semibold text-white transition hover:bg-white/15">Reset</button>
            {mode === "work" && seconds === 0 && <button type="button" onClick={startBreak} className="rounded-xl border border-[#b8f1dc]/40 bg-[#b8f1dc]/15 px-5 py-3 text-sm font-semibold text-[#c8f8e6] transition hover:bg-[#b8f1dc]/25">Start break</button>}
          </div>
          <div className="relative mt-8 flex flex-wrap items-center justify-center gap-2">
            {presets.map((minutes) => <button key={minutes} type="button" onClick={() => chooseWorkDuration(minutes)} aria-pressed={workMinutes === minutes && mode === "work"} className={`rounded-full border px-3 py-1.5 text-xs transition ${workMinutes === minutes && mode === "work" ? "border-white/45 bg-white/15 text-white" : "border-white/15 text-blue-100/70 hover:border-white/30 hover:text-white"}`}>{minutes} min</button>)}
            <button type="button" onClick={() => setShowSettings((current) => !current)} className="rounded-full border border-white/15 px-3 py-1.5 text-xs text-blue-100/70 transition hover:border-white/30 hover:text-white" aria-expanded={showSettings}>Customize</button>
          </div>
          {showSettings && <div className="relative mx-auto mt-5 grid max-w-md gap-3 rounded-xl border border-white/15 bg-white/10 p-4 sm:grid-cols-[1fr_1fr_auto] sm:items-end">
            <label className="text-xs font-medium text-blue-100">Work minutes<input type="number" min={5} max={120} value={durationDraft} onChange={(event) => setDurationDraft(event.target.value)} className="mt-1.5 w-full rounded-lg border border-white/15 bg-[#172d54] px-3 py-2 text-sm text-white outline-none focus:border-blue-200" /></label>
            <label className="text-xs font-medium text-blue-100">Break minutes<input type="number" min={1} max={30} value={breakDraft} onChange={(event) => setBreakDraft(event.target.value)} className="mt-1.5 w-full rounded-lg border border-white/15 bg-[#172d54] px-3 py-2 text-sm text-white outline-none focus:border-blue-200" /></label>
            <button type="button" onClick={saveDurations} className="rounded-lg bg-white px-3 py-2 text-xs font-semibold text-[#173c78]">Save</button>
          </div>}
        </section>

        <aside className="space-y-5">
          <section className="rounded-2xl border border-[#dbe4ef] bg-white p-5 shadow-sm sm:p-6">
            <p className="text-xs font-semibold uppercase tracking-[0.14em] text-[#7b8da5]">Your focus, lately</p>
            <div className="mt-5 grid grid-cols-2 gap-4">
              <div><p className="text-2xl font-semibold">{todayMinutes}<span className="ml-1 text-sm font-medium text-[#7b8da5]">min</span></p><p className="mt-1 text-xs text-[#7b8da5]">Today</p></div>
              <div><p className="text-2xl font-semibold">{weeklySessions.length}</p><p className="mt-1 text-xs text-[#7b8da5]">Sessions this week</p></div>
            </div>
            <div className="mt-5 rounded-xl bg-[#f5f8fc] p-4"><p className="text-xs text-[#7b8da5]">Last 7 days</p><p className="mt-1 text-lg font-semibold">{weeklyMinutes} minutes</p><div className="mt-3 h-2 overflow-hidden rounded-full bg-[#e1e9f4]"><div className="progress-fill h-full rounded-full bg-gradient-to-r from-[#286be0] to-[#7b65df]" style={{ width: `${Math.min(100, weeklyMinutes / 600 * 100)}%` }} /></div></div>
          </section>
          <section className="rounded-2xl border border-[#dbe4ef] bg-white p-5 shadow-sm sm:p-6">
            <div className="flex items-center justify-between"><div><p className="text-xs font-semibold uppercase tracking-[0.14em] text-[#7b8da5]">Recent work</p><h2 className="mt-1 text-base font-semibold">Session history</h2></div><Link href="/focus-stats" className="text-xs font-semibold text-[#1664d8]">All history</Link></div>
            <div className="mt-4 space-y-3">
              {(summary?.focusSessions ?? []).filter((session) => session.completed).slice(0, 4).map((session) => <div key={session.id} className="flex items-center justify-between gap-3 border-b border-[#edf1f6] pb-3 last:border-0 last:pb-0"><span className="text-sm font-medium">{session.minutes} minute session</span><time className="text-xs text-[#7b8da5]">{new Intl.DateTimeFormat(undefined, { month: "short", day: "numeric" }).format(new Date(session.created_at))}</time></div>)}
              {!summary?.focusSessions.some((session) => session.completed) && <p className="rounded-xl bg-[#f8fbff] p-3 text-xs leading-5 text-[#7b8da5]">Completed sessions will show up here and count toward your focus stats.</p>}
            </div>
          </section>
          <p className="rounded-xl border border-[#dbe4ef] bg-white p-4 text-xs leading-5 text-[#7b8da5]">Focus sessions are saved when the timer reaches zero. This browser does not play audio or keep timers running after the page is closed.</p>
        </aside>
      </div>
    </AppShell>
  );
}
