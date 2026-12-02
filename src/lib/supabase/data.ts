import { createClient } from "@/src/lib/supabase/client";

export type UserProfile = {
  id: string;
  full_name: string | null;
  email: string | null;
  avatar_url: string | null;
};

export type TaskPriority = "low" | "medium" | "high";

export type UserTask = {
  id: string;
  title: string;
  description?: string | null;
  due_date?: string | null;
  priority?: TaskPriority | null;
  status?: string | null;
  done?: boolean;
  created_at?: string;
};

export type TaskInput = Pick<UserTask, "title"> & {
  description?: string | null;
  due_date?: string | null;
  priority?: TaskPriority;
};

export type UserGoal = {
  id: string;
  title: string;
  target: string | null;
  progress: number;
  created_at: string;
};

const avatarBucket = "avatars";
const maxAvatarSize = 5 * 1024 * 1024;
const avatarExtensions: Record<string, string> = {
  "image/jpeg": "jpg",
  "image/png": "png",
  "image/webp": "webp",
};

export async function getCurrentUser() {
  const supabase = createClient();
  const { data, error } = await supabase.auth.getUser();
  if (error) throw error;
  return data.user;
}

export async function getProfile() {
  const user = await getCurrentUser();
  if (!user) return null;

  const supabase = createClient();
  const { data, error } = await supabase
    .from("profiles")
    .select("id, full_name, email, avatar_url")
    .eq("id", user.id)
    .maybeSingle();

  if (error) throw error;
  return data;
}

export async function saveProfile(fullName: string) {
  const user = await getCurrentUser();
  if (!user) return { error: "Not authenticated" };

  const supabase = createClient();
  const { data, error } = await supabase
    .from("profiles")
    .upsert(
      {
        id: user.id,
        full_name: fullName,
        email: user.email,
        updated_at: new Date().toISOString(),
      },
      { onConflict: "id" },
    )
    .select()
    .single();

  return { data, error };
}

export async function uploadProfileAvatar(file: File, fullName: string | null) {
  const extension = avatarExtensions[file.type];
  if (!extension) {
    return { data: null, error: new Error("Choose a JPEG, PNG, or WebP image.") };
  }
  if (file.size === 0) {
    return { data: null, error: new Error("Choose an image that is not empty.") };
  }
  if (file.size > maxAvatarSize) {
    return { data: null, error: new Error("Choose an image smaller than 5 MB.") };
  }

  const user = await getCurrentUser();
  if (!user) return { data: null, error: new Error("Sign in to update your profile picture.") };

  const supabase = createClient();
  const avatarPath = `${user.id}/avatar.${extension}`;
  const { error: uploadError } = await supabase.storage
    .from(avatarBucket)
    .upload(avatarPath, file, {
      cacheControl: "3600",
      contentType: file.type,
      upsert: true,
    });

  if (uploadError) return { data: null, error: uploadError };

  const { data, error } = await supabase
    .from("profiles")
    .upsert(
      {
        id: user.id,
        full_name: fullName,
        email: user.email,
        avatar_url: avatarPath,
        updated_at: new Date().toISOString(),
      },
      { onConflict: "id" },
    )
    .select("id, full_name, email, avatar_url")
    .single();

  return { data, error };
}

