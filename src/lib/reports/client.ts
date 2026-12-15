import type { Report } from "./status";

export type ReportRow = {
  id: string; station_id: string | null; line_id: string | null; kind: Report["kind"]; note: string | null;
  source: Report["source"]; source_url: string | null; created_at: string; last_seen_at: string;
  status: Report["status"]; still_count: number; cleared_count: number; flag_count: number;
};

export function rowToReport(r: ReportRow): Report {
  return {
    id: r.id, stationId: r.station_id, lineId: r.line_id, kind: r.kind, note: r.note, source: r.source, sourceUrl: r.source_url,
    createdAt: Date.parse(r.created_at), lastSeenAt: Date.parse(r.last_seen_at), status: r.status,
    stillCount: r.still_count, clearedCount: r.cleared_count, flagCount: r.flag_count,
  };
}

export type CreateBody = { stationId?: string; lineId?: string | null; kind?: string; note?: string; lat?: number; lon?: number; deviceId?: string; turnstileToken?: string };
export type ReportsClient = {
  available: boolean;
  list(): Promise<Report[]>;
  /** Calls back on every insert/update; `onState` says whether the live channel is up. Returns a stop function. */
  subscribe(onChange: (r: Report) => void, onState?: (live: boolean) => void): () => void;
  create(body: CreateBody): Promise<{ ok: boolean; status: number; id?: string; merged?: boolean; error?: string }>;
  vote(id: string, deviceId: string, vote: "still" | "cleared" | "flag", turnstileToken?: string): Promise<{ ok: boolean; status: number; error?: string }>;
};

const offline: ReportsClient = {
  available: false,
  list: async () => [],
  subscribe: () => () => {},
  create: async () => ({ ok: false, status: 503 }),
  vote: async () => ({ ok: false, status: 503 }),
};

async function post(url: string, body: unknown) {
  try {
    const res = await fetch(url, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) });
    const json = (await res.json().catch(() => ({}))) as { id?: string; merged?: boolean; error?: string };
    return { ok: res.ok, status: res.status, ...json };
  } catch {
    return { ok: false, status: 0 };
  }
}

/** Phones read reports straight from Supabase (anon key, read-only by row-level security) and write through our API. */
export function createReportsClient(env: { url?: string; anonKey?: string } | undefined): ReportsClient {
  if (!env?.url || !env.anonKey) return offline;
  const { url, anonKey } = env;
  // Loaded only when configured, so the app (and its tests) never need it otherwise.
  const supabase = import("@supabase/supabase-js").then(({ createClient }) => createClient(url, anonKey, { auth: { persistSession: false } }));
  return {
    available: true,
    async list() {
      try {
        const db = await supabase;
        const since = new Date(Date.now() - 2 * 3600_000).toISOString();
        const { data, error } = await db.from("reports").select("*").gte("last_seen_at", since).order("last_seen_at", { ascending: false }).limit(300);
        return error || !data ? [] : (data as ReportRow[]).map(rowToReport);
      } catch {
        return [];
      }
    },
    subscribe(onChange, onState) {
      let stopped = false;
      let cleanup = () => {};
      supabase
        .then((db) => {
          if (stopped) return;
          const ch = db
            .channel("reports")
            .on("postgres_changes", { event: "*", schema: "public", table: "reports" }, (p) => {
              const row = (p.new ?? null) as ReportRow | null;
              if (row && row.id) onChange(rowToReport(row));
            })
            .subscribe((status) => onState?.(status === "SUBSCRIBED"));
          cleanup = () => void db.removeChannel(ch);
        })
        .catch(() => onState?.(false));
      return () => {
        stopped = true;
        cleanup();
      };
    },
    create: (body) => post("/api/reports", body),
    vote: (id, deviceId, vote, turnstileToken) => post(`/api/reports/${encodeURIComponent(id)}/vote`, { deviceId, vote, turnstileToken }),
  };
}
