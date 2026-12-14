import type { Line } from "@/lib/network";

/** A line's short code in its colour, e.g. KJL on red. */
export function LineBadge({ line, size = "sm" }: { line: Pick<Line, "short" | "color" | "name">; size?: "sm" | "md" }) {
  return (
    <span
      title={line.name}
      className={`inline-flex shrink-0 items-center justify-center rounded-md font-mono font-semibold text-white ${size === "md" ? "h-7 min-w-11 px-2 text-xs" : "h-5 min-w-9 px-1.5 text-[10px]"}`}
      style={{ background: line.color, color: line.color.toUpperCase() === "#FFCD00" || line.color.toUpperCase() === "#84BD00" ? "#1c1b19" : "#fff" }}
    >
      {line.short}
    </span>
  );
}
