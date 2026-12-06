import type { Fundraising, Guest, EventSettings } from "./public-event";

export type AdminGuest = Guest & {
  amount_paid: number;
  outstanding: number | null;
  updated_at: string;
};

export type AdminSettings = EventSettings & { updated_at: string };
export type AdminEvent = { settings: AdminSettings; fundraising: Fundraising; guests: AdminGuest[] };
export type ActionResult = { message: string; error?: boolean };
