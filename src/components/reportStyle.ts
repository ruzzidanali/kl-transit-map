import type { ReportKind } from "@/lib/reports/status";
import type { DictKey } from "@/i18n/en";

export const KIND_ICON: Record<ReportKind, string> = { packed: "👥", delayed: "⏱", closed: "⛔", normal: "✅", other: "ℹ️" };
export const KIND_COLOR: Record<ReportKind, string> = { packed: "#d97706", delayed: "#ea580c", closed: "#dc2626", normal: "#16a34a", other: "#2563eb" };
export const KIND_KEY: Record<ReportKind, DictKey> = { packed: "report.kind.packed", delayed: "report.kind.delayed", closed: "report.kind.closed", normal: "report.kind.normal", other: "report.kind.other" };
/** Worst first, for choosing a station's badge. */
export const SEVERITY: ReportKind[] = ["closed", "delayed", "packed", "other", "normal"];
