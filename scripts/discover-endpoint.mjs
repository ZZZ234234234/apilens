#!/usr/bin/env node
/**
 * Pick a real endpoint to measure CORS against, from the vendor's OpenAPI spec.
 *
 * WHY
 * ---
 * Measuring CORS at "/" is weak evidence, and for many APIs the root is not even a
 * real route (it returns 404 with a JSON body, or serves the marketing site). A
 * CORS policy is set per route, so the honest measurement is against a route the
 * vendor documents.
 *
 * The OpenAPI documents we already downloaded list every path and method. This
 * script reads them, picks the simplest safe GET, and records it as
 * `corsProbePath`. The CORS prober then targets that path instead of "/", and the
 * evidence records `scope: "documented_endpoint"`.
 *
 * PATH SELECTION
 * --------------
 * Prefer a GET that takes no parameters, because we must not send credentials or
 * invent IDs. Scoring favours:
 *   - no path parameters          (cannot construct a valid URL otherwise)
 *   - no required query params    (cannot guess values)
 *   - short paths                 (closer to a health/status route)
 *   - 200/2xx responses declared  (the route demonstrably works)
 *
 * If nothing qualifies, no path is recorded and the entry keeps the root scope.
 *
 * Usage:
 *   node scripts/discover-endpoint.mjs --dry-run
 *   node scripts/discover-endpoint.mjs --limit 100
 *   node scripts/discover-endpoint.mjs --all
 */
import { readFileSync, writeFileSync, readdirSync, existsSync } from "node:fs";
import { resolve, dirname } from "node:path";
import { fileURLToPath } from "node:url";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const apisDir = resolve(root, "data/apis");
const outPath = resolve(root, "data/endpoint-discovery.json");

const USER_AGENT = "APILensBot/0.1 (+https://github.com/ZZZ234234234/apilens; endpoint discovery)";
const TIMEOUT_MS = 8000;
const MAX_SPEC_BYTES = 6_000_000;

function readJsonSafe(path) {
  return JSON.parse(readFileSync(path, "utf8").replace(/^\uFEFF/, ""));
}

function parseArgs(argv) {
  const opts = { limit: Infinity, dryRun: false, all: false, slug: null };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a === "--dry-run") opts.dryRun = true;
    else if (a === "--all") opts.all = true;
    else if (a === "--limit") opts.limit = Number(argv[++i]) || Infinity;
    else if (a.startsWith("--limit=")) opts.limit = Number(a.slice(8)) || Infinity;
    else if (a === "--slug") opts.slug = argv[++i];
    else if (a.startsWith("--slug=")) opts.slug = a.slice(7);
  }
  return opts;
}

function loadEntries() {
  return readdirSync(apisDir)
    .filter((f) => f.endsWith(".json"))
    .map((f) => ({ file: f, ...readJsonSafe(resolve(apisDir, f)) }));
}

function loadEvidence() {
  if (!existsSync(outPath)) return {};
  try {
    return readJsonSafe(outPath);
  } catch {
    return {};
  }
}

/**
 * Score a (path, method, operation) triple for "cleanest thing to measure".
 * Higher is better; null means unusable.
 */
function scoreOperation(path, method, op) {
  if (method.toLowerCase() !== "get") return null;

  // The spec document itself is not an API surface worth measuring: it is a static
  // file, and its CORS policy describes asset hosting, not the API.
  if (/\b(openapi|swagger|api-docs|redoc)\b/i.test(path)) return null;
  if (/\.(json|yaml|yml)$/i.test(path) && /spec|openapi|swagger|docs/i.test(path)) return null;

  // A path parameter means we cannot build a valid URL without inventing an id.
  if (/\{[^}]+\}/.test(path)) return null;

  const params = Array.isArray(op?.parameters) ? op.parameters : [];
  const requiredQuery = params.filter(
    (p) => p?.in === "query" && p?.required === true,
  );
  if (requiredQuery.length > 0) return null;

  const responses = op?.responses ?? {};
  const codes = Object.keys(responses);
  const hasOk = codes.some((c) => /^2\d\d$/.test(c));

  let score = 0;
  if (hasOk) score += 10;
  // Shorter paths tend to be uptime/status/health style routes.
  score += Math.max(0, 20 - path.split("/").filter(Boolean).length * 4);
  // Heuristic: these words usually mark a lightweight, always-available route.
  if (/health|status|ping|version|info|meta/i.test(path)) score += 15;
  // Penalise routes that look expensive, stateful, or destructive.
  if (/search|upload|export|batch|admin|webhook|delete|create|update/i.test(path)) score -= 8;
  // A route listing a collection is more likely to be public and cheap than one
  // that mutates something.
  return score;
}