export async function getProfileAvatarUrl(avatarPath: string | null) {
  if (!avatarPath) return null;
  if (/^https?:\/\//i.test(avatarPath)) return avatarPath;

  const { data, error } = await createClient()
    .storage
    .from(avatarBucket)
    .createSignedUrl(avatarPath, 60 * 60);

  if (error) throw error;
  return data.signedUrl;
}

export async function getTasks() {
  const user = await getCurrentUser();
  if (!user) throw new Error("Sign in to view your tasks.");

  const supabase = createClient();
  const { data, error } = await supabase
    .from("tasks")
    .select("id, title, description, due_date, priority, status, created_at")
    .eq("user_id", user.id)
    .order("created_at", { ascending: false });

  if (error) throw error;
  if (!data) return [];

  return data.map((task) => ({
    id: task.id,
    title: task.title,
    description: task.description,
    due_date: task.due_date,
    priority: task.priority,
    status: task.status,
    done: task.status === "done",
    created_at: task.created_at,
  }));
}

export async function createTask(task: TaskInput) {
  const user = await getCurrentUser();
  if (!user) return { error: "Not authenticated" };

  const supabase = createClient();
  const { data, error } = await supabase
    .from("tasks")
    .insert({
      user_id: user.id,
      title: task.title,
      description: task.description ?? "",
      due_date: task.due_date ?? null,
      priority: task.priority ?? "medium",
      status: "pending",
    })
    .select()
    .single();

  return { data, error };
}

export async function updateTask(taskId: string, task: Partial<TaskInput>) {
  const user = await getCurrentUser();
  if (!user) return { error: "Not authenticated" };

  const supabase = createClient();
  const { data, error } = await supabase
    .from("tasks")
    .update({
      ...(task.title !== undefined && { title: task.title }),
      ...(task.description !== undefined && { description: task.description }),
      ...(task.due_date !== undefined && { due_date: task.due_date }),
      ...(task.priority !== undefined && { priority: task.priority }),
    })
    .eq("id", taskId)
    .eq("user_id", user.id)
    .select("id, title, description, due_date, priority, status, created_at")
    .single();

  return { data, error };
}

export async function deleteTask(taskId: string) {
  const user = await getCurrentUser();
  if (!user) return { error: "Not authenticated" };

  const supabase = createClient();
  const { data, error } = await supabase
    .from("tasks")
    .delete()
    .eq("id", taskId)
    .eq("user_id", user.id)
    .select("id")
    .single();

  return { data, error };
}

export async function toggleTask(taskId: string, currentDone: boolean) {
  const user = await getCurrentUser();
  if (!user) return { error: "Not authenticated" };

  const supabase = createClient();
  const { data, error } = await supabase
    .from("tasks")
    .update({ status: currentDone ? "pending" : "done" })
    .eq("id", taskId)
    .eq("user_id", user.id)
    .select()
    .single();

  return { data, error };
}

export async function createFocusSession(minutes: number) {
  const user = await getCurrentUser();
  if (!user) return { error: "Not authenticated" };

  const supabase = createClient();
  const { data, error } = await supabase
    .from("focus_sessions")
    .insert({ user_id: user.id, minutes, completed: true })
    .select("id, minutes, completed, created_at")
    .single();

  return { data, error };
}

export async function getGoals() {
  const user = await getCurrentUser();
  if (!user) throw new Error("Sign in to view your goals.");

  const supabase = createClient();
  const { data, error } = await supabase
    .from("goals")
    .select("id, title, target, progress, created_at")
    .eq("user_id", user.id)
    .order("created_at", { ascending: false });

  if (error) throw error;
  return (data ?? []) as UserGoal[];
}

export async function createGoal(title: string, target: string) {
  const user = await getCurrentUser();
  if (!user) return { error: "Not authenticated" };

  const supabase = createClient();
  const { data, error } = await supabase
    .from("goals")
    .insert({ user_id: user.id, title, target: target || null, progress: 0 })
    .select("id, title, target, progress, created_at")
    .single();

  return { data, error };
}

export async function updateGoal(
  goalId: string,
  values: { title?: string; target?: string | null; progress?: number },
) {
  const user = await getCurrentUser();
  if (!user) return { error: "Not authenticated" };

  const supabase = createClient();
  const { data, error } = await supabase
    .from("goals")
    .update(values)
    .eq("id", goalId)
    .eq("user_id", user.id)
    .select("id, title, target, progress, created_at")
    .single();

  return { data, error };
}

export async function deleteGoal(goalId: string) {
  const user = await getCurrentUser();
  if (!user) return { error: "Not authenticated" };

  const supabase = createClient();
  const { data, error } = await supabase
    .from("goals")
    .delete()
    .eq("id", goalId)
    .eq("user_id", user.id)
    .select("id")
    .single();

  return { data, error };
}
