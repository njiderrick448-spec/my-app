"use client";

import Link from "next/link";
import { useCallback, useEffect, useMemo, useState, type FormEvent } from "react";
import { AppShell } from "@/src/components/app-shell";
import {
  createTask,
  deleteTask,
  getTasks,
  toggleTask,
  updateTask,
  type TaskPriority,
  type UserTask,
} from "@/src/lib/supabase/data";

type TaskView = "list" | "board" | "calendar";
type TaskFilter = "all" | "today" | "upcoming" | "completed";

const priorityOptions: Array<{ value: TaskPriority; label: string }> = [
  { value: "high", label: "High" },
  { value: "medium", label: "Medium" },
  { value: "low", label: "Low" },
];

function localDateKey(date: Date) {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
}

function prettyDate(value: string) {
  const date = new Date(`${value}T00:00:00`);
  return Number.isNaN(date.getTime())
    ? value
    : new Intl.DateTimeFormat(undefined, { month: "short", day: "numeric", year: "numeric" }).format(date);
}

function getTaskError(error: unknown, fallback: string) {
  return error instanceof Error ? error.message : fallback;
}

function TaskEditor({
  task,
  saving,
  onCancel,
  onSave,
}: {
  task: UserTask | null;
  saving: boolean;
  onCancel: () => void;
  onSave: (values: { title: string; description: string; due_date: string; priority: TaskPriority }) => void;
}) {
  const [title, setTitle] = useState(task?.title ?? "");
  const [description, setDescription] = useState(task?.description ?? "");
  const [dueDate, setDueDate] = useState(task?.due_date ?? "");
  const [priority, setPriority] = useState<TaskPriority>(task?.priority ?? "medium");

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!title.trim()) return;
    onSave({ title: title.trim(), description: description.trim(), due_date: dueDate, priority });
  }

  return (
    <form onSubmit={submit} className="mt-5 rounded-2xl border border-[#b9d2f4] bg-[#f7faff] p-4 sm:p-5">
      <div className="flex items-start justify-between gap-3">
        <div><p className="text-xs font-semibold uppercase tracking-[0.12em] text-[#1664d8]">{task ? "Edit task" : "Quick capture"}</p><h2 className="mt-1 text-lg font-semibold">{task ? "Update the details" : "What needs your attention?"}</h2></div>
        <button type="button" onClick={onCancel} className="rounded-lg px-2 py-1 text-sm text-[#7b8da5] hover:bg-white" aria-label="Close task form">✕</button>
      </div>
      <div className="mt-4 grid gap-3 sm:grid-cols-2">
        <label className="text-xs font-semibold text-[#48627e] sm:col-span-2">Task title
          <input autoFocus required maxLength={160} value={title} onChange={(event) => setTitle(event.target.value)} placeholder="Write the next clear step" className="mt-1.5 w-full rounded-lg border border-[#dbe4ef] bg-white px-3 py-2.5 text-sm outline-none transition focus:border-[#5b9bea] focus:ring-4 focus:ring-[#5b9bea]/15" />
        </label>
        <label className="text-xs font-semibold text-[#48627e] sm:col-span-2">Description
          <textarea maxLength={2000} rows={2} value={description} onChange={(event) => setDescription(event.target.value)} placeholder="Add a little context (optional)" className="mt-1.5 w-full resize-y rounded-lg border border-[#dbe4ef] bg-white px-3 py-2.5 text-sm outline-none transition focus:border-[#5b9bea] focus:ring-4 focus:ring-[#5b9bea]/15" />
        </label>
        <label className="text-xs font-semibold text-[#48627e]">Deadline
          <input type="date" value={dueDate} onChange={(event) => setDueDate(event.target.value)} className="mt-1.5 w-full rounded-lg border border-[#dbe4ef] bg-white px-3 py-2.5 text-sm text-[#48627e] outline-none focus:border-[#5b9bea]" />
        </label>
        <label className="text-xs font-semibold text-[#48627e]">Priority
          <select value={priority} onChange={(event) => setPriority(event.target.value as TaskPriority)} className="mt-1.5 w-full rounded-lg border border-[#dbe4ef] bg-white px-3 py-2.5 text-sm text-[#48627e] outline-none focus:border-[#5b9bea]">
            {priorityOptions.map((option) => <option key={option.value} value={option.value}>{option.label}</option>)}
          </select>
        </label>
      </div>
      <div className="mt-4 flex flex-wrap items-center gap-3">
        <button type="submit" disabled={saving || !title.trim()} className="rounded-lg bg-[#155fcf] px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-[#0d4fac] disabled:cursor-not-allowed disabled:opacity-60">{saving ? "Saving…" : task ? "Save changes" : "Create task"}</button>
        <button type="button" onClick={onCancel} className="rounded-lg px-3 py-2.5 text-sm font-medium text-[#60738c] hover:bg-white">Cancel</button>
      </div>
    </form>
  );
}

