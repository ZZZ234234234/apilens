/**
 * Catalog loader.
 *
 * The catalog is plain JSON committed to the repo — no database, no build step.
 * Everything is loaded once per process and cached, so pages and API routes
 * share a single in-memory index.
 */
import { readFileSync, readdirSync } from "node:fs";
import { resolve } from "node:path";
import type {
  ApiEntry,
  ApiRecord,
  CategoryRecord,
  CategoryWithCount,
  ProbeSummary,
} from "./types";
import { buildTrust } from "./trust";

const DATA_DIR = resolve(process.cwd(), "data");
const APIS_DIR = resolve(DATA_DIR, "apis");

interface Index {
  entries: ApiEntry[];
  bySlug: Map<string, ApiEntry>;
  categories: CategoryWithCount[];
  byCategory: Map<string, ApiEntry[]>;
}

let index: Index | null = null;

function readJson<T>(path: string): T {
  // Strip a UTF-8 BOM. Windows editors (and PowerShell's default UTF8 encoding)
  // add one, and JSON.parse refuses the file. Contributors hit this constantly.
  const raw = readFileSync(path, "utf8").replace(/^\uFEFF/, "");
  return JSON.parse(raw) as T;
}

/** Load probe summaries written by scripts/probe.mjs, if any. */
function loadProbes(): Map<string, ProbeSummary> {
  const map = new Map<string, ProbeSummary>();
  try {
    const raw = readJson<Record<string, ProbeSummary>>(resolve(DATA_DIR, "probes.json"));
    for (const [slug, summary] of Object.entries(raw)) map.set(slug, summary);
  } catch {
    // No probe data yet — normal for a fresh checkout.
  }
  return map;
}

/**
 * Reachability records written by scripts/reachability.mjs.
 *
 * These describe whether this deployment's network can reach a host at all. They
 * are kept separate from probe results on purpose: "we cannot resolve this name
 * from here" is not the same claim as "this service is down", and the UI must not
 * conflate them.
 */
export type Reachability = "reachable" | "dns_fail" | "connect_fail" | "invalid_url";

function loadReachability(): Map<string, Reachability> {
  const map = new Map<string, Reachability>();
  try {
    const raw = readJson<Record<string, { outcome: Reachability }>>(
      resolve(DATA_DIR, "reachability.json"),
    );
    for (const [slug, record] of Object.entries(raw)) {
      if (record?.outcome) map.set(slug, record.outcome);
    }
  } catch {
    // Optional file: a fresh checkout may not have run the pre-check yet.
  }
  return map;
}

function buildIndex(): Index {
  const categories = readJson<CategoryRecord[]>(resolve(DATA_DIR, "categories.json"));
  const categoryNames = new Map(categories.map((c) => [c.slug, c.name]));
  const probes = loadProbes();
  const reachability = loadReachability();

  const entries: ApiEntry[] = [];
  for (const file of readdirSync(APIS_DIR)) {
    if (!file.endsWith(".json")) continue;
    const record = readJson<ApiRecord>(resolve(APIS_DIR, file));
    if (!record.slug || !record.name) continue;
    const entry: ApiEntry = {
      ...record,
      categoryName: categoryNames.get(record.category) ?? "Other",
      probes: probes.get(record.slug),
      reachability: reachability.get(record.slug),
    };
    entry.trust = buildTrust(entry);
    entries.push(entry);
  }

  entries.sort((a, b) => a.name.localeCompare(b.name, "en", { sensitivity: "base" }));

  const bySlug = new Map(entries.map((e) => [e.slug, e]));

  const byCategory = new Map<string, ApiEntry[]>();
  for (const entry of entries) {
    const list = byCategory.get(entry.category);
    if (list) list.push(entry);
    else byCategory.set(entry.category, [entry]);
  }

  const categoriesWithCount: CategoryWithCount[] = categories
    .map((c) => ({ ...c, count: byCategory.get(c.slug)?.length ?? 0 }))
    .filter((c) => c.count > 0)
    .sort((a, b) => b.count - a.count);

  return { entries, bySlug, categories: categoriesWithCount, byCategory };
}

export function getCatalog(): Index {
  if (!index) index = buildIndex();
  return index;
}

export function getAllApis(): ApiEntry[] {
  return getCatalog().entries;
}

export function getApi(slug: string): ApiEntry | undefined {
  return getCatalog().bySlug.get(slug);
}

export function getCategories(): CategoryWithCount[] {
  return getCatalog().categories;
}

export function getCategory(slug: string): CategoryWithCount | undefined {
  return getCatalog().categories.find((c) => c.slug === slug);
}

export function getApisByCategory(slug: string): ApiEntry[] {
  return getCatalog().byCategory.get(slug) ?? [];
}

/** Free-tier entries, used by /free and the homepage rail. */
export function getFreeApis(): ApiEntry[] {
  return getAllApis().filter((a) => a.pricing.model === "free" || a.pricing.freeTier === true);
}

export function getFeaturedApis(limit = 6): ApiEntry[] {
  const all = getAllApis();
  const featured = all.filter((a) => a.featured);
  if (featured.length >= limit) return featured.slice(0, limit);

  // Fall back to well-curated entries so a fresh checkout still has a good homepage.
  const rest = all
    .filter((a) => !a.featured && a.description.length > 40)
    .sort((a, b) => (b.docsUrl?.length ?? 0) - (a.docsUrl?.length ?? 0));
  return [...featured, ...rest].slice(0, limit);
}

/**
 * Same-category candidates for programmatic comparison pages.
 * Deterministic so builds are reproducible.
 */
export function getComparisonPairs(perCategory = 6): Array<[ApiEntry, ApiEntry]> {
  const pairs: Array<[ApiEntry, ApiEntry]> = [];
  for (const category of getCategories()) {
    const list = getApisByCategory(category.slug).slice(0, perCategory * 2);
    for (let i = 0; i + 1 < list.length; i += 2) {
      pairs.push([list[i], list[i + 1]]);
    }
  }
  return pairs;
}

/** Basic substring search across name, description and tags. */
export function searchApis(query: string, limit = 30): ApiEntry[] {
  const q = query.trim().toLowerCase();
  if (!q) return [];
  const terms = q.split(/\s+/).filter(Boolean);

  const scored = getAllApis()
    .map((api) => {
      const haystack = [api.name, api.description, api.categoryName, ...(api.tags ?? [])]
        .join(" ")
        .toLowerCase();
      let score = 0;
      if (api.name.toLowerCase() === q) score += 100;
      if (api.name.toLowerCase().startsWith(q)) score += 40;
      if (api.name.toLowerCase().includes(q)) score += 25;
      for (const term of terms) {
        if (haystack.includes(term)) score += 5;
        else return null;
      }
      return { api, score };
    })
    .filter((x): x is { api: ApiEntry; score: number } => x !== null)
    .sort((a, b) => b.score - a.score || a.api.name.localeCompare(b.api.name));

  return scored.slice(0, limit).map((x) => x.api);
}
