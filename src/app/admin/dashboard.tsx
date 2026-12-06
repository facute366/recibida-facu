"use client";

import { useActionState, useEffect, useState, type FormEvent, type ReactNode } from "react";
import { useRouter } from "next/navigation";
import type { ActionResult, AdminEvent, AdminGuest, AdminSettings } from "@/lib/admin-event";
import { watchEvent } from "@/lib/event-realtime";
import { formatPercentage, formatPesos, isPending, paymentLabels, searchName } from "@/lib/public-event";
import { createSupabaseBrowserClient } from "@/lib/supabase/browser";
import { deleteGuest, saveGuest, savePayment, saveSettings } from "./actions";

type AdminAction = (previous: ActionResult, form: FormData) => Promise<ActionResult>;
const initialResult: ActionResult = { message: "" };

function ActionForm({ action, children, className, confirm }: {
  action: AdminAction;
  children: (pending: boolean) => ReactNode;
  className?: string;
  confirm?: (form: FormData) => boolean;
}) {
  const [result, submit, pending] = useActionState(action, initialResult);

  function confirmSubmit(event: FormEvent<HTMLFormElement>) {
    if (!confirm) return;
    const data = new FormData(event.currentTarget);
    if (!confirm(data)) {
      event.preventDefault();
      return;
    }
    const acknowledgement = event.currentTarget.elements.namedItem("acceptPaid");
    if (acknowledgement instanceof HTMLInputElement) acknowledgement.value = "yes";
  }
  return (
    <form action={submit} className={className} onSubmit={confirmSubmit} aria-busy={pending}>
      {children(pending)}
      {result.message && <p className={`form-message ${result.error ? "error" : "success"}`} role={result.error ? "alert" : "status"}>{result.message}</p>}
    </form>
  );
}

function GuestVersion({ guest }: { guest: AdminGuest }) {
  return (
    <>
      <input type="hidden" name="id" value={guest.id} />
      <input type="hidden" name="version" value={guest.updated_at} />
    </>
  );
}

function GuestFields({ guest }: { guest?: AdminGuest }) {
  return (
    <>
      <label>Nombre y apellido<input name="fullName" defaultValue={guest?.full_name} maxLength={200} autoComplete="off" required /></label>
      <label>Participación en alcohol
        <select name="alcohol" defaultValue={guest ? guest.drinks_alcohol ? "yes" : "no" : ""} required>
          <option value="" disabled>Elegí una opción</option><option value="yes">Participa</option><option value="no">Solo festejo</option>
        </select>
      </label>
    </>
  );
}

