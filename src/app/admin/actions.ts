"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { requireEventAdmin } from "@/lib/admin-auth";
import type { ActionResult } from "@/lib/admin-event";
import { isValidGuestName, normalizeGuestName } from "@/lib/guest-name";

const failure = (message: string): ActionResult => ({ message, error: true });
const conflict = () => failure("El registro cambió. Revisá los datos actualizados y volvé a intentar.");

function field(form: FormData, key: string) {
  const value = form.get(key);
  return typeof value === "string" ? value.trim() : "";
}

function mutationTarget(form: FormData) {
  const id = field(form, "id");
  const version = field(form, "version");
  if (!/^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(id) || !version || !Number.isFinite(Date.parse(version))) return null;
  return { id, version };
}

function finished(message: string) {
  revalidatePath("/admin");
  return { message };
}

function dbFailure(code: string | undefined) {
  if (code === "23505") return failure("Ya hay una confirmación con ese nombre.");
  if (code === "23514") return failure("Revisá que los datos sean válidos.");
  return failure("No se pudo guardar el cambio. Probá de nuevo.");
}

function amount(value: string) {
  if (!/^\d{1,10}$/.test(value)) return null;
  const number = Number(value);
  return number <= 2147483647 ? number : null;
}

export async function saveGuest(_previous: ActionResult, form: FormData): Promise<ActionResult> {
  const client = await requireEventAdmin();
  const fullName = normalizeGuestName(field(form, "fullName"));
  if (!isValidGuestName(fullName)) return failure("Ingresá un nombre y apellido válidos.");
  const alcohol = field(form, "alcohol");
  if (alcohol !== "yes" && alcohol !== "no") return failure("Elegí si participa en la compra de alcohol.");
  const values = { full_name: fullName, drinks_alcohol: alcohol === "yes" };

  if (!form.has("id")) {
    const { error } = await client.from("guests").insert(values);
    return error ? dbFailure(error.code) : finished("Invitado agregado.");
  }

  const target = mutationTarget(form);
  if (!target) return failure("Invitado inválido.");
  const current = await client.from("guests").select("drinks_alcohol,amount_paid")
    .eq("id", target.id).eq("updated_at", target.version).maybeSingle();
  if (current.error) return dbFailure(current.error.code);
  if (!current.data) return conflict();
  if (current.data.drinks_alcohol && !values.drinks_alcohol && current.data.amount_paid > 0 && field(form, "acceptPaid") !== "yes") {
    return failure("Confirmá el cambio de participación para conservar el importe recibido.");
  }
  const { data, error } = await client.from("guests").update(values)
    .eq("id", target.id).eq("updated_at", target.version).select("id").maybeSingle();
  if (error) return dbFailure(error.code);
  return data ? finished("Invitado actualizado.") : conflict();
}

export async function savePayment(_previous: ActionResult, form: FormData): Promise<ActionResult> {
  const client = await requireEventAdmin();
  const target = mutationTarget(form);
  if (!target) return failure("Invitado inválido.");
  const mode = field(form, "mode");

  if (mode === "full") {
    const { data, error } = await client.rpc("admin_mark_guest_paid", {
      guest_id: target.id, guest_version: target.version,
    });
    if (error) return dbFailure(error.code);
    return data === true ? finished("Pago completo registrado.") : conflict();
  }

  if (mode !== "amount" && mode !== "reverse") return failure("Operación inválida.");
  const paid = mode === "reverse" ? 0 : amount(field(form, "paid"));
  if (paid === null) return failure("Ingresá un importe entero en pesos.");
  if (mode === "reverse" && field(form, "acceptPaid") !== "yes") return failure("Confirmá la reversión del pago.");
  if (mode === "amount" && paid === 0) return failure("Para dejar el importe en cero, usá Revertir pago.");

  const { data, error } = await client.from("guests").update({ amount_paid: paid })
    .eq("id", target.id).eq("updated_at", target.version).select("id").maybeSingle();
  if (error) return dbFailure(error.code);
  return data ? finished(mode === "reverse" ? "Pago revertido." : "Importe recibido actualizado.") : conflict();
}

export async function deleteGuest(_previous: ActionResult, form: FormData): Promise<ActionResult> {
  const client = await requireEventAdmin();
  const target = mutationTarget(form);
  if (!target || field(form, "acceptPaid") !== "yes") return failure("Confirmá la eliminación del invitado.");
  const { data, error } = await client.from("guests").delete()
    .eq("id", target.id).eq("updated_at", target.version).select("id").maybeSingle();
  if (error) return dbFailure(error.code);
  return data ? finished("Invitado eliminado.") : conflict();
}

export async function saveSettings(_previous: ActionResult, form: FormData): Promise<ActionResult> {
  const client = await requireEventAdmin();
  const name = field(form, "name");
  const date = field(form, "eventDate");
  const thesis = field(form, "thesisTime");
  const party = field(form, "partyTime");
  const venue = field(form, "venue");
  const alias = field(form, "alias");
  const holder = field(form, "holder");
  const contribution = field(form, "contribution");
  const version = field(form, "version");
  const parsedDate = new Date(date + "T12:00:00Z");
  const validDate = /^\d{4}-\d{2}-\d{2}$/.test(date) && Number.isFinite(parsedDate.getTime())
    && parsedDate.toISOString().slice(0, 10) === date;
  const validTime = (time: string) => /^([01]\d|2[0-3]):[0-5]\d$/.test(time);
  if (!name || name.length > 100 || !validDate || !validTime(thesis) || !validTime(party)) {
    return failure("Revisá el nombre, la fecha y los horarios del evento.");
  }
  if (venue.length > 200 || alias.length > 100 || holder.length > 100) return failure("Revisá la longitud de los datos del evento.");
  const due = amount(contribution);
  if (contribution && due === null) return failure("El aporte debe ser un importe entero en pesos.");
  if (!version || !Number.isFinite(Date.parse(version))) return failure("Configuración inválida.");

  const { data, error } = await client.from("event_settings").update({
    name, event_date: date, thesis_time: thesis, party_time: party, venue: venue || null,
    transfer_alias: alias || null, account_holder: holder || null, contribution: due,
  }).eq("id", true).eq("updated_at", version).select("id").maybeSingle();
  if (error) return dbFailure(error.code);
  return data ? finished("Configuración guardada.") : conflict();
}

export async function signOut() {
  const client = await requireEventAdmin();
  await client.auth.signOut({ scope: "local" });
  redirect("/login");
}
