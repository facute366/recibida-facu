import "server-only";

import { redirect } from "next/navigation";
import { createSupabaseServerClient } from "./supabase/server";

export async function requireEventAdmin() {
  const client = await createSupabaseServerClient();
  const { data: { user } } = await client.auth.getUser();
  if (!user) redirect("/login");

  const { data: authorized, error } = await client.rpc("is_event_admin");
  if (error || authorized !== true) redirect("/login?error=access");
  return client;
}
