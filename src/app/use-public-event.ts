"use client";

import { useEffect, useRef, useState } from "react";
import { watchEvent } from "@/lib/event-realtime";
import { loadPublicEvent, type PublicEvent } from "@/lib/public-event";
import { createSupabaseBrowserClient } from "@/lib/supabase/browser";

export function usePublicEvent() {
  const [event, setEvent] = useState<PublicEvent>();
  const [error, setError] = useState(false);
  const requestRefresh = useRef<() => void>(() => {});

  useEffect(() => {
    const controller = new AbortController();
    let client: ReturnType<typeof createSupabaseBrowserClient>;
    try {
      client = createSupabaseBrowserClient(true);
    } catch {
      const failure = setTimeout(() => setError(true), 0);
      return () => clearTimeout(failure);
    }

    let queued = false;
    let refreshing = false;
    let subscribed = false;
    let refreshFailed = false;
    let timer: ReturnType<typeof setTimeout> | undefined;

    async function refresh() {
      if (refreshing || controller.signal.aborted) return;
      refreshing = true;
      try {
        do {
          queued = false;
          try {
            const data = await loadPublicEvent(client, controller.signal);
            if (!controller.signal.aborted) {
              setEvent(data);
              setError(false);
              refreshFailed = false;
            }
          } catch {
            if (!controller.signal.aborted) {
              setError(true);
              refreshFailed = true;
            }
          }
        } while (queued && !controller.signal.aborted);
      } finally {
        refreshing = false;
      }
    }

    function scheduleRefresh() {
      clearTimeout(timer);
      timer = setTimeout(() => {
        queued = true;
        void refresh();
      }, 120);
    }

    function resume() {
      if (document.visibilityState === "visible") scheduleRefresh();
    }

    requestRefresh.current = scheduleRefresh;
    const stop = watchEvent(client, scheduleRefresh, (connected) => {
      subscribed = connected;
      if (connected) scheduleRefresh();
    });

    const fallback = setInterval(() => {
      if (!subscribed || refreshFailed) resume();
    }, 15000);

    document.addEventListener("visibilitychange", resume);
    window.addEventListener("online", resume);
    void refresh();

    return () => {
      controller.abort();
      requestRefresh.current = () => {};
      clearTimeout(timer);
      clearInterval(fallback);
      document.removeEventListener("visibilitychange", resume);
      window.removeEventListener("online", resume);
      stop();
    };
  }, []);

  return { event, error, refresh: () => requestRefresh.current() };
}
