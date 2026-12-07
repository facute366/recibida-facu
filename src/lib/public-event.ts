import type { createSupabaseBrowserClient } from "./supabase/browser";

export type PaymentStatus = "paid" | "partial" | "unpaid" | "not_participating" | "contribution_pending";

export type Guest = {
  id: string;
  full_name: string;
  drinks_alcohol: boolean;
  payment_status: PaymentStatus;
};

export type EventSettings = {
  name: string;
  event_date: string;
  thesis_time: string;
  party_time: string;
  venue: string | null;
  transfer_alias: string | null;
  account_holder: string | null;
  contribution: number | null;
};

export type Fundraising = {
  collected: number;
  expected: number | null;
  outstanding: number | null;
  percentage: number | null;
};

export type PublicEvent = { settings: EventSettings; fundraising: Fundraising; guests: Guest[] };
type Supabase = ReturnType<typeof createSupabaseBrowserClient>;

export async function loadGuests(client: Supabase, signal?: AbortSignal) {
  const guests: Guest[] = [];
  const pageSize = 500;
  for (let offset = 0; ; offset += pageSize) {
    const query = client.rpc("event_guests")
      .select("id,full_name,drinks_alcohol,payment_status,confirmed_at")
      .order("confirmed_at", { ascending: false })
      .order("id").range(offset, offset + pageSize - 1);
    const result = await (signal ? query.abortSignal(signal) : query);
    if (result.error) throw result.error;
    if (!Array.isArray(result.data)) throw new Error("Respuesta inesperada de invitados");
    guests.push(...result.data);
    if (result.data.length < pageSize) return guests;
  }
}

export async function loadPublicEvent(client: Supabase, signal: AbortSignal): Promise<PublicEvent> {
  const [settings, fundraising, guests] = await Promise.all([
    client.from("event_settings")
      .select("name,event_date,thesis_time,party_time,venue,transfer_alias,account_holder,contribution")
      .abortSignal(signal).single(),
    client.rpc("event_fundraising").abortSignal(signal).single<Fundraising>(),
    loadGuests(client, signal),
  ]);
  if (settings.error) throw settings.error;
  if (fundraising.error) throw fundraising.error;
  return { settings: settings.data, fundraising: fundraising.data, guests };
}

export function isPending(guest: Guest) {
  return guest.drinks_alcohol && guest.payment_status !== "paid";
}

export const paymentLabels = {
  paid: "Pagado",
  unpaid: "Pendiente",
  partial: "Pago parcial",
  not_participating: "No corresponde",
  contribution_pending: "Pendiente",
} satisfies Record<PaymentStatus, string>;

const pesos = new Intl.NumberFormat("es-AR", { style: "currency", currency: "ARS", maximumFractionDigits: 0 });
const percent = new Intl.NumberFormat("es-AR", { style: "percent", maximumFractionDigits: 2 });

export function formatPesos(value: number | null | undefined) {
  return value == null ? "—" : pesos.format(value);
}

export function formatPercentage(value: number | null | undefined) {
  return value == null ? "—" : percent.format(value / 100);
}

export function searchName(value: string) {
  return value.normalize("NFD").replace(/\p{M}/gu, "").toLocaleLowerCase("es-AR").trim().replace(/\s+/g, " ");
}

export function configuredText(value: string | null | undefined) {
  const text = value?.trim();
  return text && !["a confirmar", "pendiente", "pendiente de configuración"].includes(text.toLowerCase()) ? text : null;
}
