import { createClient } from "@supabase/supabase-js";

const url = import.meta.env.VITE_SUPABASE_URL;
const anonKey = import.meta.env.VITE_SUPABASE_ANON_KEY;
const client = url && anonKey ? createClient(url, anonKey) : null;
let channelId = 0;

export const realtimeEnabled = Boolean(client);

export function subscribeToAlerts(onChange) {
  if (!client) return () => {};
  const channel = client.channel(`public-alerts-${++channelId}`)
    .on("postgres_changes", { event: "*", schema: "public", table: "alerts" }, onChange)
    .subscribe();
  return () => { client.removeChannel(channel); };
}