export function TasksWorkspace({
  initialView = "list",
  initialEditorOpen = false,
}: {
  initialView?: TaskView;
  initialEditorOpen?: boolean;
}) {
  const [tasks, setTasks] = useState<UserTask[]>([]);
  const [filter, setFilter] = useState<TaskFilter>("all");
  const [view, setView] = useState<TaskView>(initialView);
  const [query, setQuery] = useState("");
  const [editorOpen, setEditorOpen] = useState(initialEditorOpen);
  const [editingTask, setEditingTask] = useState<UserTask | null>(null);
  const [month, setMonth] = useState(() => new Date(new Date().getFullYear(), new Date().getMonth(), 1));
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [mutatingTaskId, setMutatingTaskId] = useState<string | null>(null);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  const loadTasks = useCallback(async () => {
    try {
      setTasks(await getTasks());
    } catch (loadError) {
      setError(getTaskError(loadError, "Your tasks could not be loaded."));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    const timer = window.setTimeout(() => { void loadTasks(); }, 0);
    return () => window.clearTimeout(timer);
  }, [loadTasks]);

  const today = localDateKey(new Date());
  const completedCount = tasks.filter((task) => task.status === "done").length;
  const visibleTasks = useMemo(() => {
    const search = query.trim().toLocaleLowerCase();
    return tasks
      .filter((task) => {
        if (filter === "completed" && task.status !== "done") return false;
        if (filter === "today" && task.due_date !== today) return false;
        if (filter === "upcoming" && (!task.due_date || task.due_date <= today || task.status === "done")) return false;
        if (search && !`${task.title} ${task.description ?? ""}`.toLocaleLowerCase().includes(search)) return false;
        return true;
      })
      .sort((left, right) => {
        if (left.status !== right.status) return left.status === "done" ? 1 : -1;
        return (left.due_date ?? "9999-12-31").localeCompare(right.due_date ?? "9999-12-31");
      });
  }, [filter, query, tasks, today]);

  async function saveTask(values: { title: string; description: string; due_date: string; priority: TaskPriority }) {
    setSaving(true);
    setError("");
    try {
      const input = {
        title: values.title,
        description: values.description,
        due_date: values.due_date || null,
        priority: values.priority,
      };
      if (editingTask) {
        const { data, error: saveError } = await updateTask(editingTask.id, input);
        if (saveError) throw saveError;
        if (!data) throw new Error("The updated task was not returned.");
        setTasks((current) => current.map((task) => task.id === editingTask.id ? { ...task, ...data } : task));
        setNotice("Task updated.");
      } else {
        const { data, error: saveError } = await createTask(input);
        if (saveError) throw saveError;
        if (!data) throw new Error("The new task was not returned.");
        setTasks((current) => [data, ...current]);
        setNotice("Task created.");
      }
      setEditingTask(null);
      setEditorOpen(false);
    } catch (saveError) {
      setError(getTaskError(saveError, "The task could not be saved."));
    } finally {
      setSaving(false);
    }
  }

  async function handleToggle(task: UserTask) {
    setMutatingTaskId(task.id);
    setError("");
    try {
      const { data, error: updateError } = await toggleTask(task.id, task.status === "done");
      if (updateError) throw updateError;
      if (!data) throw new Error("The task could not be updated.");
      setTasks((current) => current.map((item) => item.id === task.id ? { ...item, status: data.status, done: data.status === "done" } : item));
      setNotice(data.status === "done" ? "Task complete. Nice work." : "Task reopened.");
    } catch (updateError) {
      setError(getTaskError(updateError, "The task could not be updated."));
    } finally {
      setMutatingTaskId(null);
    }
  }

  async function handleDelete(task: UserTask) {
    if (!window.confirm(`Delete "${task.title}"? This cannot be undone.`)) return;
    setMutatingTaskId(task.id);
    setError("");
    try {
      const { error: deleteError } = await deleteTask(task.id);
      if (deleteError) throw deleteError;
      setTasks((current) => current.filter((item) => item.id !== task.id));
      setNotice("Task deleted.");
      if (editingTask?.id === task.id) {
        setEditingTask(null);
        setEditorOpen(false);
      }
    } catch (deleteError) {
      setError(getTaskError(deleteError, "The task could not be deleted."));
    } finally {
      setMutatingTaskId(null);
    }
  }

  function moveTask(taskId: string, targetDone: boolean) {
    const task = tasks.find((item) => item.id === taskId);
    if (task && (task.status === "done") !== targetDone) void handleToggle(task);
  }

  function beginEdit(task: UserTask) {
    setEditingTask(task);
    setEditorOpen(true);
    setNotice("");
  }

  const taskRow = (task: UserTask) => {
    const done = task.status === "done";
    return (
      <article key={task.id} className="group flex items-start gap-3 border-b border-[#edf1f6] py-4 last:border-b-0">
        <button type="button" onClick={() => void handleToggle(task)} disabled={mutatingTaskId === task.id} aria-label={`${done ? "Reopen" : "Complete"} ${task.title}`} aria-pressed={done} className={`mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full border-2 text-xs transition focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#286be0] ${done ? "border-[#286be0] bg-[#286be0] text-white" : "border-[#b4c3d4] hover:border-[#286be0]"} disabled:opacity-50`}>
          {done ? "✓" : mutatingTaskId === task.id ? "…" : ""}
        </button>
        <div className="min-w-0 flex-1">
          <p className={`text-sm font-medium ${done ? "text-[#7b8da5] line-through" : "text-[#243b5a]"}`}>{task.title}</p>
          {task.description && <p className="mt-1 line-clamp-2 text-xs leading-5 text-[#7b8da5]">{task.description}</p>}
          <div className="mt-2 flex flex-wrap items-center gap-2 text-[11px] text-[#7b8da5]">
            <span>{task.due_date ? `Due ${prettyDate(task.due_date)}` : "No deadline"}</span>
            <span className={`rounded-full px-2 py-0.5 font-medium capitalize ${task.priority === "high" ? "bg-[#fff1ec] text-[#c65a39]" : task.priority === "medium" ? "bg-[#fff8e9] text-[#9b6b16]" : "bg-[#f1f5fa] text-[#60738c]"}`}>{task.priority ?? "medium"}</span>
          </div>
        </div>
        <div className="flex shrink-0 gap-1">
          <button type="button" onClick={() => beginEdit(task)} aria-label={`Edit ${task.title}`} className="rounded-lg px-2 py-1.5 text-xs font-medium text-[#60738c] transition hover:bg-[#f1f5fa] hover:text-[#155fcf]">Edit</button>
          <button type="button" onClick={() => void handleDelete(task)} disabled={mutatingTaskId === task.id} aria-label={`Delete ${task.title}`} className="rounded-lg px-2 py-1.5 text-xs font-medium text-[#9a6a6a] transition hover:bg-[#fff1ec] hover:text-[#ad4538] disabled:opacity-50">Delete</button>
        </div>
      </article>
    );
  };

  function renderCalendar() {
    const firstOfMonth = new Date(month.getFullYear(), month.getMonth(), 1);
    const offset = (firstOfMonth.getDay() + 6) % 7;
    const gridStart = new Date(month.getFullYear(), month.getMonth(), 1 - offset);
    const days = Array.from({ length: 42 }, (_, index) => {
      const date = new Date(gridStart);
      date.setDate(gridStart.getDate() + index);
      return date;
    });

    return (
      <section className="mt-5 rounded-2xl border border-[#dbe4ef] bg-white p-4 shadow-sm sm:p-6" aria-label="Tasks calendar">
        <div className="flex items-center justify-between gap-3">
          <h2 className="text-lg font-semibold">{new Intl.DateTimeFormat(undefined, { month: "long", year: "numeric" }).format(month)}</h2>
          <div className="flex gap-2">
            <button type="button" onClick={() => setMonth((current) => new Date(current.getFullYear(), current.getMonth() - 1, 1))} aria-label="Previous month" className="rounded-lg border border-[#dbe4ef] px-3 py-2 text-sm hover:bg-[#f5f8fc]">←</button>
            <button type="button" onClick={() => setMonth(new Date(new Date().getFullYear(), new Date().getMonth(), 1))} className="rounded-lg border border-[#dbe4ef] px-3 py-2 text-xs font-medium hover:bg-[#f5f8fc]">Today</button>
            <button type="button" onClick={() => setMonth((current) => new Date(current.getFullYear(), current.getMonth() + 1, 1))} aria-label="Next month" className="rounded-lg border border-[#dbe4ef] px-3 py-2 text-sm hover:bg-[#f5f8fc]">→</button>
          </div>
        </div>
        <div className="mt-5 grid grid-cols-7 border-l border-t border-[#edf1f6]">
          {["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"].map((weekday) => <div key={weekday} className="border-b border-r border-[#edf1f6] bg-[#f8fbff] px-1 py-2 text-center text-[10px] font-semibold text-[#7b8da5] sm:px-2 sm:text-xs">{weekday}</div>)}
          {days.map((date) => {
            const key = localDateKey(date);
            const dayTasks = visibleTasks.filter((task) => task.due_date === key);
            const inMonth = date.getMonth() === month.getMonth();
            return <div key={key} className={`min-h-[82px] border-b border-r border-[#edf1f6] p-1 sm:min-h-[110px] sm:p-2 ${inMonth ? "bg-white" : "bg-[#f8fbff]"}`}>
              <span className={`text-[10px] sm:text-xs ${inMonth ? "font-medium text-[#48627e]" : "text-[#b4c3d4]"}`}>{date.getDate()}</span>
              <div className="mt-1 space-y-1">
                {dayTasks.slice(0, 2).map((task) => <button key={task.id} type="button" onClick={() => beginEdit(task)} className={`block w-full truncate rounded px-1 py-1 text-left text-[9px] sm:text-[10px] ${task.status === "done" ? "bg-[#eaf7f0] text-[#428063] line-through" : "bg-[#eaf2ff] text-[#155fcf]"}`}>{task.title}</button>)}
                {dayTasks.length > 2 && <span className="block text-[9px] text-[#7b8da5]">+{dayTasks.length - 2} more</span>}
              </div>
            </div>;
          })}
        </div>
      </section>
    );
  }

  return (
    <AppShell active="tasks">
      <header className="flex flex-col gap-4 border-b border-[#dbe4ef] pb-6 sm:flex-row sm:items-end sm:justify-between">
        <div><p className="text-sm font-medium text-[#1664d8]">A calmer way to move things forward</p><h1 className="mt-2 text-3xl font-semibold tracking-tight sm:text-4xl">Tasks</h1><p className="mt-2 text-sm text-[#60738c]">{completedCount} of {tasks.length} tasks complete. Keep the next step visible.</p></div>
        <button type="button" onClick={() => { setEditingTask(null); setEditorOpen((current) => !current); setNotice(""); }} className="inline-flex w-fit items-center gap-2 rounded-xl bg-gradient-to-r from-[#286be0] to-[#6756dc] px-4 py-3 text-sm font-semibold text-white shadow-[0_8px_20px_rgba(54,96,206,0.2)] transition hover:-translate-y-0.5 hover:shadow-lg"><span aria-hidden="true">＋</span>New task</button>
      </header>

      {editorOpen && <TaskEditor key={editingTask?.id ?? "new"} task={editingTask} saving={saving} onCancel={() => { setEditorOpen(false); setEditingTask(null); }} onSave={(values) => void saveTask(values)} />}
      {notice && <p className="mt-4 text-sm text-[#2e8b61]" role="status">{notice}</p>}
      {error && <div className="mt-4 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[#f1c1bc] bg-[#fff7f6] p-3 text-sm text-[#8f2d24]" role="alert"><span>{error}</span><button type="button" onClick={() => { setLoading(true); setError(""); void loadTasks(); }} className="font-semibold underline">Retry</button></div>}

      <section className="mt-6 rounded-2xl border border-[#dbe4ef] bg-white p-4 shadow-sm sm:p-5" aria-label="Task filters and views">
        <div className="flex flex-col gap-4 xl:flex-row xl:items-center xl:justify-between">
          <div className="flex gap-1 overflow-x-auto">
            {([
              ["all", "All tasks"],
              ["today", "Today"],
              ["upcoming", "Upcoming"],
              ["completed", "Completed"],
            ] as const).map(([key, label]) => <button key={key} type="button" onClick={() => setFilter(key)} aria-pressed={filter === key} className={`shrink-0 rounded-lg px-3 py-2 text-xs font-semibold transition ${filter === key ? "bg-[#eaf2ff] text-[#155fcf]" : "text-[#7b8da5] hover:bg-[#f5f8fc]"}`}>{label}</button>)}
          </div>
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
            <label className="flex items-center gap-2 rounded-lg border border-[#dbe4ef] px-3 py-2 text-sm text-[#7b8da5] focus-within:border-[#5b9bea]">
              <span aria-hidden="true">⌕</span><span className="sr-only">Search tasks</span>
              <input value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Search tasks" className="w-full min-w-0 bg-transparent text-sm text-[#243b5a] outline-none sm:w-44" />
              {query && <button type="button" onClick={() => setQuery("")} aria-label="Clear task search" className="text-lg leading-none">×</button>}
            </label>
            <div className="flex rounded-lg bg-[#f1f5fa] p-1" aria-label="Task view">
              {(["list", "board", "calendar"] as const).map((option) => <button key={option} type="button" onClick={() => setView(option)} aria-pressed={view === option} className={`rounded-md px-3 py-1.5 text-xs font-semibold capitalize transition ${view === option ? "bg-white text-[#155fcf] shadow-sm" : "text-[#7b8da5] hover:text-[#243b5a]"}`}>{option}</button>)}
            </div>
          </div>
        </div>
      </section>

      {loading ? <div className="mt-5 space-y-3" aria-label="Loading tasks">{[1, 2, 3].map((item) => <div key={item} className="h-20 animate-pulse rounded-2xl bg-[#eaf0f7]" />)}</div> : view === "calendar" ? renderCalendar() : view === "board" ? (
        <div className="mt-5 grid gap-5 lg:grid-cols-2">
          {([
            ["pending", "To do"],
            ["done", "Completed"],
          ] as const).map(([status, title]) => {
            const laneTasks = visibleTasks.filter((task) => (task.status === "done" ? "done" : "pending") === status);
            return <section key={status} onDragOver={(event) => event.preventDefault()} onDrop={(event) => { event.preventDefault(); const taskId = event.dataTransfer.getData("text/task-id"); if (taskId) moveTask(taskId, status === "done"); }} className="min-h-64 rounded-2xl border border-[#dbe4ef] bg-[#f8fbff] p-4 sm:p-5">
              <div className="flex items-center justify-between"><h2 className="text-sm font-semibold">{title}</h2><span className="rounded-full bg-white px-2.5 py-1 text-xs text-[#7b8da5]">{laneTasks.length}</span></div>
              <div className="mt-3 space-y-3">{laneTasks.map((task) => <article key={task.id} draggable onDragStart={(event) => event.dataTransfer.setData("text/task-id", task.id)} className="motion-lift rounded-xl border border-[#dbe4ef] bg-white p-4 shadow-sm">
                <div className="flex items-start gap-3"><button type="button" onClick={() => void handleToggle(task)} aria-label={`${status === "done" ? "Reopen" : "Complete"} ${task.title}`} className={`mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full border-2 text-xs ${status === "done" ? "border-[#286be0] bg-[#286be0] text-white" : "border-[#b4c3d4]"}`}>{status === "done" ? "✓" : ""}</button><div className="min-w-0 flex-1"><p className={`text-sm font-medium ${status === "done" ? "line-through text-[#7b8da5]" : ""}`}>{task.title}</p><p className="mt-2 text-xs text-[#7b8da5]">{task.due_date ? prettyDate(task.due_date) : "No deadline"} · {task.priority ?? "medium"} priority</p></div></div>
                <div className="mt-3 flex justify-end gap-3"><button type="button" onClick={() => beginEdit(task)} className="text-xs font-medium text-[#155fcf]">Edit</button><button type="button" onClick={() => void handleDelete(task)} className="text-xs font-medium text-[#9a6a6a]">Delete</button></div>
              </article>)}
              {!laneTasks.length && <p className="rounded-xl border border-dashed border-[#dbe4ef] bg-white p-5 text-center text-sm text-[#7b8da5]">Drop a task here or add a new one.</p>}</div>
            </section>;
          })}
        </div>
      ) : (
        <section className="mt-5 rounded-2xl border border-[#dbe4ef] bg-white p-4 shadow-sm sm:p-6" aria-label="Task list">
          {visibleTasks.length ? visibleTasks.map(taskRow) : <div className="py-12 text-center"><div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-[#eaf2ff] text-xl text-[#286be0]" aria-hidden="true">✓</div><h2 className="mt-4 text-base font-semibold">{query ? "No matching tasks" : filter === "completed" ? "No completed tasks yet" : "Nothing on this list"}</h2><p className="mt-1 text-sm text-[#7b8da5]">{query ? "Try another search or clear the current filter." : "Capture a small, clear next step to get moving."}</p>{!query && filter !== "completed" && <button type="button" onClick={() => { setEditingTask(null); setEditorOpen(true); }} className="mt-4 rounded-lg bg-[#155fcf] px-4 py-2.5 text-sm font-semibold text-white">Create a task</button>}</div>}
        </section>
      )}

      <aside className="mt-5 flex flex-col gap-4 rounded-2xl border border-[#dbe4ef] bg-gradient-to-r from-[#f3f7ff] to-[#f8f6ff] p-5 sm:flex-row sm:items-center sm:justify-between">
        <div><h2 className="text-sm font-semibold">Need help planning what comes next?</h2><p className="mt-1 text-xs text-[#60738c]">Ask Zenvyx AI to use your current task list and help you choose a next step.</p></div>
        <Link href="/ai-chat" className="inline-flex w-fit shrink-0 items-center gap-2 rounded-lg bg-white px-3 py-2.5 text-sm font-semibold text-[#155fcf] shadow-sm transition hover:-translate-y-0.5">Open AI workspace <span aria-hidden="true">→</span></Link>
      </aside>
    </AppShell>
  );
}

export function TaskCreationWorkspace() {
  return <TasksWorkspace initialEditorOpen />;
}
