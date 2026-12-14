"use client";

import { useId, useMemo, useState } from "react";
import { useT } from "@/i18n";
import { searchStations, type Network } from "@/lib/network";

type Props = { net: Network; label: string; value: string | null; onChange: (id: string | null) => void; placeholder?: string };

/** Type to find a station; arrow keys and Enter to choose. Shows each match's line colours. */
export function StationSearch({ net, label, value, onChange, placeholder }: Props) {
  const id = useId();
  const t = useT();
  const current = value ? net.stations.find((s) => s.id === value) : null;
  const [query, setQuery] = useState("");
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(0);
  const matches = useMemo(() => searchStations(net, query).slice(0, 8), [net, query]);
  const color = (lineId: string) => net.lines.find((l) => l.id === lineId)?.color ?? "#999";

  const choose = (sid: string) => {
    onChange(sid);
    setQuery("");
    setOpen(false);
  };

  return (
    <div className="relative">
      <label htmlFor={id} className="mb-1 block text-[11px] font-medium uppercase tracking-[0.14em] text-muted">
        {label}
      </label>
      <input
        id={id}
        role="combobox"
        aria-expanded={open && matches.length > 0}
        aria-controls={`${id}-list`}
        aria-autocomplete="list"
        aria-activedescendant={open && matches[active] ? `${id}-opt-${active}` : undefined}
        autoComplete="off"
        value={open ? query : current?.name ?? ""}
        placeholder={placeholder ?? t("search.placeholder")}
        onFocus={() => {
          setOpen(true);
          setQuery("");
          setActive(0);
        }}
        onBlur={() => setTimeout(() => setOpen(false), 120)}
        onChange={(e) => {
          setQuery(e.target.value);
          setOpen(true);
          setActive(0);
          if (!e.target.value) onChange(null);
        }}
        onKeyDown={(e) => {
          if (e.key === "ArrowDown") {
            e.preventDefault();
            setActive((a) => Math.min(matches.length - 1, a + 1));
          } else if (e.key === "ArrowUp") {
            e.preventDefault();
            setActive((a) => Math.max(0, a - 1));
          } else if (e.key === "Enter" && matches[active]) {
            e.preventDefault();
            choose(matches[active].id);
          } else if (e.key === "Escape") setOpen(false);
        }}
        className="w-full rounded-xl border border-line bg-white/70 px-3.5 py-2.5 text-[15px] outline-none transition focus:border-ink/40 focus:bg-white dark:border-white/10 dark:bg-white/5 dark:focus:bg-white/10"
      />
      {open && matches.length > 0 && (
        <ul id={`${id}-list`} role="listbox" className="absolute inset-x-0 top-full z-30 mt-1 max-h-72 overflow-auto rounded-xl border border-line bg-paper p-1 shadow-xl dark:border-white/10 dark:bg-night-2">
          {matches.map((s, i) => (
            <li
              key={s.id}
              id={`${id}-opt-${i}`}
              role="option"
              aria-selected={i === active}
              onMouseDown={(e) => {
                e.preventDefault();
                choose(s.id);
              }}
              onMouseEnter={() => setActive(i)}
              className={`flex cursor-pointer items-center justify-between gap-3 rounded-lg px-3 py-2 text-sm ${i === active ? "bg-ink/5 dark:bg-white/10" : ""}`}
            >
              <span>{s.name}</span>
              <span className="flex gap-1">
                {[...new Set(s.platforms.map((p) => p.lineId))].map((l) => (
                  <span key={l} className="h-2.5 w-2.5 rounded-full" style={{ background: color(l) }} />
                ))}
              </span>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
