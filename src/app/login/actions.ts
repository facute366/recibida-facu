"use server";

import { headers } from "next/headers";
import { createSupabaseServerClient } from "@/lib/supabase/server";

export async function requestAdminLink(_previous: string, form: FormData) {
  const email = form.get("email");
  if (typeof email !== "string" || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim()) || email.length > 254) {
    return "Ingresá un correo válido.";
  }

  const requestHeaders = await headers();
  const origin = requestHeaders.get("origin");
  if (!origin) return "No se pudo iniciar sesión desde este navegador.";
  const client = await createSupabaseServerClient();
  const { error } = await client.auth.signInWithOtp({
    email: email.trim(),
    options: { shouldCreateUser: false, emailRedirectTo: new URL("/auth/callback", origin).href },
  });

  if (error?.code === "over_email_send_rate_limit") return "Esperá un minuto antes de volver a pedir el enlace.";
  if (error && error.code !== "otp_disabled" && error.code !== "user_not_found") {
    return "No se pudo enviar el enlace. Probá de nuevo.";
  }
  return "Si el correo está autorizado, vas a recibir un enlace. Abrilo desde este mismo navegador.";
}
