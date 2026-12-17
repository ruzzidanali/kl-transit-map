"use client";

import { useSyncExternalStore } from "react";
import { useT } from "@/i18n";
import { directionLinks, isIOS } from "@/lib/directions";

const noop = () => () => {};
const iosSnapshot = () => isIOS(navigator.userAgent, navigator.maxTouchPoints ?? 0);

/** "Directions" → the rider's own maps app: Google Maps / Apple Maps to walk, Waze to drive. */
export function DirectionsMenu({ lat, lon, className = "" }: { lat: number; lon: number; className?: string }) {
  const t = useT();
  const ios = useSyncExternalStore(noop, iosSnapshot, () => false);
  const links = directionLinks({ lat, lon }, ios);
  return (
    <details className={`group relative inline-block ${className}`}>
      <summary className="cursor-pointer list-none rounded-full border border-line px-3 py-1 text-xs font-medium dark:border-white/10 [&::-webkit-details-marker]:hidden">
        🧭 {t("dir.button")} <span aria-hidden className="inline-block transition-transform group-open:rotate-180">▾</span>
      </summary>
      <ul className="absolute left-0 z-30 mt-1 min-w-48 overflow-hidden rounded-xl border border-line bg-paper text-sm shadow-lg dark:border-white/10 dark:bg-night-2">
        {links.map((l) => (
          <li key={l.app}>
            <a href={l.url} target="_blank" rel="noreferrer" className="block px-3 py-2 hover:bg-ink/5 dark:hover:bg-white/5">
              {t(l.app === "google" ? "dir.google" : l.app === "apple" ? "dir.apple" : "dir.waze")}
            </a>
          </li>
        ))}
      </ul>
    </details>
  );
}
