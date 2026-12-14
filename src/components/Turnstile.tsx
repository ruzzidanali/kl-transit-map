"use client";

import { useEffect, useImperativeHandle, useRef, type Ref } from "react";

type TurnstileApi = { render: (el: HTMLElement, opts: Record<string, unknown>) => string; remove: (id: string) => void; reset: (id: string) => void };
export type TurnstileHandle = { reset: () => void };
/** True when a bot check is configured (tokens then are required). */
export const turnstileOn = () => !!process.env.NEXT_PUBLIC_TURNSTILE_SITE_KEY;
declare global {
  interface Window {
    turnstile?: TurnstileApi;
  }
}

const SRC = "https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit";

/** Cloudflare's bot check. Usually invisible; renders nothing at all when no site key is configured. */
/** Tokens are single-use: call `reset()` after each request that used one. */
export function Turnstile({ onToken, ref }: { onToken: (token: string | undefined) => void; ref?: Ref<TurnstileHandle> }) {
  const box = useRef<HTMLDivElement>(null);
  const widget = useRef<string | undefined>(undefined);
  useImperativeHandle(ref, () => ({
    reset() {
      onToken(undefined);
      if (widget.current && window.turnstile) window.turnstile.reset(widget.current);
    },
  }));
  const siteKey = process.env.NEXT_PUBLIC_TURNSTILE_SITE_KEY;
  useEffect(() => {
    if (!siteKey || !box.current) return;
    let id: string | undefined;
    let cancelled = false;
    const mount = () => {
      if (cancelled || !window.turnstile || !box.current) return;
      id = widget.current = window.turnstile.render(box.current, { sitekey: siteKey, appearance: "interaction-only", callback: (t: string) => onToken(t), "expired-callback": () => onToken(undefined) });
    };
    if (window.turnstile) mount();
    else {
      let s = document.querySelector<HTMLScriptElement>(`script[src="${SRC}"]`);
      if (!s) {
        s = document.createElement("script");
        s.src = SRC;
        s.async = true;
        document.head.appendChild(s);
      }
      s.addEventListener("load", mount);
    }
    return () => {
      cancelled = true;
      if (id && window.turnstile) window.turnstile.remove(id);
    };
  }, [siteKey, onToken]);
  return siteKey ? <div ref={box} /> : null;
}
