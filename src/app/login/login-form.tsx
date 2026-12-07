"use client";

import { useActionState, useState } from "react";
import { signInAdmin } from "./actions";

export function LoginForm() {
  const [message, action, pending] = useActionState(signInAdmin, "");
  const [email, setEmail] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  return (
    <form className="admin-form" action={action} aria-busy={pending}>
      <label>Correo del administrador<input type="email" name="email" autoComplete="username" maxLength={254} value={email} onChange={(event) => setEmail(event.target.value)} required /></label>
      <label>Contraseña<input id="admin-password" type={showPassword ? "text" : "password"} name="password" autoComplete="current-password" autoCapitalize="none" spellCheck={false} required /></label>
      <button type="button" className="admin-button justify-self-start" aria-controls="admin-password" onClick={() => setShowPassword((visible) => !visible)}>
        {showPassword ? "Ocultar contraseña" : "Mostrar contraseña"}
      </button>
      <button className="primary-button" disabled={pending}>{pending ? "Ingresando…" : "Iniciar sesión"}</button>
      {message && <p className="form-message error" role="alert">{message}</p>}
    </form>
  );
}