/** Extract the best measurable endpoint path from a spec. */
function pickEndpoint(spec) {
  const paths = spec?.paths;
  if (!paths || typeof paths !== "object") return null;

  let best = null;
  for (const [path, item] of Object.entries(paths)) {
    if (!item || typeof item !== "object") continue;
    for (const method of ["get"]) {
      const op = item[method];
      if (!op) continue;
      const score = scoreOperation(path, method, op);
      if (score === null) continue;
      if (!best || score > best.score) {
        best = { path, method: method.toUpperCase(), score };
      }
    }
  }
  return best;
}

async function fetchSpec(url) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), TIMEOUT_MS);
  try {
    const res = await fetch(url, {
      method: "GET",
      redirect: "follow",
      signal: controller.signal,
      headers: { "User-Agent": USER_AGENT, Accept: "application/json" },
    });
    if (!res.ok) return { ok: false, status: res.status };
    const text = await res.text();
    if (text.length > MAX_SPEC_BYTES) return { ok: false, status: 200, reason: "too_large" };
    try {
      return { ok: true, spec: JSON.parse(text) };
    } catch {
      return { ok: false, status: 200, reason: "not_json" };
    }
  } catch (err) {
    return { ok: false, reason: String(err?.cause?.code ?? err?.message ?? "error").slice(0, 60) };
  } finally {
    clearTimeout(timer);
  }
}

async function main() {
  const opts = parseArgs(process.argv.slice(2));
  let entries = loadEntries();

  // Only entries where we know a spec URL: that is where a documented path exists.
  entries = entries.filter((e) => e.baseUrlSourceUrl && e.baseUrl);

  if (opts.slug) {
    entries = entries.filter((e) => e.slug === opts.slug);
    if (entries.length === 0) {
      console.error(`No entry with slug "${opts.slug}"`);
      process.exit(1);
    }
  } else {
    const evidence = loadEvidence();
    if (!opts.all) entries = entries.filter((e) => !evidence[e.slug]);
    entries.sort((a, b) => a.slug.localeCompare(b.slug));
    entries = entries.slice(0, opts.limit);
  }

  console.log(
    `Discovering a measurable endpoint for ${entries.length} entries${opts.dryRun ? " (dry run)" : ""}...`,
  );

  if (opts.dryRun) {
    for (const e of entries.slice(0, 10)) console.log(`  ${e.slug.padEnd(34)} ${e.baseUrlSourceUrl}`);
    if (entries.length > 10) console.log(`  ... and ${entries.length - 10} more`);
    return;
  }

  const evidence = loadEvidence();
  const tally = { found: 0, no_usable_path: 0, spec_unavailable: 0 };
  let done = 0;

  for (const entry of entries) {
    const res = await fetchSpec(entry.baseUrlSourceUrl);
    if (!res.ok) {
      evidence[entry.slug] = {
        outcome: "spec_unavailable",
        reason: res.reason ?? `status_${res.status}`,
        checkedAt: new Date().toISOString(),
      };
      tally.spec_unavailable++;
    } else {
      const picked = pickEndpoint(res.spec);
      if (picked) {
        evidence[entry.slug] = {
          outcome: "found",
          path: picked.path,
          method: picked.method,
          score: picked.score,
          specUrl: entry.baseUrlSourceUrl,
          checkedAt: new Date().toISOString(),
        };
        tally.found++;

        const path = resolve(apisDir, entry.file);
        const record = readJsonSafe(path);
        record.corsProbePath = picked.path;
        record.corsProbeMethod = picked.method;
        record.corsProbePathSource = "openapi";
        writeFileSync(path, JSON.stringify(record, null, 2) + "\n", "utf8");
        console.log(`  [found] ${entry.slug.padEnd(34)} ${picked.method} ${picked.path}`);
      } else {
        evidence[entry.slug] = {
          outcome: "no_usable_path",
          specUrl: entry.baseUrlSourceUrl,
          checkedAt: new Date().toISOString(),
        };
        tally.no_usable_path++;
      }
    }

    done++;
    if (done % 25 === 0) writeFileSync(outPath, JSON.stringify(evidence, null, 2) + "\n", "utf8");
  }

  writeFileSync(outPath, JSON.stringify(evidence, null, 2) + "\n", "utf8");

  console.log(`\nfound            ${tally.found}`);
  console.log(`no_usable_path   ${tally.no_usable_path}`);
  console.log(`spec_unavailable ${tally.spec_unavailable}`);
  console.log(`\nevidence written to data/endpoint-discovery.json`);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
