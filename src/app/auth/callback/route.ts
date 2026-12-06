import { NextResponse, type NextRequest } from "next/server";
import { createSupabaseServerClient } from "@/lib/supabase/server";

function redirectTo(request: NextRequest, path: string) {
  return NextResponse.redirect(new URL(path, request.url), {
    headers: { "Cache-Control": "private, no-store", "Referrer-Policy": "no-referrer" },
  });
}

export async function GET(request: NextRequest) {
  const { searchParams } = request.nextUrl;
  const code = searchParams.get("code");
  const tokenHash = searchParams.get("token_hash");
  const client = await createSupabaseServerClient();
  if (code || tokenHash) {
    const result = code
      ? await client.auth.exchangeCodeForSession(code)
      : await client.auth.verifyOtp({ token_hash: tokenHash!, type: "email" });
    if (!result.error) {
      const { data } = await client.rpc("is_event_admin");
      if (data === true) return redirectTo(request, "/admin");
      await client.auth.signOut({ scope: "local" });
      return redirectTo(request, "/login?error=access");
    }
  }
  return redirectTo(request, "/login?error=expired");
}
