"use client";

import { createBrowserClient } from "@supabase/ssr";
import { getSupabasePublicKey, getSupabaseUrl } from "./env";

export function createSupabaseBrowserClient(anonymous = false) {
  return createBrowserClient(getSupabaseUrl(), getSupabasePublicKey(), anonymous
    ? { isSingleton: false, accessToken: async () => null }
    : undefined);
}
