"use client";

import { useRef, useState, type FormEvent, type ReactNode } from "react";
import Link from "next/link";
import { eventTitle, eventWordmark } from "@/lib/event-identity";
import { isValidGuestName, normalizeGuestName } from "@/lib/guest-name";
import { configuredText, formatPercentage, formatPesos, isPending, paymentLabels, searchName, type Guest, type PublicEvent } from "@/lib/public-event";
import { usePublicEvent } from "./use-public-event";
import { InvitationCollage, InvitationFilm, InvitationSectionHeader } from "./invitation-photos";
import { PublicAlbum } from "./public-album";
import { EventCountdown } from "./event-countdown";
import styles from "./invitation.module.css";

const icons = {
  arrow: "M7 17 17 7M7 7h10v10",
  users: "M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2m20 0v-2a4 4 0 0 0-3-3.9M16 3.1a4 4 0 0 1 0 7.8M13 7a4 4 0 1 1-8 0 4 4 0 0 1 8 0Z",
  drink: "M8 3h8l2 9a3 3 0 0 1-3 3H9a3 3 0 0 1-3-3l2-9Zm4 12v6m-4 0h8M7 8h10",
  check: "m5 12 4 4L19 6",
  clock: "M12 8v4l3 2m6-2a9 9 0 1 1-18 0 9 9 0 0 1 18 0Z",
  pin: "M19 10c0 5-7 10-7 10S5 15 5 10a7 7 0 1 1 14 0Zm-5 0a2 2 0 1 1-4 0 2 2 0 0 1 4 0Z",
  search: "m16 16 4 4m-2-9a7 7 0 1 1-14 0 7 7 0 0 1 14 0Z",
  copy: "M9 9h11v11H9zM15 5V4H4v11h1",
  lock: "M6 10h12v10H6zM9 10V7a3 3 0 1 1 6 0v3",
} as const;

function Icon({ name }: { name: keyof typeof icons }) {
  return <svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round"><path d={icons[name]} /></svg>;
}

function PanelTitle({ id, icon, children }: { id: string; icon: keyof typeof icons; children: ReactNode }) {
  return <h2 id={id} className="panel-title"><span className="icon-block"><Icon name={icon} /></span>{children}</h2>;
}

const monthFormat = new Intl.DateTimeFormat("es-AR", { month: "long", timeZone: "UTC" });
const time = (value: string | undefined) => value ? `${value.slice(0, 5)} hs.` : "—";

function EventHeader({ settings }: { settings?: PublicEvent["settings"] }) {
  const date = settings ? new Date(`${settings.event_date}T12:00:00Z`) : null;
  const title = settings?.name.match(/^Recibida\s+(.+?)\s+(\d{4})$/i);
  const eventName = title ? `${title[1]} · RECIBIDA ${title[2]}` : settings?.name;
  const venue = configuredText(settings?.venue);
  const [venueName, ...addressParts] = venue?.split(" — ") ?? [];
  const address = addressParts.join(" — ");
  const mapsQuery = venue ? new URLSearchParams({ api: "1", query: [venueName, address].filter(Boolean).join(" ") }) : null;
  return (
    <>
      <header className={`site-header ${styles.header}`}>
        <a className="wordmark" href="#inicio"><span className="brand-mark" aria-hidden="true"><Icon name="arrow" /></span>{eventName || eventWordmark}</a>
        <nav className="main-nav" aria-label="Navegación principal">
          <a href="#confirmar">Confirmar</a><a href="#escabio">Escabio</a><a href="#invitados">Invitados</a>
        </nav>
      </header>
      <section className={styles.hero} id="inicio" aria-labelledby="main-title">
        <div className={styles.heroCopy}>
          <h1 id="main-title">ME RECIBO <span>CULIAU.</span></h1>
          <p>NO ME VOY A PELAR. asi que no rompan los huevos.</p>
          <a href="#confirmar" className={styles.inviteButton}>Confirmá tu asistencia <Icon name="arrow" /></a>
        </div>
        <InvitationCollage />
        <aside className={`event-ticket ${styles.ticket}`} aria-label="Datos del evento">
          <div className={`ticket-date ${styles.ticketDate}`}>
            {date ? <><span className="date-number">{date.getUTCDate()}</span><span className="date-month">de {monthFormat.format(date)}</span></> : <span className="date-month">Fecha del evento</span>}
          </div>
          <div className={`ticket-details ${styles.ticketDetails}`}>
            <dl><div><dt>Tesis</dt><dd>{time(settings?.thesis_time)}</dd></div><div><dt>Festejo</dt><dd>{time(settings?.party_time)}</dd></div></dl>
            <div className={styles.ticketVenue}>
              <Icon name="pin" />
              <div>
                {mapsQuery ? <>
                  <strong>{venueName}</strong>
                  {address && <span>{address}</span>}
                  <a href={`https://www.google.com/maps/search/?${mapsQuery}`} target="_blank" rel="noopener noreferrer">Cómo llegar <Icon name="arrow" /></a>
                </> : <span>{settings ? "Ubicación a confirmar" : "—"}</span>}
              </div>
            </div>
          </div>
        </aside>
        <EventCountdown />
      </section>
    </>
  );
}