function GuestRow({ guest, contribution }: { guest: AdminGuest; contribution: number | null }) {
  const canMarkPaid = guest.drinks_alcohol && contribution !== null && guest.payment_status !== "paid";
  const hasPayment = guest.amount_paid > 0;
  return (
    <li className="admin-guest">
      <div className="admin-guest-overview">
        <div className="admin-guest-name"><strong>{guest.full_name}</strong><small>{guest.drinks_alcohol ? "Alcohol" : "Solo festejo"}</small></div>
        <dl className="admin-guest-money">
          <div><dt>Recibido</dt><dd>{formatPesos(guest.amount_paid)}</dd></div>
          <div><dt>Saldo pendiente</dt><dd>{formatPesos(guest.outstanding)}</dd></div>
        </dl>
        <span className={`payment-status ${guest.payment_status}`}>{paymentLabels[guest.payment_status]}</span>
      </div>
      <div className="admin-row-actions">
        {canMarkPaid && <ActionForm action={savePayment}>
          {(pending) => <>
            <GuestVersion guest={guest} />
            <input type="hidden" name="mode" value="full" />
            <button className="admin-button accent" disabled={pending}>{pending ? "Guardando…" : "Marcar pagado"}</button>
          </>}
        </ActionForm>}
        {(guest.drinks_alcohol || hasPayment) && <details className="admin-detail">
          <summary className="admin-button">Importe recibido</summary>
          <ActionForm key={guest.updated_at} className="admin-form admin-inline" action={savePayment}>
            {(pending) => <>
              <GuestVersion guest={guest} /><input type="hidden" name="mode" value="amount" />
              <label>Importe recibido en pesos<input name="paid" type="number" inputMode="numeric" min={1} max={2147483647} step={1} defaultValue={guest.amount_paid || undefined} required /></label>
              <button className="admin-button accent" disabled={pending}>Guardar importe</button>
            </>}
          </ActionForm>
        </details>}
        <details className="admin-detail">
          <summary className="admin-button">Editar</summary>
          <ActionForm key={guest.updated_at} className="admin-form admin-inline" action={saveGuest} confirm={(form) =>
            !(hasPayment && guest.drinks_alcohol && form.get("alcohol") === "no")
            || window.confirm(`Se registraron ${formatPesos(guest.amount_paid)}. Se conservará ese importe aunque deje de participar en el alcohol. ¿Confirmás el cambio?`)}>
            {(pending) => <>
              <GuestVersion guest={guest} /><input type="hidden" name="acceptPaid" />
              <GuestFields guest={guest} /><button className="admin-button accent" disabled={pending}>Guardar invitado</button>
            </>}
          </ActionForm>
        </details>
        {hasPayment && <ActionForm action={savePayment} confirm={() =>
          window.confirm(`¿Revertir los ${formatPesos(guest.amount_paid)} registrados para ${guest.full_name}?`)}>
          {(pending) => <>
            <GuestVersion guest={guest} /><input type="hidden" name="mode" value="reverse" /><input type="hidden" name="acceptPaid" />
            <button className="admin-button" disabled={pending}>Revertir pago</button>
          </>}
        </ActionForm>}
        <ActionForm action={deleteGuest} confirm={() => window.confirm(hasPayment
          ? `¿Eliminar a ${guest.full_name}? También se eliminarán los ${formatPesos(guest.amount_paid)} registrados.`
          : `¿Eliminar a ${guest.full_name} de la lista?`)}>
          {(pending) => <>
            <GuestVersion guest={guest} /><input type="hidden" name="acceptPaid" />
            <button className="admin-button danger" disabled={pending}>Eliminar</button>
          </>}
        </ActionForm>
      </div>
    </li>
  );
}

function Settings({ settings }: { settings: AdminSettings }) {
  return (
    <section id="configuracion" className="panel" aria-labelledby="settings-title">
      <h2 id="settings-title" className="panel-title">Configuración del evento</h2>
      <ActionForm action={saveSettings} className="admin-form settings-form">
        {(pending) => <>
          <div className="settings-fields" key={settings.updated_at}>
            <input type="hidden" name="version" value={settings.updated_at} />
            <label>Nombre del evento<input name="name" defaultValue={settings.name} maxLength={100} required /></label>
            <label>Fecha<input name="eventDate" type="date" defaultValue={settings.event_date} required /></label>
            <label>Horario de tesis<input name="thesisTime" type="time" defaultValue={settings.thesis_time.slice(0, 5)} required /></label>
            <label>Horario del festejo<input name="partyTime" type="time" defaultValue={settings.party_time.slice(0, 5)} required /></label>
            <label>Ubicación del quincho<input name="venue" defaultValue={settings.venue ?? ""} maxLength={200} /></label>
            <label>Alias de transferencia<input name="alias" defaultValue={settings.transfer_alias ?? ""} maxLength={100} /></label>
            <label>Titular de la cuenta<input name="holder" defaultValue={settings.account_holder ?? ""} maxLength={100} /></label>
            <label>Aporte por persona en pesos<input name="contribution" type="number" min={0} step={1} max={2147483647} defaultValue={settings.contribution ?? ""} /></label>
          </div>
          <button className="primary-button" disabled={pending}>{pending ? "Guardando…" : "Guardar configuración"}</button>
        </>}
      </ActionForm>
    </section>
  );
}

const paymentFilters = [
  { value: "all", title: "Todos" }, { value: "paid", title: "Pagados" },
  { value: "pending", title: "Pendientes" }, { value: "partial", title: "Parciales" },
  { value: "not_participating", title: "No corresponde" },
];

