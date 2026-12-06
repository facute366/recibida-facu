import "server-only";

import { createClient } from "@supabase/supabase-js";
import { getSupabaseUrl } from "./env";

export function createSupabaseServiceClient() {
  const key = process.env.SUPABASE_SECRET_KEY;
  if (!key) throw new Error("Falta SUPABASE_SECRET_KEY");
  return createClient(getSupabaseUrl(), key, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
}
