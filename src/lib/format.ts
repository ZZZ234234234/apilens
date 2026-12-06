/**
 * Tailwind-friendly class helpers and small formatting utilities.
 */

export function cx(...parts: Array<string | false | null | undefined>): string {
  return parts.filter(Boolean).join(" ");
}

export function formatNumber(n: number): string {
  return new Intl.NumberFormat("en-US").format(n);
}

export function formatPercent(value: number | null | undefined, digits = 2): string {
  if (value === null || value === undefined) return "—";
  return `${value.toFixed(digits)}%`;
}

/**
 * How much weight a probe summary deserves, given how many samples it rests on.
 *
 * One successful check is not "100% uptime" in any meaningful sense — it is one
 * observation. Labelling it as such is the kind of false precision that makes a
 * monitoring dashboard untrustworthy.
 */
export type EvidenceLevel = "single" | "thin" | "moderate" | "solid";

export function evidenceLevel(samples: number | null | undefined): EvidenceLevel {
  const n = samples ?? 0;
  if (n <= 1) return "single";
  if (n < 5) return "thin";
  if (n < 20) return "moderate";
  return "solid";
}

export function evidenceLabel(level: EvidenceLevel): string {
  switch (level) {
    case "single":
      return "1 sample";
    case "thin":
      return "few samples";
    case "moderate":
      return "moderate";
    case "solid":
      return "solid";
  }
}

export function formatMs(value: number | null | undefined): string {
  if (value === null || value === undefined) return "—";
  if (value < 1) return "<1 ms";
  if (value >= 1000) return `${(value / 1000).toFixed(2)} s`;
  return `${Math.round(value)} ms`;
}

export function formatDate(iso: string | null | undefined): string {
  if (!iso) return "—";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "—";
  return d.toLocaleDateString("en-US", { year: "numeric", month: "short", day: "numeric" });
}

export function relativeTime(iso: string | null | undefined): string {
  if (!iso) return "never";
  const then = new Date(iso).getTime();
  if (Number.isNaN(then)) return "never";
  const diff = Date.now() - then;
  const minutes = Math.round(diff / 60000);
  if (minutes < 1) return "just now";
  if (minutes < 60) return `${minutes}m ago`;
  const hours = Math.round(minutes / 60);
  if (hours < 24) return `${hours}h ago`;
  const days = Math.round(hours / 24);
  if (days < 30) return `${days}d ago`;
  return formatDate(iso);
}

export function hostFromUrl(url: string | null | undefined): string {
  if (!url) return "";
  try {
    return new URL(url).hostname.replace(/^www\./, "");
  } catch {
    return "";
  }
}
