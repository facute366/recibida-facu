"use server";

import { redirect } from "next/navigation";
import { createSupabaseServerClient } from "@/lib/supabase/server";

export async function signInAdmin(_previous: string, form: FormData) {
  const email = form.get("email");
  const password = form.get("password");
  if (typeof email !== "string" || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim()) || email.length > 254) {
    return "Ingresá un correo válido.";
  }

  if (typeof password !== "string" || !password || password.length > 1024) {
    return "Ingresá una contraseña válida.";
  }

  const client = await createSupabaseServerClient();
  const { error } = await client.auth.signInWithPassword({
    email: email.trim(),
    password,
  });

  if (error?.status === 429 || error?.code === "over_request_rate_limit") {
    return "Hubo demasiados intentos. Esperá unos minutos y volvé a probar.";
  }
  if (error) {
    if (!error.status || error.status >= 500) return "No se pudo iniciar sesión. Probá de nuevo.";
    return "El correo o la contraseña son incorrectos.";
  }

  const { data, error: authorizationError } = await client.rpc("is_event_admin");
  if (data !== true || authorizationError) {
    await client.auth.signOut({ scope: "local" });
    return authorizationError ? "No se pudo verificar el acceso. Probá de nuevo." : "Esta cuenta no tiene acceso al panel.";
  }
  redirect("/admin");
}
