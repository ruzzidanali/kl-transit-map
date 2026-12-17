"use client";

import { useT } from "@/i18n";

/** Shown once, on a first visit: points a new rider at the guide and at nearby stations. */
export function FirstTimeCard({ onNearby, onClose }: { onNearby: () => void; onClose: () => void }) {
  const t = useT();
  return (
    <section aria-labelledby="first-title" className="rounded-2xl border border-line bg-white/70 p-4 dark:border-white/10 dark:bg-white/5">
      <h2 id="first-title" className="font-semibold">
        🚆 {t("first.title")}
      </h2>
      <p className="mt-1 text-sm text-muted">{t("first.body")}</p>
      <div className="mt-3 flex flex-wrap gap-2 text-sm">
        <button onClick={onNearby} className="rounded-full bg-ink px-3 py-1.5 font-medium text-paper dark:bg-paper dark:text-ink">
          📍 {t("first.near")}
        </button>
        <a href="/guide" className="rounded-full border border-line px-3 py-1.5 font-medium dark:border-white/10">
          {t("first.guide")}
        </a>
        <button onClick={onClose} className="ml-auto px-2 text-muted underline-offset-2 hover:underline">
          {t("first.close")}
        </button>
      </div>
    </section>
  );
}
