import { createBrowserClient } from "@supabase/ssr";
import { getSupabaseConfig } from "@/src/lib/supabase/config";

export function createClient() {
  const { url, key } = getSupabaseConfig();
  return createBrowserClient(url, key);
}
