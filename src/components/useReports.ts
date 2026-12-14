"use client";

import { useEffect, useMemo, useState } from "react";
import type { ReportsClient } from "@/lib/reports/client";
import { isActive, type Report } from "@/lib/reports/status";

/**
 * Live reports: everything the server pushes, merged by id. Falls back to polling every 60 s when
 * the live channel is down, and re-checks expiry every minute. Returns only reports that are active now.
 */
export function useReports(client: ReportsClient): { reports: Report[]; live: "live" | "polling" | "off" } {
  const [byId, setById] = useState<Map<string, Report>>(new Map());
  const [connected, setConnected] = useState(false);
  const [tick, setTick] = useState(0);

  useEffect(() => {
    if (!client.available) return;
    const merge = (list: Report[]) =>
      setById((cur) => {
        const next = new Map(cur);
        for (const r of list) next.set(r.id, r);
        return next;
      });
    client.list().then(merge);
    const stop = client.subscribe((r) => merge([r]), setConnected);
    return stop;
  }, [client]);

  useEffect(() => {
    if (!client.available || connected) return;
    const t = setInterval(() => client.list().then((list) => setById(new Map(list.map((r) => [r.id, r])))), 60_000);
    return () => clearInterval(t);
  }, [client, connected]);

  useEffect(() => {
    const t = setInterval(() => setTick((n) => n + 1), 60_000);
    return () => clearInterval(t);
  }, []);

  const reports = useMemo(() => {
    const now = Date.now();
    return [...byId.values()].filter((r) => isActive(r, now));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [byId, tick]);

  return { reports, live: !client.available ? "off" : connected ? "live" : "polling" };
}
