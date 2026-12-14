"use client";

import { useEffect, useImperativeHandle, useMemo, useRef, type Ref } from "react";
import { gsap } from "gsap";
import { useT } from "@/i18n";
import { PointerTracker } from "@/lib/gestures";
import type { Layout } from "@/data/layout";
import { LABELS, type LabelSpot } from "@/data/labels";
import { toPathD, type P } from "@/lib/geometry";
import type { Network } from "@/lib/network";
import { trainPoint, type MapGeo, type RoutePiece } from "@/lib/drawing";
import type { ReportKind } from "@/lib/reports/status";
import type { TrainPos } from "@/lib/trains";
import { KIND_COLOR, KIND_ICON } from "./reportStyle";

export type MapHandle = { fit: (box: { x: number; y: number; w: number; h: number }, animate?: boolean) => void };

type Props = {
  net: Network;
  layout: Layout;
  geo: MapGeo;
  route: RoutePiece[] | null;
  routeStations: Set<string>;
  isolated: string | null;
  selected: string | null;
  reducedMotion: boolean;
  /** Called every frame for the trains to draw. */
  trains: () => TrainPos[];
  onStation: (id: string) => void;
  /** Worst live report per station: drawn as a small badge. */
  badges?: Record<string, { kind: ReportKind; confirmed: boolean }>;
  ref?: Ref<MapHandle>;
};

type View = { x: number; y: number; k: number };
const MIN_K = 0.25;
const MAX_K = 4;
/** Fitting to a short trip stops here, so names stay a readable size. */
const FIT_MAX_K = 2;

/** Default label spot from the direction the station's first line runs through it. */
function autoLabel(layout: Layout, stationId: string, lineIds: string[]): LabelSpot {
  const p = layout.stations[stationId];
  for (const id of lineIds) {
    const path = layout.paths[id];
    for (let i = 1; i < path.length; i++) {
      const a = path[i - 1];
      const b = path[i];
      const cross = (b.x - a.x) * (p.y - a.y) - (b.y - a.y) * (p.x - a.x);
      const within = Math.min(a.x, b.x) - 1e-6 <= p.x && p.x <= Math.max(a.x, b.x) + 1e-6 && Math.min(a.y, b.y) - 1e-6 <= p.y && p.y <= Math.max(a.y, b.y) + 1e-6;
      if (Math.abs(cross) < 1e-6 && within) {
        const dx = b.x - a.x;
        const dy = b.y - a.y;
        if (Math.abs(dy) < 1e-6) return { dx: 4, dy: -10, angle: -40 }; // horizontal run: angled names
        if (Math.abs(dx) < 1e-6) return { dx: 11, dy: 4 }; // vertical run: names to the right
        return dx * dy > 0 ? { dx: 10, dy: -4 } : { dx: 10, dy: 8 }; // diagonals
      }
    }
  }
  return { dx: 10, dy: 4 };
}

