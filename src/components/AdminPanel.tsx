"use client";

import { useCallback, useEffect, useState } from "react";
import type { Report } from "@/lib/reports/status";

type Row = Report & { networkCount: number };

/** Moderator-only. English only: it's for Ruzzidan, not riders. */
export function AdminPanel() {
  const [state, setState] = useState<"checking" | "login" | "ready" | "unavailable">("checking");
  const [rows, setRows] = useState<Row[]>([]);
  const [password, setPassword] = useState("");
  const [msg, setMsg] = useState("");

  const load = useCallback(async () => {
    const res = await fetch("/api/admin/reports", { cache: "no-store" });
    if (res.status === 401) return setState("login");
    if (!res.ok) return setState("unavailable");
    setRows(((await res.json()) as { reports: Row[] }).reports);
    setState("ready");
  }, []);
  useEffect(() => {
    void load();
  }, [load]);

  const login = async (e: React.FormEvent) => {
    e.preventDefault();
    const res = await fetch("/api/admin/login", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ password }) });
    setPassword("");
    if (res.ok) return load();
    setMsg(res.status === 429 ? "Too many tries. Wait 15 minutes." : res.status === 503 ? "Admin is not set up (ADMIN_PASSWORD)." : "Wrong password.");
  };

  const act = async (id: string, action: string, confirmCount?: number) => {
    const res = await fetch("/api/admin/act", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ id, action, confirmCount }) });
    if (res.status === 409) {
      const { count } = (await res.json()) as { count: number };
      if (window.confirm(`Hide ${count} report(s) from this network? Many phones can share one mobile network address.`)) return act(id, action, count);
      return;
    }
    if (res.status === 401) return setState("login");
    setMsg(res.ok ? "Done." : "That didn't work.");
    void load();
  };

  const logout = async () => {
    await fetch("/api/admin/logout", { method: "POST" });
    setState("login");
  };

  if (state === "checking") return <main className="p-8 text-sm text-muted">Checking…</main>;
  if (state === "unavailable") return <main className="p-8 text-sm">Moderation is unavailable (database or ADMIN_PASSWORD not set).</main>;
  if (state === "login")
    return (
      <main className="mx-auto max-w-sm p-8">
        <h1 className="mb-4 text-xl font-semibold">Moderation</h1>
        <form onSubmit={login} className="space-y-3">
          <input type="password" autoComplete="current-password" value={password} onChange={(e) => setPassword(e.target.value)} className="w-full rounded-lg border border-line bg-transparent px-3 py-2 dark:border-white/10" aria-label="Password" />
          <button className="w-full rounded-lg bg-ink px-3 py-2 text-paper dark:bg-paper dark:text-ink">Sign in</button>
          {msg && <p role="status" className="text-sm text-muted">{msg}</p>}
        </form>
      </main>
    );
  return (
    <main className="mx-auto max-w-5xl p-6">
      <div className="mb-4 flex items-center justify-between">
        <h1 className="text-xl font-semibold">Reports, last 24 hours ({rows.length})</h1>
        <div className="flex items-center gap-3 text-sm">
          {msg && <span role="status" className="text-muted">{msg}</span>}
          <button onClick={() => void load()} className="underline">Refresh</button>
          <button onClick={logout} className="underline">Sign out</button>
        </div>
      </div>
      <table className="w-full text-left text-sm">
        <thead className="text-muted">
          <tr>
            <th className="py-1">When</th><th>Station / line</th><th>Kind</th><th>Note</th><th>Status</th><th>Votes</th><th>Network</th><th />
          </tr>
        </thead>
        <tbody>
          {rows.map((r) => (
            <tr key={r.id} className="border-t border-line align-top dark:border-white/10">
              <td className="py-2 pr-2 font-mono text-xs">{new Date(r.createdAt).toLocaleTimeString("en-GB", { timeZone: "Asia/Kuala_Lumpur", hour: "2-digit", minute: "2-digit" })}</td>
              <td className="pr-2">{r.stationId ?? "—"} {r.lineId ? `(${r.lineId})` : ""}</td>
              <td className="pr-2">{r.kind}{r.source === "official" ? " · official" : ""}</td>
              <td className="max-w-xs break-words pr-2">{r.note ?? ""}</td>
              <td className="pr-2">{r.status}{r.moderated ? " (by you)" : ""}</td>
              <td className="pr-2 font-mono text-xs">✓{r.stillCount} ✗{r.clearedCount} ⚑{r.flagCount}</td>
              <td className="pr-2 font-mono text-xs">{r.networkCount}</td>
              <td className="space-x-2 whitespace-nowrap">
                {r.moderated ? <button onClick={() => act(r.id, "unhide")} className="underline">Unhide</button> : <button onClick={() => act(r.id, "hide")} className="underline">Hide</button>}
                <button onClick={() => act(r.id, "delete")} className="text-red-600 underline">Delete</button>
                {r.networkCount > 1 && <button onClick={() => act(r.id, "hideNetwork", -1)} className="underline">Hide network</button>}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </main>
  );
}
