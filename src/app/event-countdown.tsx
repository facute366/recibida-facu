"use client";

import { useSyncExternalStore } from "react";
import styles from "./event-countdown.module.css";

// Córdoba is UTC−03:00 at 16:00 on December 17, 2026.
const deadline = Date.parse("2026-12-17T16:00:00-03:00");
const listeners = new Set<() => void>();
let current: number | null = null;
let timer: ReturnType<typeof setTimeout> | undefined;

function syncClock() {
  clearTimeout(timer);
  const remaining = Math.max(0, deadline - Date.now());
  const next = Math.ceil(remaining / 1000);
  if (current !== next) {
    current = next;
    listeners.forEach((listener) => listener());
  }
  if (remaining > 0 && listeners.size) timer = setTimeout(syncClock, remaining % 1000 || 1000);
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  if (listeners.size === 1) document.addEventListener("visibilitychange", syncClock);
  syncClock();
  return () => {
    listeners.delete(listener);
    if (!listeners.size) {
      clearTimeout(timer);
      document.removeEventListener("visibilitychange", syncClock);
    }
  };
}

const snapshot = () => current;
const serverSnapshot = () => null;

export function EventCountdown({ placement = "hero" }: { placement?: "hero" | "album" }) {
  const seconds = useSyncExternalStore(subscribe, snapshot, serverSnapshot);
  const inAlbum = placement === "album";
  const units = [
    { label: "Días", value: seconds === null ? null : Math.floor(seconds / 86400) },
    { label: "Horas", value: seconds === null ? null : Math.floor(seconds / 3600) % 24 },
    { label: "Minutos", value: seconds === null ? null : Math.floor(seconds / 60) % 60 },
    { label: "Segundos", value: seconds === null ? null : seconds % 60 },
  ];

  return (
    <section className={`${styles.countdown} ${inAlbum ? styles.album : ""}`} aria-label={inAlbum ? "Cuenta regresiva del álbum" : "Cuenta regresiva de la recibida"}>
      {seconds === 0 ? <p className={styles.finished}>{inAlbum ? "En breve habilitamos el álbum" : "¡LLEGÓ EL DÍA!"}</p> : <>
        <h2 className={styles.heading}>{inAlbum ? "Andá preparando la cámara" : "FALTA CADA VEZ MENOS"}</h2>
        <dl className={styles.units} role="timer" aria-live="off">
          {units.map(({ label, value }) => (
            <div key={label}>
              <dt>{label}</dt>
              <dd><span key={value}>{value === null ? "—" : String(value).padStart(2, "0")}</span></dd>
            </div>
          ))}
        </dl>
      </>}
    </section>
  );
}
