"use server";

import { headers } from "next/headers";
import { createSupabaseServerClient } from "@/lib/supabase/server";

const localOrigin = "http://localhost:3000";
const productionOrigin = "https://recibida-teja.vercel.app";

function authOrigin(requestOrigin: string) {
  const configured = process.env.AUTH_SITE_URL;
  if (configured) return new URL(configured).origin;
  if (process.env.VERCEL_ENV === "production" || requestOrigin === productionOrigin) return productionOrigin;
  if (process.env.VERCEL_ENV === "preview") return requestOrigin;
  return localOrigin;
}

export async function requestAdminLink(_previous: string, form: FormData) {
  const email = form.get("email");
  if (typeof email !== "string" || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim()) || email.length > 254) {
    return "Ingresá un correo válido.";
  }

  const requestHeaders = await headers();
  const origin = requestHeaders.get("origin");
  if (!origin) return "No se pudo iniciar sesión desde este navegador.";
  const site = authOrigin(origin);
  // The PKCE verifier is stored in a cookie for the browser's current origin.
  if (origin !== site) return `Abrí ${site}/login para pedir el enlace de acceso.`;
  const client = await createSupabaseServerClient();
  const { error } = await client.auth.signInWithOtp({
    email: email.trim(),
    options: { shouldCreateUser: false, emailRedirectTo: new URL("/auth/callback", site).href },
  });

  if (error?.code === "over_email_send_rate_limit") return "Esperá un minuto antes de volver a pedir el enlace.";
  if (error && error.code !== "otp_disabled" && error.code !== "user_not_found") {
    return "No se pudo enviar el enlace. Probá de nuevo.";
  }
  return "Si el correo está autorizado, vas a recibir un enlace. Abrilo desde este mismo navegador.";
}
