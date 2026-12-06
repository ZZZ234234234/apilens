/**
 * Field-level trust.
 *
 * A directory that says "this field is true" is asking for blind trust. A
 * directory that says "this field was measured 3 days ago, that one was copied
 * from a list in 2023" lets the reader decide.
 *
 * These helpers turn a catalog entry's provenance fields into something the UI
 * can render consistently, and decide when a value is old enough to flag.
 */
import type { ApiEntry, FieldTrust, Provenance } from "./types";

/** Measured values older than this get a "stale" marker. */
const STALE_MEASURED_DAYS = 45;

/** Curated values older than this get a "may be out of date" marker. */
const STALE_CURATED_DAYS = 365;

function daysSince(iso: string | null | undefined): number | null {
  if (!iso) return null;
  const t = new Date(iso).getTime();
  if (Number.isNaN(t)) return null;
  return (Date.now() - t) / 86400_000;
}

function describeSource(source: Provenance | null, checkedAt: string | null, stale: boolean): string {
  if (source === "measured") {
    if (stale) return `Measured, but the last check was ${formatAge(checkedAt)} ago`;
    return `Measured by our own probe${checkedAt ? ` ${formatAge(checkedAt)}` : ""}`;
  }
  if (source === "curated") {
    if (stale) return "Checked by a contributor, but over a year ago";
    return `Checked by a contributor${checkedAt ? ` ${formatAge(checkedAt)}` : ""}`;
  }
  if (source === "inferred") return "Derived from other fields — lowest confidence";
  if (source === "upstream") return "Imported from an upstream list, never verified";
  return "No provenance recorded — treat as unverified";
}

function formatAge(iso: string | null): string {
  const days = daysSince(iso);
  if (days === null) return "";
  if (days < 1) return "today";
  if (days < 2) return "yesterday";
  if (days < 30) return `${Math.round(days)} days ago`;
  if (days < 365) return `${Math.round(days / 30)} months ago`;
  return `${Math.round(days / 365)} years ago`;
}

function build(
  value: string,
  source: Provenance | null,
  checkedAt: string | null,
): FieldTrust {
  const age = daysSince(checkedAt);
  const stale =
    source === "measured"
      ? age !== null && age > STALE_MEASURED_DAYS
      : source === "curated"
        ? age !== null && age > STALE_CURATED_DAYS
        : source === null || source === "upstream";

  return {
    value,
    source,
    checkedAt,
    caveat: describeSource(source, checkedAt, stale),
    stale,
  };
}

/** Build the trust map for an entry. Keys match the fields shown in the UI. */
export function buildTrust(entry: ApiEntry): Record<string, FieldTrust> {
  const corsCheckedAt = entry.corsCheckedAt ?? null;

  const corsTrust = build(entry.cors, entry.corsSource ?? null, corsCheckedAt);
  // Be explicit about what the CORS answer was measured against. A route named in
  // the vendor's OpenAPI document is much stronger evidence than the host root,
  // and a reader deciding whether browser code will work deserves to know which.
  if (entry.corsSource === "measured") {
    if (entry.corsScope === "documented_endpoint" && entry.corsMeasuredPath) {
      corsTrust.caveat = `${corsTrust.caveat}. Measured on ${entry.corsMeasuredPath}, a route named in the vendor's OpenAPI document. Other routes may differ.`;
    } else {
      corsTrust.caveat = `${corsTrust.caveat}. Measured against the API root ("/"), not a documented endpoint — a real endpoint may differ.`;
    }
  }

  return {
    cors: corsTrust,
    auth: build(entry.auth, entry.authSource ?? null, entry.verifiedAt ?? null),
    pricing: build(entry.pricing.model, entry.pricingSource ?? null, entry.verifiedAt ?? null),
    description: build("", entry.descriptionSource ?? null, entry.verifiedAt ?? null),
  };
}

export function sourceLabel(source: Provenance | null): string {
  switch (source) {
    case "measured":
      return "Measured";
    case "curated":
      return "Curated";
    case "inferred":
      return "Inferred";
    case "upstream":
      return "Imported";
    default:
      return "Unverified";
  }
}

/**
 * A single number for "how much of this entry is backed by evidence", used for
 * a sort option and a small badge.
 */
export function confidenceScore(entry: ApiEntry): number {
  const trust = entry.trust ?? buildTrust(entry);
  let score = 0;
  for (const field of Object.values(trust)) {
    if (field.source === "measured") score += 3;
    else if (field.source === "curated") score += 2;
    else if (field.source === "inferred") score += 1;
    // upstream / null contribute nothing
    if (field.stale) score -= 1;
  }
  return Math.max(0, score);
}
