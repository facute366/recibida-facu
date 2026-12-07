import { NextResponse, type NextRequest } from "next/server";
import { createSupabaseServerClient } from "@/lib/supabase/server";

function redirectTo(path: "/admin" | "/login?error=access" | "/login?error=expired") {
  return new NextResponse(null, {
    status: 307,
    headers: { Location: path, "Cache-Control": "private, no-store", "Referrer-Policy": "no-referrer" },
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
      if (data === true) return redirectTo("/admin");
      await client.auth.signOut({ scope: "local" });
      return redirectTo("/login?error=access");
    }
  }
  return redirectTo("/login?error=expired");
}
