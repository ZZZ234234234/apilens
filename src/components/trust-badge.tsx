import type { FieldTrust } from "@/lib/types";
import { sourceLabel } from "@/lib/trust";

/**
 * Small inline marker showing where a value came from.
 *
 * Colour carries meaning:
 *   measured → green   (we tested it)
 *   curated  → blue    (a human checked it)
 *   inferred → amber   (derived, lowest confidence)
 *   upstream → grey    (copied, never verified)
 *   none     → grey    (unknown)
 * Stale values get a hatched outline so they are visible without reading.
 */
export function TrustBadge({ trust, compact = false }: { trust: FieldTrust; compact?: boolean }) {
  const label = sourceLabel(trust.source);
  const tone =
    trust.source === "measured"
      ? "bg-ok/12 text-ok"
      : trust.source === "curated"
        ? "bg-brand-soft text-brand"
        : trust.source === "inferred"
          ? "bg-warn/15 text-warn"
          : "bg-line/60 text-muted";

  return (
    <span
      title={trust.caveat ?? undefined}
      className={`inline-flex items-center gap-1 rounded px-1.5 py-0.5 text-[10px] font-medium ${tone} ${
        trust.stale ? "ring-1 ring-inset ring-muted/40" : ""
      }`}
    >
      {trust.source === "measured" && <span aria-hidden="true">●</span>}
      {label}
      {trust.stale && <span aria-hidden="true">·</span>}
      {trust.stale && <span>stale</span>}
      {!compact && trust.checkedAt && !trust.stale && (
        <span className="font-normal opacity-70">· {relativeShort(trust.checkedAt)}</span>
      )}
    </span>
  );
}

function relativeShort(iso: string): string {
  const days = (Date.now() - new Date(iso).getTime()) / 86400_000;
  if (!Number.isFinite(days) || days < 0) return "";
  if (days < 1) return "today";
  if (days < 30) return `${Math.round(days)}d`;
  if (days < 365) return `${Math.round(days / 30)}mo`;
  return `${Math.round(days / 365)}y`;
}

/** Legend explaining the four provenance levels. Used on /about and detail pages. */
export function TrustLegend() {
  const levels: Array<{ source: string; meaning: string; tone: string }> = [
    {
      source: "Measured",
      meaning:
        "Our probe worker produced this value. It has a timestamp and raw evidence. CORS is measured against the API host root, so a specific endpoint may differ.",
      tone: "bg-ok/12 text-ok",
    },
    {
      source: "Curated",
      meaning: "A contributor read the documentation and recorded it.",
      tone: "bg-brand-soft text-brand",
    },
    {
      source: "Derived",
      meaning: "Computed from other fields by rule. Useful, but not a primary source.",
      tone: "bg-warn/15 text-warn",
    },
    {
      source: "Imported",
      meaning: "Copied from an upstream list and never independently verified.",
      tone: "bg-line/60 text-muted",
    },
  ];

  return (
    <dl className="grid gap-2 text-sm sm:grid-cols-2">
      {levels.map((l) => (
        <div key={l.source} className="flex items-start gap-2">
          <dt className={`mt-0.5 shrink-0 rounded px-1.5 py-0.5 text-[10px] font-medium ${l.tone}`}>
            {l.source}
          </dt>
          <dd className="text-muted">{l.meaning}</dd>
        </div>
      ))}
    </dl>
  );
}
