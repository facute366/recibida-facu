"use client";

import { useActionState } from "react";
import { requestAdminLink } from "./actions";

export function LoginForm() {
  const [message, action, pending] = useActionState(requestAdminLink, "");
  return (
    <form className="admin-form" action={action}>
      <label>Correo del administrador<input type="email" name="email" autoComplete="email" maxLength={254} required /></label>
      <button className="primary-button" disabled={pending}>{pending ? "Enviando…" : "Enviar enlace de acceso"}</button>
      {message && <p className="form-message" role="status">{message}</p>}
    </form>
  );
}
