"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import type { AlbumPage } from "@/lib/album";
import { createSupabaseBrowserClient } from "@/lib/supabase/browser";

export function useAlbum() {
  const [data, setData] = useState<AlbumPage>();
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(false);
  const pages = useRef(1);
  const previews = useRef(new Map<string, { url: string; expires: number }>());
  const controller = useRef<AbortController | null>(null);
  const refresh = useCallback(async (more = false) => {
    if (more) pages.current += 1;
    controller.current?.abort();
    const request = new AbortController();
    controller.current = request;
    setLoading(true);
    try {
      let result: AlbumPage | undefined;
      let before: string | null = null;
      for (let index = 0; index < pages.current; index++) {
        const query = before ? `?before=${encodeURIComponent(before)}` : "";
        const response = await fetch(`/api/album${query}`, { signal: request.signal });
        if (!response.ok) throw new Error("No pudimos cargar el álbum");
        const page: AlbumPage = await response.json();
        result = result ? { ...page, photos: [...result.photos, ...page.photos] } : page;
        before = page.next;
        if (!before) break;
      }
      if (result && !request.signal.aborted) {
        const now = Date.now();
        const previous = previews.current;
        previews.current = new Map();
        result.photos = result.photos.map((photo) => {
          const cached = previous.get(photo.id);
          const fresh = cached && cached.expires > now ? cached : { url: photo.preview, expires: now + 2_700_000 };
          if (fresh.url) previews.current.set(photo.id, fresh);
          return { ...photo, preview: fresh.url };
        });
        setData(result);
        setError(false);
      }
    } catch {
      if (!request.signal.aborted) setError(true);
    } finally {
      if (!request.signal.aborted) setLoading(false);
    }
  }, []);

  useEffect(() => {
    let timer: ReturnType<typeof setTimeout> | undefined;
    let retry: ReturnType<typeof setTimeout> | undefined;
    let client: ReturnType<typeof createSupabaseBrowserClient> | undefined;
    let channel: ReturnType<ReturnType<typeof createSupabaseBrowserClient>["channel"]> | undefined;
    let stopped = false;
    let connected = false;
    let lastRefresh = Date.now();
    const schedule = () => {
      lastRefresh = Date.now();
      clearTimeout(timer);
      timer = setTimeout(() => void refresh(), 180);
    };
    function subscribe() {
      if (!client || stopped) return;
      channel = client.channel(`album-${globalThis.crypto.randomUUID?.() ?? Math.random()}`)
        .on("postgres_changes", { event: "*", schema: "public", table: "album_photos" }, schedule)
        .on("postgres_changes", { event: "UPDATE", schema: "public", table: "album_settings" }, schedule)
        .subscribe((status) => {
          if (stopped) return;
          connected = status === "SUBSCRIBED";
          if (connected) schedule();
          if (status === "CLOSED") {
            clearTimeout(retry);
            retry = setTimeout(subscribe, 2000);
          }
        });
    }
    try {
      client = createSupabaseBrowserClient(true);
      subscribe();
    } catch {
      // The HTTP endpoint remains usable without a Realtime connection.
    }
    schedule();
    const visible = () => { if (!document.hidden) schedule(); };
    const fallback = setInterval(() => {
      if (!connected || Date.now() - lastRefresh >= 2_700_000) visible();
    }, 60_000);
    document.addEventListener("visibilitychange", visible);
    window.addEventListener("online", schedule);
    return () => {
      stopped = true;
      clearInterval(fallback);
      clearTimeout(retry);
      clearTimeout(timer);
      controller.current?.abort();
      document.removeEventListener("visibilitychange", visible);
      window.removeEventListener("online", schedule);
      if (channel) void client?.removeChannel(channel);
    };
  }, [refresh]);

  return { data, loading, error, refresh };
}
