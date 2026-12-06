/**
 * Read individual probe samples for the history chart.
 *
 * The catalog index only carries the rolled-up summary, because loading every
 * sample into it would bloat memory. Detail pages need the raw series, so this
 * reads the per-slug history file on demand.
 *
 * Server-only: uses node:fs. Do not import from a client component.
 */
import { readFileSync, existsSync } from "node:fs";
import { resolve } from "node:path";

export interface ProbeSample {
  at: string;
  ok: boolean;
  status: number | null;
  ms: number | null;
  error: string | null;
  conclusive: boolean;
}

const HISTORY_DIR = resolve(process.cwd(), "data/probe-history");

/** Return the probes for one slug, oldest first. Empty array when there is none. */
export function getProbeHistory(slug: string): ProbeSample[] {
  const path = resolve(HISTORY_DIR, `${slug}.json`);
  if (!existsSync(path)) return [];
  try {
    const raw = JSON.parse(readFileSync(path, "utf8").replace(/^\uFEFF/, ""));
    if (!Array.isArray(raw)) return [];
    return raw
      .filter((s) => s && typeof s.at === "string")
      .sort((a, b) => a.at.localeCompare(b.at))
      .map((s) => ({
        at: s.at,
        ok: Boolean(s.ok),
        status: typeof s.status === "number" ? s.status : null,
        ms: typeof s.ms === "number" ? s.ms : null,
        error: s.error ?? null,
        conclusive: s.conclusive !== false,
      }));
  } catch {
    return [];
  }
}