function AttendanceForm({ onConfirmed }: { onConfirmed: () => void }) {
  const [name, setName] = useState("");
  const [alcohol, setAlcohol] = useState<boolean | null>(null);
  const [state, setState] = useState<"idle" | "sending" | "success" | "error">("idle");
  const [message, setMessage] = useState("");
  const sending = useRef(false);
  const nameInput = useRef<HTMLInputElement>(null);
  const choiceInput = useRef<HTMLInputElement>(null);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (sending.current) return;
    const fullName = normalizeGuestName(name);
    if (!isValidGuestName(fullName) || alcohol === null) {
      const invalidName = !isValidGuestName(fullName);
      setState("error");
      setMessage(invalidName ? "Ingresá un nombre y apellido válidos." : "Elegí si te sumás a la compra de alcohol.");
      (invalidName ? nameInput : choiceInput).current?.focus();
      return;
    }
    sending.current = true;
    setState("sending");
    setMessage("");
    try {
      const response = await fetch("/api/confirmaciones", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ fullName, drinksAlcohol: alcohol }),
        signal: AbortSignal.timeout(15000),
      });
      const result = await response.json();
      if (!response.ok || result.confirmed !== true) {
        setState("error");
        setMessage(typeof result.error === "string" ? result.error : "No pudimos confirmar tu asistencia. Probá de nuevo.");
        return;
      }
      setState("success");
      setMessage("¡Asistencia confirmada! Ya estás en la lista.");
      setName("");
      setAlcohol(null);
      onConfirmed();
    } catch {
      setState("error");
      setMessage("No pudimos confirmar tu asistencia. Probá de nuevo.");
    } finally {
      sending.current = false;
    }
  }

  return (
    <section className={`panel attendance ${styles.panel} ${styles.reveal}`} id="confirmar" aria-labelledby="attendance-title">
      <InvitationSectionHeader section="attendance">
        <PanelTitle id="attendance-title" icon="check">Confirmá asistencia</PanelTitle>
      </InvitationSectionHeader>
      <form onSubmit={submit} noValidate aria-busy={state === "sending"}>
        <label className="field-label" htmlFor="full-name">Nombre y apellido</label>
        <input ref={nameInput} id="full-name" autoComplete="name" maxLength={200} value={name} onChange={(event) => setName(event.target.value)} placeholder="Ej. Juan Pérez" required disabled={state === "sending"} />
        <fieldset disabled={state === "sending"}>
          <legend>¿Te sumás a la compra de alcohol?</legend>
          <p className="intro">Entre todos juntamos la plata y yo me encargo de comprar unos vodkas y unos jager.</p>
          <p className="intro">Si no vas a escabiar o queres comprar por tu cuenta, vota que no.</p>
          <label className="choice">
            <input ref={choiceInput} type="radio" name="alcohol" checked={alcohol === true} onChange={() => setAlcohol(true)} required />
            Sí, me sumo
          </label>
          <label className="choice">
            <input type="radio" name="alcohol" checked={alcohol === false} onChange={() => setAlcohol(false)} required />
            No, solo voy al festejo
          </label>
        </fieldset>
        <button className="primary-button" type="submit" disabled={state === "sending"}>
          {state === "sending" ? "Confirmando…" : "Confirmar asistencia"} <Icon name="arrow" />
        </button>
        {message && <p className={`form-message ${state} ${state === "success" ? styles.celebrate : ""}`} role={state === "error" ? "alert" : "status"}>{message}</p>}
      </form>
    </section>
  );
}

