import { createClient } from "@/src/lib/supabase/client";
import { getCurrentUser } from "@/src/lib/supabase/data";

export type DashboardSummary = {
  totalTasks: number;
  completedTasks: number;
  completionRate: number;
  focusMinutes: number;
  upcomingEvents: Array<{
    title: string;
    start: string | null;
    end: string | null;
  }>;
  recentTasks: Array<{
    id: string;
    title: string;
    due_date: string | null;
    status: string | null;
    priority: string | null;
    description: string | null;
    created_at: string;
  }>;
  focusSessions: Array<{
    id: string;
    minutes: number;
    completed: boolean;
    created_at: string;
  }>;
};

export async function getDashboardSummary(): Promise<DashboardSummary> {
  const user = await getCurrentUser();
  if (!user) throw new Error("Sign in to view your workspace activity.");

  const supabase = createClient();
  const now = new Date();
  const focusRangeStart = new Date(now.getTime() - 30 * 24 * 60 * 60 * 1000).toISOString();

  const [tasksRes, completedRes, focusRes, eventsRes] = await Promise.all([
    supabase
      .from("tasks")
      .select("id, title, description, due_date, status, priority, created_at", { count: "exact" })
      .eq("user_id", user.id)
      .order("created_at", { ascending: false })
      .limit(100),
    supabase
      .from("tasks")
      .select("id", { count: "exact", head: true })
      .eq("user_id", user.id)
      .eq("status", "done"),
    supabase
      .from("focus_sessions")
      .select("id, minutes, completed, created_at")
      .eq("user_id", user.id)
      .gte("created_at", focusRangeStart)
      .order("created_at", { ascending: false })
      .limit(100),
    supabase
      .from("calendar_events")
      .select("title, start_at, end_at")
      .eq("user_id", user.id)
      .gte("start_at", now.toISOString())
      .order("start_at", { ascending: true })
      .limit(5),
  ]);

  const queryError = tasksRes.error ?? completedRes.error ?? focusRes.error ?? eventsRes.error;
  if (queryError) throw queryError;

  const tasks = tasksRes.data ?? [];
  const focusSessions = focusRes.data ?? [];
  const events = eventsRes.data ?? [];
  const totalTasks = tasksRes.count ?? 0;
  const completedTasks = completedRes.count ?? 0;
  const completionRate = totalTasks === 0 ? 0 : Math.round((completedTasks / totalTasks) * 100);
  const focusMinutes = focusSessions.reduce(
    (sum, session) => sum + (session.completed ? Number(session.minutes ?? 0) : 0),
    0,
  );

  return {
    totalTasks,
    completedTasks,
    completionRate,
    focusMinutes,
    upcomingEvents: events.map((event) => ({
      title: event.title ?? "Untitled event",
      start: event.start_at,
      end: event.end_at,
    })),
    recentTasks: tasks.map((task) => ({
      id: task.id,
      title: task.title ?? "Untitled task",
      due_date: task.due_date ?? null,
      status: task.status ?? null,
      priority: task.priority ?? "medium",
      description: task.description ?? null,
      created_at: task.created_at,
    })),
    focusSessions: focusSessions.map((session) => ({
      id: session.id,
      minutes: Number(session.minutes ?? 0),
      completed: session.completed,
      created_at: session.created_at,
    })),
  };
}