export function AdminDashboard({ event }: { event: AdminEvent }) {
  const router = useRouter();
  const [query, setQuery] = useState("");
  const [participation, setParticipation] = useState("all");
  const [payment, setPayment] = useState("all");

  useEffect(() => {
    let connected = false;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const schedule = () => {
      clearTimeout(timer);
      timer = setTimeout(() => router.refresh(), 180);
    };
    const refreshVisible = () => {
      if (document.visibilityState === "visible") schedule();
    };
    const stop = watchEvent(createSupabaseBrowserClient(), schedule, (subscribed) => {
      connected = subscribed;
      if (connected) schedule();
    });
    const fallback = setInterval(() => { if (!connected) refreshVisible(); }, 15000);
    document.addEventListener("visibilitychange", refreshVisible);
    window.addEventListener("online", refreshVisible);
    return () => {
      stop();
      clearTimeout(timer);
      clearInterval(fallback);
      document.removeEventListener("visibilitychange", refreshVisible);
      window.removeEventListener("online", refreshVisible);
    };
  }, [router]);

  const { guests, fundraising, settings } = event;
  const search = searchName(query);
  const rows = guests.filter((guest) => searchName(guest.full_name).includes(search)
    && (participation === "all" || guest.drinks_alcohol === (participation === "yes"))
    && (payment === "all" || (payment === "pending" ? isPending(guest) : guest.payment_status === payment)))
    .sort((left, right) => left.full_name.localeCompare(right.full_name, "es-AR"));

  const stats = [
    ["Invitados confirmados", guests.length],
    ["Participan en alcohol", guests.filter((guest) => guest.drinks_alcohol).length],
    ["Pagaron", guests.filter((guest) => guest.payment_status === "paid").length],
    ["Pendientes de pago", guests.filter(isPending).length],
    ["Recaudado", formatPesos(fundraising.collected)],
    ["Esperado", formatPesos(fundraising.expected)],
    ["Pendiente", formatPesos(fundraising.outstanding)],
    ["Porcentaje recaudado", formatPercentage(fundraising.percentage)],
  ];

  return (
    <>
      <nav className="admin-nav" aria-label="Secciones del panel"><a href="#gestion">Invitados y pagos</a><a href="#configuracion">Configuración</a><a href="#album-admin">Álbum de fotos</a></nav>
      <dl className="stats admin-stats" aria-label="Resumen administrativo">
        {stats.map(([label, value]) => <div key={label}><div><dt>{label}</dt><dd>{value}</dd></div></div>)}
      </dl>
      <div className="admin-layout">
        <section id="gestion" className="panel" aria-labelledby="guest-admin-title">
          <h2 id="guest-admin-title" className="panel-title">Invitados y pagos</h2>
          <details className="admin-create">
            <summary className="admin-button accent">Agregar invitado</summary>
            <ActionForm action={saveGuest} className="admin-form admin-inline">
              {(pending) => <><GuestFields /><button className="admin-button accent" disabled={pending}>Agregar a la lista</button></>}
            </ActionForm>
          </details>
          <div className="admin-form admin-filters">
            <label>Buscar por nombre<input type="search" value={query} onChange={(change) => setQuery(change.target.value)} placeholder="Nombre y apellido" /></label>
            <label>Participación<select aria-label="Filtrar por participación" value={participation} onChange={(change) => setParticipation(change.target.value)}>
              <option value="all">Todos</option><option value="yes">Alcohol</option><option value="no">Solo festejo</option>
            </select></label>
            <label>Estado de pago<select value={payment} onChange={(change) => setPayment(change.target.value)}>
              {paymentFilters.map(({ value, title }) => <option key={value} value={value}>{title}</option>)}
            </select></label>
          </div>
          {rows.length ? <ul className="admin-guest-list">{rows.map((guest) => <GuestRow key={guest.id} guest={guest} contribution={settings.contribution} />)}</ul>
            : <p className="empty" role="status">{guests.length ? "No hay invitados que coincidan con los filtros." : "Todavía no hay invitados confirmados."}</p>}
        </section>
        <Settings settings={settings} />
      </div>
    </>
  );
}