function FundraisingPanel({ event, paid, participants }: { event?: PublicEvent; paid: number; participants: number }) {
  const [copyStatus, setCopyStatus] = useState("");
  const alias = configuredText(event?.settings.transfer_alias);
  const holder = configuredText(event?.settings.account_holder);
  const fundraising = event?.fundraising;
  const percentage = fundraising?.percentage;
  const progress = Math.min(100, Math.max(0, percentage ?? 0));

  async function copyAlias() {
    if (!alias) return;
    try {
      await navigator.clipboard.writeText(alias);
      setCopyStatus(alias);
    } catch {
      setCopyStatus("error");
    }
  }

  return (
    <section className={`panel fundraising ${styles.panel} ${styles.reveal}`} id="escabio" aria-labelledby="fundraising-title">
      <InvitationSectionHeader section="fundraising">
        <PanelTitle id="fundraising-title" icon="drink">La plata para el escabio culiau</PanelTitle>
      </InvitationSectionHeader>
      <div className="contribution"><span>Aporte por persona</span><strong>{event && event.settings.contribution === null ? "A confirmar" : formatPesos(event?.settings.contribution)}</strong></div>
      <dl className="fundraising-totals">
        <div><dt>Recaudado</dt><dd>{formatPesos(fundraising?.collected)}</dd></div>
        <div><dt>Esperado</dt><dd>{formatPesos(fundraising?.expected)}</dd></div>
        <div><dt>Pendiente</dt><dd>{formatPesos(fundraising?.outstanding)}</dd></div>
      </dl>
      <div className="progress-meta"><span>{event ? `${paid} de ${participants} pagaron` : "Pagos confirmados"}</span><strong>{formatPercentage(percentage)}</strong></div>
      <progress className="progress" max={100} value={progress} aria-label="Progreso de la recaudación" aria-valuetext={percentage == null ? "Sin porcentaje disponible" : formatPercentage(percentage)} />
      <div className="transfer">
        <div><span>Alias de transferencia</span><strong>{alias ?? (event ? "A confirmar" : "—")}</strong>{holder && <small>Titular: {holder}</small>}</div>
        {alias && <button type="button" className="copy-button" onClick={copyAlias} aria-label="Copiar alias"><Icon name={copyStatus === alias ? "check" : "copy"} /> {copyStatus === alias ? "Copiado" : "Copiar"}</button>}
      </div>
      {(copyStatus === alias || copyStatus === "error") && <p className="note" role="status">{copyStatus === "error" ? "No se pudo copiar. Podés seleccionar el alias y copiarlo." : "Alias copiado."}</p>}
    </section>
  );
}

const filters = ["Todos", "Alcohol", "Pagaron", "Pendientes"] as const;
type Filter = typeof filters[number];

