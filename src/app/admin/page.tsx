import Link from "next/link";
import { requireEventAdmin } from "@/lib/admin-auth";
import type { AdminGuest, AdminSettings } from "@/lib/admin-event";
import { loadGuests, type Fundraising } from "@/lib/public-event";
import { eventTitle } from "@/lib/event-identity";
import { AdminDashboard } from "./dashboard";
import { AlbumAdmin } from "./album-admin";
import { signOut } from "./actions";

export const metadata = { title: `Administración · ${eventTitle}`, robots: { index: false, follow: false } };

export default async function AdminPage() {
  const client = await requireEventAdmin();
  const [settings, fundraising, guests, confirmationOrder] = await Promise.all([
    client.from("event_settings")
      .select("name,event_date,thesis_time,party_time,venue,transfer_alias,account_holder,contribution,updated_at")
      .single<AdminSettings>(),
    client.rpc("event_fundraising").single<Fundraising>(),
    (async () => {
      const rows: AdminGuest[] = [];
      const pageSize = 500;
      for (let offset = 0; ; offset += pageSize) {
        const { data, error } = await client.rpc("admin_event_guests")
          .order("id").range(offset, offset + pageSize - 1);
        if (error || !Array.isArray(data)) return null;
        rows.push(...data);
        if (data.length < pageSize) return rows;
      }
    })(),
    loadGuests(client).catch(() => null),
  ]);

  // The administrative RPC supplies balances but does not return confirmed_at.
  const position = new Map(confirmationOrder?.map((guest, index) => [guest.id, index]));
  const rank = (guest: AdminGuest) => position.get(guest.id) ?? Number.MAX_SAFE_INTEGER;
  const orderedGuests = guests?.sort((left, right) => rank(left) - rank(right));

  return (
    <div className="site-wrap admin-page">
      <header className="site-header">
        <Link className="wordmark" href="/">← Ver evento</Link>
        <form action={signOut}><button className="admin-button">Cerrar sesión</button></form>
      </header>
      <main>
        <h1 className="admin-heading">Administración</h1>
        {settings.error || fundraising.error || !orderedGuests || !confirmationOrder ? (
          <p role="alert" className="form-message error">No se pudo cargar el panel. <Link href="/admin">Reintentar</Link></p>
        ) : <AdminDashboard event={{ settings: settings.data, fundraising: fundraising.data, guests: orderedGuests }} />}
        <AlbumAdmin />
      </main>
    </div>
  );
}
