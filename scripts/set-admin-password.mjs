import { readFileSync } from "node:fs";
import { emitKeypressEvents } from "node:readline";
import { parseEnv } from "node:util";
import { createClient } from "@supabase/supabase-js";

const email = "facuteggi@gmail.com";
const project = "https://siszqzrcawemirxwzjbz.supabase.co";
const args = process.argv.slice(2);

function readPassword(label) {
  const input = process.stdin;
  if (!input.isTTY || !process.stdout.isTTY) {
    throw new Error("Ejecutá el comando en una terminal interactiva.");
  }

  emitKeypressEvents(input);
  const wasRaw = input.isRaw === true;
  process.stdout.write(label);
  input.setRawMode(true);
  input.resume();

  return new Promise((resolve, reject) => {
    const characters = [];
    function finish() {
      input.removeListener("keypress", keypress);
      input.setRawMode(wasRaw);
      input.pause();
      process.stdout.write("\n");
    }

    function keypress(text, key = {}) {
      if (key.ctrl && key.name === "c") {
        finish();
        reject(new Error("Operación cancelada."));
      } else if (key.name === "return" || key.name === "enter") {
        finish();
        resolve(characters.join(""));
      } else if (key.name === "backspace") {
        characters.pop();
      } else if (text && !key.ctrl && !key.meta) {
        characters.push(...text);
      }
    }

    input.on("keypress", keypress);
  });
}

function checked(result, message) {
  if (result.error) {
    const code = result.error.code;
    const suffix = typeof code === "string" && /^[a-z0-9_]+$/.test(code) ? ` (${code})` : "";
    throw new Error(message + suffix);
  }
  return result.data;
}

async function main() {
  const mode = args[0];
  if (args.length > 1 || (mode && mode !== "--check" && mode !== "--verify-only")) {
    throw new Error("Usá el comando sin argumentos, con --check o con --verify-only. La contraseña se solicita en pantalla.");
  }
  const env = parseEnv(readFileSync(".env.local", "utf8"));
  if (new URL(env.NEXT_PUBLIC_SUPABASE_URL).origin !== project || !env.SUPABASE_SECRET_KEY || !env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY) {
    throw new Error("La configuración local debe corresponder al proyecto recibida.");
  }
  const options = { auth: { persistSession: false, autoRefreshToken: false } };
  const admin = createClient(project, env.SUPABASE_SECRET_KEY, options);
  const matchingAccounts = [];
  let page = 1;
  do {
    const result = checked(await admin.auth.admin.listUsers({ page, perPage: 100 }), "No se pudo consultar la cuenta en Supabase");
    matchingAccounts.push(...result.users.filter((user) => user.email?.toLowerCase() === email));
    page = result.nextPage;
  } while (page);

  if (matchingAccounts.length !== 1) throw new Error("No se encontró una cuenta única para el correo indicado.");
  const { id } = matchingAccounts[0];
  if (mode === "--check") {
    console.log("Cuenta existente verificada en Supabase.");
    return;
  }

  const password = await readPassword(mode === "--verify-only" ? "Contraseña actual (entrada oculta): " : "Nueva contraseña (entrada oculta): ");
  if (!password) throw new Error("La contraseña no puede estar vacía.");
  if (mode !== "--verify-only") {
    if (password !== await readPassword("Repetí la contraseña (entrada oculta): ")) {
      throw new Error("Las contraseñas no coinciden.");
    }
    const { user } = checked(await admin.auth.admin.updateUserById(id, { password }), "Supabase rechazó el cambio de contraseña");
    if (user?.id !== id) throw new Error("Supabase devolvió una cuenta inesperada.");
    console.log("Contraseña establecida para la cuenta existente.");
  }

  const client = createClient(project, env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY, options);
  const { user } = checked(await client.auth.signInWithPassword({ email, password }), "No se pudo verificar el acceso con contraseña");
  try {
    if (user?.id !== id || checked(await client.rpc("is_event_admin"), "No se pudo validar el permiso") !== true) {
      throw new Error("La cuenta autenticada no tiene acceso de administrador.");
    }
    checked(await client.auth.refreshSession(), "No se pudo renovar la sesión");
    console.log("Ingreso, UUID, permiso de administrador y renovación de sesión verificados.");
  } finally {
    checked(await client.auth.signOut({ scope: "local" }), "No se pudo cerrar la sesión de prueba");
  }
}

main().catch((error) => {
  // Don't print SDK error bodies, input values or stack traces.
  const safe = error instanceof Error && (error.message.startsWith("No se pudo")
    || /^(Ejecutá|Operación|Usá|La configuración|No se encontró|La contraseña|Las contraseñas|Supabase rechazó|Supabase devolvió|La cuenta)/.test(error.message));
  console.error(safe ? error.message : "No se pudo completar la operación. Revisá la conexión y .env.local.");
  process.exitCode = 1;
});
