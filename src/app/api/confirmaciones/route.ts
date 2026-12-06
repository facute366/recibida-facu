import { createHmac } from "node:crypto";
import { isIP } from "node:net";
import { isValidGuestName, normalizeGuestName } from "@/lib/guest-name";
import { createSupabaseServiceClient } from "@/lib/supabase/service";

const maximumBodyBytes = 2048;

async function readJson(request: Request): Promise<unknown> {
  const reader = request.body?.getReader();
  if (!reader) throw new Error("Falta el cuerpo de la solicitud");

  const decoder = new TextDecoder("utf-8", { fatal: true });
  let body = "";
  let bytes = 0;
  try {
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      bytes += value.byteLength;
      if (bytes > maximumBodyBytes) {
        await reader.cancel();
        throw new Error("Cuerpo demasiado largo");
      }
      body += decoder.decode(value, { stream: true });
    }
    return JSON.parse(body + decoder.decode());
  } finally {
    reader.releaseLock();
  }
}

function errorResponse(error: string, status: number) {
  return Response.json({ error }, { status });
}

export async function POST(request: Request) {
  const contentType = request.headers.get("content-type")?.split(";")[0].trim().toLowerCase();
  if (contentType !== "application/json") {
    return errorResponse("Se requiere application/json", 415);
  }

  let body: unknown;
  try {
    body = await readJson(request);
  } catch {
    return errorResponse("Solicitud inválida", 400);
  }

  if (!body || typeof body !== "object" || !("fullName" in body) || typeof body.fullName !== "string") {
    return errorResponse("Ingresá nombre y apellido", 400);
  }

  const fullName = normalizeGuestName(body.fullName);
  if (!isValidGuestName(fullName)) {
    return errorResponse("Ingresá un nombre y apellido válidos", 400);
  }

  const drinksAlcohol = "drinksAlcohol" in body ? body.drinksAlcohol : false;
  if (typeof drinksAlcohol !== "boolean" || Object.keys(body).some(
    (key) => key !== "fullName" && key !== "drinksAlcohol",
  )) {
    return errorResponse("Campos de confirmación inválidos", 400);
  }

  try {
    const secret = process.env.RSVP_RATE_LIMIT_SECRET;
    if (!secret || secret.length < 32) throw new Error("Falta un secreto de privacidad válido");

    const forwardedIp = request.headers.get("x-vercel-forwarded-for")?.trim();
    const source = process.env.VERCEL === "1" && forwardedIp && isIP(forwardedIp)
      ? forwardedIp
      : "shared";
    const hour = Math.floor(Date.now() / 3_600_000);
    const fingerprint = createHmac("sha256", secret).update(`${hour}:${source}`).digest("hex");
    const { data, error } = await createSupabaseServiceClient().rpc("confirm_guest", {
      name_input: fullName,
      wants_alcohol: drinksAlcohol,
      fingerprint_input: fingerprint,
    });

    if (error?.code === "23514") return errorResponse("Ingresá un nombre y apellido válidos", 400);
    if (error) throw error;

    switch (data) {
      case "confirmed":
        return Response.json({ confirmed: true }, { status: 201 });
      case "duplicate":
        return errorResponse("Ya hay una confirmación con ese nombre", 409);
      case "rate_limited":
        return Response.json({ error: "Demasiados intentos. Probá más tarde" }, {
          status: 429,
          headers: { "Retry-After": String(3600 - (Math.floor(Date.now() / 1000) % 3600)) },
        });
      default:
        throw new Error("Respuesta inesperada al confirmar");
    }
  } catch {
    return errorResponse("No se pudo registrar la confirmación", 503);
  }
}