export function MapView({ net, layout, geo, route, routeStations, isolated, selected, reducedMotion, trains, onStation, badges = {}, ref }: Props) {
  const t = useT();
  const svg = useRef<SVGSVGElement>(null);
  const world = useRef<SVGGElement>(null);
  const linesGroup = useRef<SVGGElement>(null);
  const routeGroup = useRef<SVGGElement>(null);
  const trainGroup = useRef<SVGGElement>(null);
  const view = useRef<View>({ x: 0, y: 0, k: 1 });

  const apply = () => {
    const v = view.current;
    world.current?.setAttribute("transform", `translate(${v.x},${v.y}) scale(${v.k})`);
    svg.current?.setAttribute("data-zoom", v.k < 0.85 ? "far" : "near");
  };

  const fitView = (box: { x: number; y: number; w: number; h: number }) => {
    const el = svg.current;
    if (!el) return view.current;
    const { width, height } = el.getBoundingClientRect();
    // On desktop the planner panel covers the left; keep the box in the open part.
    const left = width >= 768 ? 400 : 0;
    const bottom = width < 768 ? height * 0.45 : 0;
    const w = width - left;
    const h = height - bottom;
    const k = Math.min(FIT_MAX_K, Math.max(MIN_K, Math.min(w / box.w, h / box.h)));
    return { k, x: left + (w - box.w * k) / 2 - box.x * k, y: (h - box.h * k) / 2 - box.y * k };
  };

  useImperativeHandle(ref, () => ({
    fit(box, animate = true) {
      const to = fitView(box);
      if (!animate || reducedMotion) {
        view.current = to;
        apply();
        return;
      }
      gsap.to(view.current, { ...to, duration: 1.1, ease: "power3.inOut", onUpdate: apply });
    },
  }));

  // First view: the whole network, lines drawing in one after another.
  useEffect(() => {
    view.current = fitView(geo.bounds);
    apply();
    const paths = linesGroup.current ? [...linesGroup.current.querySelectorAll<SVGPathElement>("path[data-line]")] : [];
    if (reducedMotion || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    // A context so cleanup (and React's strict-mode re-run) puts every element back as it was.
    const ctx = gsap.context(() => {
      const tl = gsap.timeline();
      paths.forEach((p, i) => {
        const len = p.getTotalLength();
        tl.fromTo(p, { strokeDasharray: len, strokeDashoffset: len }, { strokeDashoffset: 0, duration: 1.4, ease: "power2.inOut", clearProps: "strokeDasharray,strokeDashoffset" }, i * 0.12);
      });
      tl.from(svg.current!.querySelectorAll(".station"), { opacity: 0, duration: 0.4, stagger: 0.002, clearProps: "opacity" }, 0.6);
    }, svg);
    return () => ctx.revert();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [geo]);

  // Pan (drag), zoom (wheel / pinch), and taps on stations.
  useEffect(() => {
    const el = svg.current;
    if (!el) return;
    const tracker = new PointerTracker();
    let moved = 0;
    let pinchK = view.current.k;
    const zoomAt = (cx: number, cy: number, k: number) => {
      const v = view.current;
      const nk = Math.min(MAX_K, Math.max(MIN_K, k));
      v.x = cx - ((cx - v.x) * nk) / v.k;
      v.y = cy - ((cy - v.y) * nk) / v.k;
      v.k = nk;
      apply();
    };
    const local = (e: { clientX: number; clientY: number }) => {
      const r = el.getBoundingClientRect();
      return { x: e.clientX - r.left, y: e.clientY - r.top };
    };
    const down = (e: PointerEvent) => {
      gsap.killTweensOf(view.current);
      const p = local(e);
      tracker.down(e.pointerId, p.x, p.y, e.isPrimary);
      if (e.isPrimary) moved = 0;
      if (tracker.count === 2) pinchK = view.current.k;
    };
    const move = (e: PointerEvent) => {
      const p = local(e);
      const g = tracker.move(e.pointerId, p.x, p.y);
      if (!g) return;
      if (g.kind === "pinch") {
        zoomAt(g.cx, g.cy, pinchK * g.scale);
        moved += 10;
        return;
      }
      moved += Math.abs(g.dx) + Math.abs(g.dy);
      if (moved > 4) el.setPointerCapture?.(e.pointerId);
      view.current.x += g.dx;
      view.current.y += g.dy;
      apply();
    };
    const up = (e: PointerEvent) => {
      tracker.up(e.pointerId);
      if (e.type === "pointerup" && moved <= 4) {
        const target = (e.target as Element).closest?.("[data-station]");
        if (target) onStation(target.getAttribute("data-station")!);
      }
    };
    // iOS Safari's own pinch-zoom of the page would fight the map's pinch.
    const noPageZoom = (e: Event) => e.preventDefault();
    const wheel = (e: WheelEvent) => {
      e.preventDefault();
      gsap.killTweensOf(view.current);
      const p = local(e);
      zoomAt(p.x, p.y, view.current.k * Math.exp(-e.deltaY * (e.ctrlKey ? 0.01 : 0.0015)));
    };
    el.addEventListener("pointerdown", down);
    el.addEventListener("pointermove", move);
    el.addEventListener("pointerup", up);
    el.addEventListener("pointercancel", up);
    el.addEventListener("lostpointercapture", up);
    el.addEventListener("wheel", wheel, { passive: false });
    el.addEventListener("gesturestart", noPageZoom);
    el.addEventListener("gesturechange", noPageZoom);
    return () => {
      el.removeEventListener("pointerdown", down);
      el.removeEventListener("pointermove", move);
      el.removeEventListener("pointerup", up);
      el.removeEventListener("pointercancel", up);
      el.removeEventListener("lostpointercapture", up);
      el.removeEventListener("wheel", wheel);
      el.removeEventListener("gesturestart", noPageZoom);
      el.removeEventListener("gesturechange", noPageZoom);
    };
  }, [onStation]);

  // The route: drawn leg by leg, then a dot travels along it.
  useEffect(() => {
    const g = routeGroup.current;
    if (!g || !route?.length) return;
    const paths = [...g.querySelectorAll<SVGPathElement>("path[data-piece]")];
    const dot = g.querySelector<SVGCircleElement>("circle[data-dot]");
    const whole = g.querySelector<SVGPathElement>("path[data-whole]");
    if (reducedMotion) return;
    const tl = gsap.timeline();
    paths.forEach((p) => {
      const len = p.getTotalLength();
      tl.fromTo(p, { strokeDasharray: len, strokeDashoffset: len }, { strokeDashoffset: 0, duration: Math.min(1.2, 0.25 + len / 900), ease: "power1.inOut", clearProps: "strokeDasharray,strokeDashoffset" });
    });
    let dotTween: gsap.core.Tween | null = null;
    if (dot && whole) {
      const total = whole.getTotalLength();
      const state = { f: 0 };
      dotTween = gsap.to(state, {
        f: 1,
        duration: Math.max(3, total / 160),
        ease: "none",
        repeat: -1,
        repeatDelay: 0.6,
        delay: tl.duration(),
        onUpdate: () => {
          const pt = whole.getPointAtLength(state.f * total);
          dot.setAttribute("cx", String(pt.x));
          dot.setAttribute("cy", String(pt.y));
          dot.setAttribute("opacity", "1");
        },
      });
    }
    return () => {
      tl.kill();
      dotTween?.kill();
      paths.forEach((p) => {
        p.style.strokeDasharray = "";
        p.style.strokeDashoffset = "";
      });
    };
  }, [route, reducedMotion]);

  // Trains: a pool of dots moved every frame.
  useEffect(() => {
    let raf = 0;
    const tick = () => {
      const g = trainGroup.current;
      if (g) {
        const list = trains();
        const dots = g.children;
        for (let i = 0; i < dots.length; i++) {
          const c = dots[i] as SVGCircleElement;
          const tr = list[i];
          if (!tr || (isolated && tr.lineId !== isolated)) {
            c.setAttribute("r", "0");
            continue;
          }
          const p = trainPoint(geo, net, tr);
          c.setAttribute("cx", p.x.toFixed(1));
          c.setAttribute("cy", p.y.toFixed(1));
          c.setAttribute("r", "4.2");
          c.setAttribute("stroke", geo.byId[tr.lineId].color);
        }
      }
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [trains, geo, net, isolated]);

  const lineIdsAt = useMemo(() => {
    const m: Record<string, string[]> = {};
    for (const s of net.stations) m[s.id] = [...new Set(s.platforms.map((p) => p.lineId))];
    return m;
  }, [net]);
  const ends = useMemo(() => new Set(net.lines.flatMap((l) => [l.dirs[0].stops[0], l.dirs[0].stops[l.dirs[0].stops.length - 1]].map((s) => net.stationOf[s]))), [net]);
  const walkers = useMemo(() => new Set(net.walks.flatMap((w) => [w.a, w.b])), [net]);
  const dimAll = !!route?.length || !!isolated;
  const wholeRoute: P[] = route ? route.flatMap((r) => r.pts) : [];

  return (
    <svg ref={svg} className="map absolute inset-0 h-full w-full touch-none select-none" data-zoom="far" role="img" aria-label={t("app.mapLabel")}>
      <g ref={world}>
        {/* Walking links between differently named stations. */}
        {net.walks.map((w) => {
          const a = geo.stations[w.a];
          const b = geo.stations[w.b];
          return <line key={`${w.a}-${w.b}`} x1={a.x} y1={a.y} x2={b.x} y2={b.y} className="stroke-ink/40 dark:stroke-paper/40" strokeWidth={2.5} strokeDasharray="3 4" strokeLinecap="round" />;
        })}
        <g ref={linesGroup}>
          {geo.lines.map((l) => (
            <path
              key={l.id}
              data-line={l.id}
              d={toPathD(l.pts)}
              fill="none"
              stroke={l.color}
              strokeWidth={6.5}
              strokeLinejoin="round"
              strokeLinecap="round"
              className={dimAll && isolated !== l.id ? "dim" : ""}
            />
          ))}
        </g>
        <g ref={trainGroup} className={route?.length ? "dim" : ""}>
          {Array.from({ length: 520 }, (_, i) => (
            <circle key={i} r={0} className="fill-ink dark:fill-paper" strokeWidth={2.4} />
          ))}
        </g>
        {route?.length ? (
          <g ref={routeGroup}>
            {route.map((r, i) =>
              r.kind === "ride" ? (
                <g key={i}>
                  <path d={toPathD(r.pts)} fill="none" className="stroke-paper dark:stroke-night" strokeWidth={15} strokeLinecap="round" strokeLinejoin="round" />
                  <path data-piece d={toPathD(r.pts)} fill="none" stroke={r.color} strokeWidth={9} strokeLinecap="round" strokeLinejoin="round" />
                </g>
              ) : (
                <path key={i} data-piece d={toPathD(r.pts)} fill="none" className="stroke-ink dark:stroke-paper" strokeWidth={3} strokeDasharray="2 5" strokeLinecap="round" />
              ),
            )}
            <path data-whole d={toPathD(wholeRoute)} fill="none" stroke="none" />
            <circle data-dot r={7} opacity={0} className="fill-ink stroke-paper dark:fill-paper dark:stroke-night" strokeWidth={2.5} />
          </g>
        ) : (
          <g ref={routeGroup} />
        )}
        {net.stations.map((s) => {
          const p = geo.stations[s.id];
          const lines = lineIdsAt[s.id];
          const inter = lines.length > 1 || walkers.has(s.id);
          const onRoute = routeStations.has(s.id);
          const faded = dimAll && !onRoute && !(isolated && lines.includes(isolated));
          const spot = LABELS[s.name] ?? autoLabel(layout, s.id, lines);
          const major = inter || ends.has(s.id) || onRoute;
          return (
            <g key={s.id} data-station={s.id} className={`station cursor-pointer ${faded ? "dim" : ""}`} role="button" aria-label={s.name}>
              <circle cx={p.x} cy={p.y} r={14} fill="transparent" />
              <circle
                cx={p.x}
                cy={p.y}
                r={inter ? 7.5 : 4.6}
                className={`fill-paper dark:fill-night ${selected === s.id ? "stroke-ink dark:stroke-paper" : ""}`}
                stroke={selected === s.id ? undefined : inter ? "currentColor" : geo.byId[lines[0]].color}
                strokeWidth={inter ? 3 : 2.6}
              />
              <text
                x={p.x + spot.dx}
                y={p.y + spot.dy}
                textAnchor={spot.anchor ?? "start"}
                transform={spot.angle ? `rotate(${spot.angle} ${p.x + spot.dx} ${p.y + spot.dy})` : undefined}
                className={`label ${major ? "major" : ""} fill-current`}
                fontSize={inter ? 12.5 : 11}
                fontWeight={inter ? 600 : 450}
                style={{ paintOrder: "stroke" }}
                stroke="var(--label-halo)"
                strokeWidth={3.5}
              >
                {s.name}
              </text>
            </g>
          );
        })}
        {Object.entries(badges).map(([id, b]) => {
          const p = geo.stations[id];
          if (!p) return null;
          return (
            <g key={`b-${id}`} data-station={id} className="cursor-pointer" opacity={b.confirmed ? 1 : 0.6}>
              <circle cx={p.x + 9} cy={p.y - 9} r={8} fill={KIND_COLOR[b.kind]} className="stroke-paper dark:stroke-night" strokeWidth={2} />
              <text x={p.x + 9} y={p.y - 5.5} textAnchor="middle" fontSize={9}>
                {KIND_ICON[b.kind]}
              </text>
            </g>
          );
        })}
      </g>
    </svg>
  );
}
