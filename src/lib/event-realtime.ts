import type { createSupabaseBrowserClient } from "./supabase/browser";

export function watchEvent(
  client: ReturnType<typeof createSupabaseBrowserClient>,
  onChange: () => void,
  onStatus: (connected: boolean) => void,
) {
  let closed = false;
  let retry: ReturnType<typeof setTimeout> | undefined;
  let channel: ReturnType<typeof client.channel>;

  function subscribe() {
    const topic = `event-${crypto.randomUUID ? crypto.randomUUID() : Math.random()}`;
    channel = client.channel(topic)
      .on("postgres_changes", { event: "*", schema: "public", table: "guests" }, onChange)
      .on("postgres_changes", { event: "*", schema: "public", table: "event_settings" }, onChange)
      .subscribe((status) => {
        if (closed) return;
        onStatus(status === "SUBSCRIBED");
        if (status === "CLOSED") {
          clearTimeout(retry);
          retry = setTimeout(subscribe, 2000);
        }
      });
  }

  subscribe();
  return () => {
    closed = true;
    clearTimeout(retry);
    void client.removeChannel(channel);
  };
}
