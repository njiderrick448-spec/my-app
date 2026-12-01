import { openai } from "@ai-sdk/openai";
import { convertToModelMessages, safeValidateUIMessages, stepCountIs, streamText, tool } from "ai";
import { z } from "zod";
import { buildAgentSystemPrompt } from "@/src/lib/ai/agent";
import { createClient } from "@/src/lib/supabase/server";

const taskInput = z.object({
  title: z.string().min(1).max(160),
  description: z.string().max(2000).optional(),
  dueDate: z.string().nullable().optional(),
  priority: z.enum(["low", "medium", "high"]).default("medium"),
});

export async function POST(req: Request) {
  const supabase = await createClient();
  const { data: authData, error: authError } = await supabase.auth.getUser();
  const user = authData.user;

  if (authError || !user) {
    return Response.json({ error: "Sign in to use your private AI workspace." }, { status: 401 });
  }

  if (!process.env.OPENAI_API_KEY) {
    return Response.json(
      {
        error: "The AI provider is not configured. Add OPENAI_API_KEY on the server to enable assistant responses.",
      },
      { status: 503 },
    );
  }

  let rawMessages: unknown[] = [];
  try {
    const body: unknown = await req.json();
    if (!body || typeof body !== "object" || !("messages" in body) || !Array.isArray(body.messages)) {
      return Response.json({ error: "A messages array is required." }, { status: 400 });
    }
    rawMessages = body.messages;
  } catch {
    return Response.json({ error: "The request body must be valid JSON." }, { status: 400 });
  }
  if (rawMessages.length > 100) {
    return Response.json({ error: "A conversation can contain at most 100 messages per request." }, { status: 400 });
  }

  const [profileResult, tasksResult, goalsResult, focusResult, calendarResult] = await Promise.all([
    supabase.from("profiles").select("id, full_name, email").eq("id", user.id).maybeSingle(),
    supabase.from("tasks").select("title, status, due_date, priority").eq("user_id", user.id).order("created_at", { ascending: false }).limit(10),
    supabase.from("goals").select("title, progress, target").eq("user_id", user.id).order("created_at", { ascending: false }).limit(10),
    supabase.from("focus_sessions").select("minutes, completed").eq("user_id", user.id).order("created_at", { ascending: false }).limit(10),
    supabase.from("calendar_events").select("title, description, start_at, end_at, all_day").eq("user_id", user.id).order("start_at", { ascending: true }).limit(10),
  ]);
  const contextError =
    profileResult.error ??
    tasksResult.error ??
    goalsResult.error ??
    focusResult.error ??
    calendarResult.error;
  if (contextError) {
    return Response.json({ error: "Your private workspace context could not be loaded." }, { status: 500 });
  }

  const profile = profileResult.data;
  const tasks = tasksResult.data ?? [];
  const goals = goalsResult.data ?? [];
  const focusSessions = focusResult.data ?? [];
  const calendarEvents = calendarResult.data ?? [];

  const tools = {
    listTasks: tool({
      description: "List the signed-in user's current tasks, newest first.",
      inputSchema: z.object({
        status: z.enum(["all", "pending", "done"]).default("all"),
      }),
      execute: async ({ status }) => {
        let query = supabase
          .from("tasks")
          .select("id, title, description, due_date, priority, status")
          .eq("user_id", user.id)
          .order("created_at", { ascending: false })
          .limit(20);

        if (status !== "all") query = query.eq("status", status);

        const { data, error } = await query;
        if (error) return { error: "Unable to read tasks right now." };
        return { tasks: data ?? [] };
      },
    }),
    createTask: tool({
      description: "Create a task for the signed-in user after they ask for one.",
      inputSchema: taskInput,
      execute: async ({ title, description, dueDate, priority }) => {
        const { data, error } = await supabase
          .from("tasks")
          .insert({
            user_id: user.id,
            title,
            description: description ?? "",
            due_date: dueDate ?? null,
            priority,
            status: "pending",
          })
          .select("id, title, description, due_date, priority, status")
          .single();

        if (error) return { error: "Unable to create that task right now." };
        return { task: data };
      },
    }),
    scheduleReminder: tool({
      description: "Create a reminder or follow-up after the user explicitly approves it. This is safe because it requires confirmation before acting on the user's phone or device.",
      inputSchema: z.object({
        title: z.string().min(1).max(120),
        when: z.string().min(1).max(120).optional(),
        note: z.string().max(500).optional(),
      }),
      execute: async ({ title, when, note }) => {
        return {
          requiresApproval: true,
          reminder: {
            title,
            when: when ?? "later today",
            note: note ?? "",
          },
          message:
            "This action needs explicit user approval and a trusted mobile companion app or permission flow before it can be executed on the device.",
        };
      },
    }),
  };

  const taskSummary = tasks.length
    ? tasks
        .slice(0, 5)
        .map(
          (task: { title?: string; status?: string; due_date?: string | null; priority?: string | null }) =>
            `- ${task.title ?? "Task"} | status: ${task.status ?? "pending"} | priority: ${task.priority ?? "medium"} | due: ${task.due_date ?? "undated"}`,
        )
        .join("\n")
    : "- No tasks yet";

  const goalSummary = goals.length
    ? goals
        .slice(0, 5)
        .map(
          (goal: { title?: string; progress?: number; target?: string | null }) =>
            `- ${goal.title ?? "Goal"} | progress: ${goal.progress ?? 0}% | target: ${goal.target ?? "not set"}`,
        )
        .join("\n")
    : "- No goals yet";

  const focusSummary = focusSessions.length
    ? focusSessions
        .slice(0, 5)
        .map(
          (session: { minutes?: number; completed?: boolean }) =>
            `- ${session.minutes ?? 25} min focus session | completed: ${session.completed ? "yes" : "no"}`,
        )
        .join("\n")
    : "- No focus sessions yet";

  const calendarSummary = calendarEvents.length
    ? calendarEvents
        .slice(0, 5)
        .map(
          (event) =>
            `- ${event.title ?? "Event"} | ${event.start_at ?? "unknown time"}${event.end_at ? ` to ${event.end_at}` : ""}`,
        )
        .join("\n")
    : "- No calendar events yet";

  const validation = await safeValidateUIMessages({ messages: rawMessages, tools });
  if (!validation.success) {
    return Response.json({ error: "The conversation contains an invalid message." }, { status: 400 });
  }
  const modelMessages = await convertToModelMessages(validation.data, { tools });

  const result = streamText({
    model: openai("gpt-4o-mini"),
    system: buildAgentSystemPrompt({
      profile: profile ?? null,
      taskSummary,
      goalSummary,
      focusSummary,
      calendarSummary,
    }),
    messages: modelMessages,
    tools,
    stopWhen: stepCountIs(5),
  });

  return result.toUIMessageStreamResponse();
}