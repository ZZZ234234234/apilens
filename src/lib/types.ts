/** Catalog data model. One JSON file per entry under data/apis/. */

export type AuthType =
  | "none"
  | "apikey"
  | "oauth"
  | "user-agent"
  | "x-mashape-key"
  | string;

export type CorsSupport = "yes" | "no" | "unknown";

export type PricingModel = "free" | "freemium" | "paid" | "unknown";

export type ApiStatus = "active" | "degraded" | "down" | "unknown";

/**
 * Where a field's value came from.
 *
 *   upstream  — mechanically imported from a source list, never verified
 *   curated   — a human read the docs and wrote it
 *   measured  — our own probe produced it
 *   inferred  — derived by rule from other fields (lowest trust)
 */
export type Provenance = "upstream" | "curated" | "measured" | "inferred";

export interface ApiPricing {
  model: PricingModel;
  freeTier: boolean | null;
  notes: string | null;
}

export interface ApiEndpoint {
  method: "GET" | "POST" | "PUT" | "DELETE" | "PATCH" | "HEAD";
  path: string;
  summary: string;
  sampleUrl?: string | null;
}

/** The on-disk shape of data/apis/<slug>.json. */
export interface ApiRecord {
  name: string;
  slug: string;
  category: string;
  description: string;
  docsUrl: string;
  host?: string | null;
  baseUrl?: string | null;
  auth: AuthType;
  https: boolean;
  cors: CorsSupport;
  pricing: ApiPricing;
  endpoints?: ApiEndpoint[];
  tags?: string[];
  status?: ApiStatus;
  statusReason?: string | null;
  statusChangedAt?: string | null;
  verifiedAt?: string | null;
  featured?: boolean;
  sources?: string[];
  notes?: string | null;

  // Field-level provenance. Absent means "inherited from the entry's age",
  // which the UI renders as unverified rather than silently trusting it.
  descriptionSource?: Provenance;
  corsSource?: Provenance;
  corsCheckedAt?: string | null;
  /** Which path on the API host was measured, e.g. "/" or "/api/v1/status". */
  corsMeasuredPath?: string | null;
  /** "api_root" means we tested the host root; "documented_endpoint" means a route named in the vendor's OpenAPI document. */
  corsScope?: "api_root" | "documented_endpoint" | null;
  /** Response Content-Type of the measured call, kept as evidence. */
  corsContentType?: string | null;
  pricingSource?: Provenance;
  authSource?: Provenance;
  /** How baseUrl was obtained. */
  baseUrlSource?: "derived" | "openapi" | "refined" | "curated" | "unverified" | null;
  /** The OpenAPI document a baseUrl came from, for auditability. */
  baseUrlSourceUrl?: string | null;
  /** Set when the refined origin answers JSON but has nothing mounted at "/". */
  baseUrlEmptyRoot?: boolean;
  /** The path chosen for CORS measurement, and where it came from. */
  corsProbePath?: string | null;
  corsProbeMethod?: string | null;
  corsProbePathSource?: "openapi" | null;
}

export interface CategoryRecord {
  name: string;
  slug: string;
}

/** A single piece of evidence behind a field, as shown in the UI. */
export interface FieldTrust {
  value: string;
  source: Provenance | null;
  checkedAt: string | null;
  /** Human-readable caveat, e.g. "imported, never verified". */
  caveat: string | null;
  /** True when a measured value is old enough to warrant re-checking. */
  stale: boolean;
}

/** A catalog entry enriched with derived index data used by pages. */
export interface ApiEntry extends ApiRecord {
  categoryName: string;
  probes?: ProbeSummary;
  /** Whether this deployment's network can reach the host at all. */
  reachability?: "reachable" | "dns_fail" | "connect_fail" | "invalid_url";
  trust?: Record<string, FieldTrust>;
}

export interface ProbeSummary {
  uptime7d: number | null;
  uptime30d: number | null;
  p50ms: number | null;
  p95ms: number | null;
  lastCheckedAt: string | null;
  lastStatus: "up" | "down" | "unknown";
  /** How many observations this summary is computed from. */
  sampleCount?: number;
}

export interface CategoryWithCount extends CategoryRecord {
  count: number;
}