function Guests({ guests, error }: { guests?: Guest[]; error: boolean }) {
  const [query, setQuery] = useState("");
  const [filter, setFilter] = useState<Filter>("Todos");
  const search = searchName(query);
  const visible = guests?.filter((guest) => {
    if (!searchName(guest.full_name).includes(search)) return false;
    if (filter === "Alcohol") return guest.drinks_alcohol;
    if (filter === "Pagaron") return guest.payment_status === "paid";
    if (filter === "Pendientes") return isPending(guest);
    return true;
  });

  return (
    <section className={`panel guests ${styles.panel} ${styles.reveal}`} id="invitados" aria-labelledby="guests-title">
      <PanelTitle id="guests-title" icon="users">¿Quiénes van?</PanelTitle>
      <div className="guest-tools">
        <label className="search"><Icon name="search" /><span className="sr-only">Buscar por nombre</span><input type="search" placeholder="Buscar por nombre" value={query} onChange={(event) => setQuery(event.target.value)} /></label>
        <div className="filters" role="group" aria-label="Filtrar invitados">
          {filters.map((option) => <button type="button" key={option} onClick={() => setFilter(option)} aria-pressed={option === filter}>{option}</button>)}
        </div>
      </div>
      {visible?.length ? (
        <table className="guest-list" aria-labelledby="guests-title">
          <thead>
            <tr><th scope="col">Nombre</th><th scope="col">¿Escabia?</th><th scope="col">¿Abonó?</th></tr>
          </thead>
          <tbody>
            {visible.map((guest) => <tr key={guest.id}>
              <td><strong>{guest.full_name}</strong></td>
              <td>{guest.drinks_alcohol ? "Sí" : "No"}</td>
              <td><span className={`payment-status ${guest.payment_status}`}>
                {guest.payment_status === "not_participating" ? "—" : paymentLabels[guest.payment_status]}
              </span></td>
            </tr>)}
          </tbody>
        </table>
      ) : <p className="empty" role="status">
        {!guests ? (error ? "No pudimos cargar la lista." : "Cargando invitados…") : guests.length ? "No hay invitados que coincidan con tu búsqueda." : "Todavía no hay invitados confirmados."}
      </p>}
    </section>
  );
}

export function PublicEventPage() {
  const { event, error, refresh } = usePublicEvent();
  const participants = event?.guests.filter((guest) => guest.drinks_alcohol).length ?? 0;
  const paid = event?.guests.filter((guest) => guest.payment_status === "paid").length ?? 0;
  const pending = event?.guests.filter(isPending).length ?? 0;
  const stats = [
    { label: "Invitados confirmados", value: event?.guests.length, icon: "users" },
    { label: "Anotados para el alcohol", value: participants, icon: "drink" },
    { label: "Pagaron", value: paid, icon: "check" },
    { label: "Pendientes de pago", value: pending, icon: "clock" },
  ] as const;
  return (
    <div className={`site-wrap ${styles.invitation}`}>
      <EventHeader settings={event?.settings} />
      <main>
        {error && <div className="load-error" role="alert"><span>{event ? "No pudimos actualizar los datos. Estás viendo la última información disponible." : "No pudimos cargar los datos del evento."}</span><button type="button" onClick={refresh}>Reintentar</button></div>}
        <dl className={`stats ${styles.stats}`} aria-label="Estadísticas de asistencia" aria-busy={!event && !error}>
          {stats.map(({ label, value, icon }) => <div key={label}><Icon name={icon} /><div><dt>{label}</dt><dd>{event ? value : "—"}</dd></div></div>)}
        </dl>
        <div className="main-grid">
          <AttendanceForm onConfirmed={refresh} />
          <FundraisingPanel event={event} paid={paid} participants={participants} />
        </div>
        <InvitationFilm />
        <Guests guests={event?.guests} error={error} />
        <PublicAlbum />
      </main>
      <footer className="site-footer">
        <span>{event?.settings.name ?? eventTitle}</span>
        <Link href="/login"><Icon name="lock" /> Administración</Link>
      </footer>
    </div>
  );
}
