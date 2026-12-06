import Link from "next/link";
import { redirect } from "next/navigation";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { eventTitle } from "@/lib/event-identity";
import { LoginForm } from "./login-form";

export const metadata = { title: `Acceso privado · ${eventTitle}`, robots: { index: false, follow: false } };

export default async function LoginPage({ searchParams }: { searchParams: Promise<{ error?: string }> }) {
  const [{ error }, client] = await Promise.all([searchParams, createSupabaseServerClient()]);
  const { data: { user } } = await client.auth.getUser();
  if (user) {
    const { data } = await client.rpc("is_event_admin");
    if (data === true) redirect("/admin");
  }
  return (
    <main className="site-wrap login-page">
      <Link href="/" className="hero-link">← Volver al evento</Link>
      <section className="panel" aria-labelledby="login-title">
        <h1 id="login-title" className="admin-heading">Administración</h1>
        <p className="intro">Ingresá con el correo autorizado para administrar la recibida.</p>
        {error === "access" && <p className="form-message error" role="alert">Esta cuenta no tiene acceso al panel.</p>}
        {error === "expired" && <p className="form-message error" role="alert">El enlace no es válido o venció. Pedí uno nuevo.</p>}
        <LoginForm />
      </section>
    </main>
  );
}
