"use client";

import { useEffect, useState } from "react";
import { useT } from "@/i18n";
import { encodeHandover, platformOf, type Platform } from "@/lib/install";
import type { Saved } from "@/lib/store";

type BeforeInstall = Event & { prompt: () => Promise<void>; userChoice: Promise<{ outcome: string }> };

/** Android: an Install button. iPhone Safari: the Add-to-Home-Screen steps plus carrying saved data across. */
export function InstallHint({ saved, onDismiss }: { saved: Saved; onDismiss: () => void }) {
  const t = useT();
  const [platform, setPlatform] = useState<Platform>("other");
  const [deferred, setDeferred] = useState<BeforeInstall | null>(null);
  useEffect(() => {
    const standalone = window.matchMedia("(display-mode: standalone)").matches || (navigator as { standalone?: boolean }).standalone === true;
    setPlatform(platformOf(navigator.userAgent, standalone));
    const onPrompt = (e: Event) => {
      e.preventDefault();
      setDeferred(e as BeforeInstall);
    };
    window.addEventListener("beforeinstallprompt", onPrompt);
    return () => window.removeEventListener("beforeinstallprompt", onPrompt);
  }, []);

  if (saved.installHintDismissed) return null;
  if (deferred)
    return (
      <button
        onClick={async () => {
          await deferred.prompt();
          setDeferred(null);
        }}
        className="w-full rounded-xl bg-ink px-3 py-2 text-sm font-medium text-paper dark:bg-paper dark:text-ink"
      >
        ⬇ {t("install.button")}
      </button>
    );
  if (platform !== "ios-safari") return null;

  const hasData = saved.savedTrips.length > 0 || saved.following.stations.length > 0 || saved.following.lines.length > 0;
  const [before, after] = t("install.iosSteps").split("{icon}");
  return (
    <section aria-label={t("install.iosTitle")} className="space-y-2 rounded-2xl border border-line p-3 text-sm dark:border-white/10">
      <p className="font-semibold">{t("install.iosTitle")}</p>
      <p>
        {before}
        <svg aria-hidden viewBox="0 0 24 24" className="mx-0.5 inline h-4 w-4 align-text-bottom" fill="none" stroke="currentColor" strokeWidth="2">
          <path d="M12 3v12M8 7l4-4 4 4M5 12v7a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2v-7" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
        {after}
      </p>
      {hasData && (
        <div className="space-y-1">
          <a href={`/${encodeHandover(saved)}`} className="block rounded-xl border border-line px-3 py-2 text-center font-medium dark:border-white/10">
            {t("install.bring")}
          </a>
          <p className="text-xs text-muted">{t("install.bringHelp")}</p>
        </div>
      )}
      <a href="/can-do" className="block text-xs underline">
        {t("footer.canDo")}
      </a>
      <button onClick={onDismiss} className="text-xs text-muted underline">
        {t("install.dismiss")}
      </button>
    </section>
  );
}
