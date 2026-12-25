import { createClient, type SupabaseClient } from "@supabase/supabase-js";
let browserClient: SupabaseClient | undefined;
export function auth() {
  if (typeof window !== "undefined" && browserClient) return browserClient;
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL,
    key = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  if (!url || !key)
    throw Error("Supabase is not configured. Try the demo workspace.");
  const client = createClient(url, key, {
    auth: {
      persistSession: typeof window !== "undefined",
      autoRefreshToken: typeof window !== "undefined",
    },
  });
  if (typeof window !== "undefined") browserClient = client;
  return client;
}
