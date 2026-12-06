#!/usr/bin/env node
/**
 * Discover API base URLs from published OpenAPI / Swagger specifications.
 *
 * WHY THIS, AND NOT A GUESS
 * -------------------------
 * CORS can only be measured against an API origin. 2,414 of 2,541 entries have no
 * `baseUrl`, so they cannot be measured at all. Earlier attempts to derive one
 * from the shape of the docs URL turned out badly: a path-based rule produced 699
 * "origins" including github.com and rapidapi.com, and measuring those is how you
 * write confidently wrong CORS values.
 *
 * An OpenAPI document is different. If a host serves a spec, that spec states the
 * server URL in machine-readable form. Reading `servers[0].url` out of it is not
 * an inference --it is the vendor telling us where the API lives.
 *
 * If no spec is found, the entry is left alone. There is no fallback, because
 * every fallback we tried manufactured false data.
 *
 * WHAT IT TRIES
 *   origin + /openapi.json
 *   origin + /swagger.json
 *   origin + /v3/api-docs        (springdoc default)
 *   origin + /api-docs           (older springfox)
 *
 * Only documents that parse as JSON and carry `openapi` or `swagger` are accepted.
 *
 * Usage:
 *   node scripts/discover-baseurl.mjs --dry-run
 *   node scripts/discover-baseurl.mjs --limit 500
 *   node scripts/discover-baseurl.mjs --concurrency 20
 *
 * Output:
 *   data/baseurl-discovery.json  --evidence for every attempt
 *   data/apis/<slug>.json        --baseUrl + baseUrlSource: "openapi"
 */
import { readFileSync, writeFileSync, readdirSync, existsSync } from "node:fs";
import { resolve, dirname } from "node:path";
import { fileURLToPath } from "node:url";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const apisDir = resolve(root, "data/apis");
const outPath = resolve(root, "data/baseurl-discovery.json");

const USER_AGENT = "APILensBot/0.1 (+https://github.com/ZZZ234234234/apilens; openapi discovery)";
const TIMEOUT_MS = 6000;

const CANDIDATE_PATHS = [
  "/openapi.json",
  "/swagger.json",
  "/v3/api-docs",
  "/api-docs",
  // Framework defaults and common layouts. Ordered cheapest-first.
  "/swagger/v1/swagger.json", // ASP.NET Core
  "/api/openapi.json",
  "/v1/openapi.json",
  "/api/v1/openapi.json",
  "/docs/openapi.json",
  "/.well-known/openapi.json",
  "/api-docs/swagger.json",
];

/**
 * Hosts where a spec search is meaningless. A docs URL on github.com means the
 * documentation is a README, not that GitHub serves this API's OpenAPI document.
 * Scanning these would burn requests and, worse, could attribute a platform's
 * own spec to an unrelated entry.
 */
const SKIP_HOSTS = [
  "github.com",
  "gitlab.com",
  "bitbucket.org",
  "readme.io",
  "readme.com",
  "postman.com",
  "rapidapi.com",
  "medium.com",
  "notion.so",
  "docs.google.com",
  "sites.google.com",
  "swagger.io",
  "stoplight.io",
  "npmjs.com",
  "pypi.org",
];

function isSkippedHost(host) {
  return SKIP_HOSTS.some((h) => host === h || host.endsWith(`.${h}`));
}

function readJsonSafe(path) {
  return JSON.parse(readFileSync(path, "utf8").replace(/^\uFEFF/, ""));
}

function parseArgs(argv) {
  const opts = { limit: Infinity, dryRun: false, concurrency: 16, all: false, slug: null };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a === "--dry-run") opts.dryRun = true;
    else if (a === "--all") opts.all = true;
    else if (a === "--limit") opts.limit = Number(argv[++i]) || Infinity;
    else if (a.startsWith("--limit=")) opts.limit = Number(a.slice(8)) || Infinity;
    else if (a === "--concurrency") opts.concurrency = Number(argv[++i]) || 16;
    else if (a.startsWith("--concurrency=")) opts.concurrency = Number(a.slice(14)) || 16;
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
 * Pull the server URL out of a spec.
 *
 * OpenAPI 3.x:  servers[0].url, possibly relative to the spec location.
 * Swagger 2.0: schemes[0] + host + basePath.
 */
function extractServerUrl(spec, base) {
  if (!spec || typeof spec !== "object") return null;

  // OpenAPI 3
  if (Array.isArray(spec.servers) && spec.servers.length > 0) {
    const raw = spec.servers[0]?.url;
    if (typeof raw === "string" && raw.trim()) {
      const resolved = resolveUrl(raw.trim(), base);
      if (resolved) return { url: resolved, via: "openapi3.servers" };
    }
  }

  // Swagger 2
  if (typeof spec.host === "string" && spec.host.trim()) {
    const scheme = Array.isArray(spec.schemes) && spec.schemes[0] ? spec.schemes[0] : "https";
    const basePath = typeof spec.basePath === "string" ? spec.basePath : "";
    const candidate = `${scheme}://${spec.host}${basePath}`;
    const resolved = resolveUrl(candidate, base);
    if (resolved) return { url: resolved, via: "swagger2.host" };
  }

  return null;
}

/** Resolve a possibly-relative server URL against the spec's own URL. */
function resolveUrl(candidate, base) {
  try {
    const u = new URL(candidate, base);
    if (!/^https?:$/.test(u.protocol)) return null;
    if (!u.hostname || u.hostname === "localhost") return null;
    return u.origin;
  } catch {
    return null;
  }
}

async function fetchJson(url) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), TIMEOUT_MS);
  try {
    const res = await fetch(url, {
      method: "GET",
      redirect: "follow",
      signal: controller.signal,
      headers: {
        "User-Agent": USER_AGENT,
        Accept: "application/json, application/yaml;q=0.8, */*;q=0.5",
      },
    });
    if (!res.ok) {
      try {
        await res.body?.cancel();
      } catch {
        /* ignore */
      }
      return { ok: false, status: res.status };
    }
    const text = await res.text();
    // Guard against a HTML 200 page that happens to be served at /openapi.json.
    if (text.length > 8_000_000) return { ok: false, status: 200, reason: "too_large" };
    let json;
    try {
      json = JSON.parse(text);
    } catch {
      return { ok: false, status: 200, reason: "not_json" };
    }
    return { ok: true, status: 200, json };
  } catch (err) {
    return { ok: false, status: null, reason: String(err?.cause?.code ?? err?.message ?? "error").slice(0, 60) };
  } finally {
    clearTimeout(timer);
  }
}

async function discover(entry) {
  let parsed;
  try {
    parsed = new URL(entry.docsUrl);
  } catch {
    return { outcome: "invalid_docs_url" };
  }

  const origin = parsed.origin;
  if (isSkippedHost(parsed.hostname.toLowerCase())) {
    return { outcome: "skipped_host", host: parsed.hostname };
  }

  const attempts = [];
  for (const path of CANDIDATE_PATHS) {
    const url = `${origin}${path}`;
    const res = await fetchJson(url);
    attempts.push({ url, ok: res.ok, status: res.status ?? null, reason: res.reason ?? null });

    if (res.ok && (res.json?.openapi || res.json?.swagger)) {
      const found = extractServerUrl(res.json, url);
      if (found) {
        return {
          outcome: "found",
          specUrl: url,
          baseUrl: found.url,
          via: found.via,
          specVersion: res.json.openapi ?? res.json.swagger ?? null,
          attempts,
        };
      }
      return { outcome: "spec_without_server", specUrl: url, attempts };
    }
  }

  return { outcome: "no_spec", attempts };
}

async function pool(items, concurrency, worker) {
  let index = 0;
  async function run() {
    while (true) {
      const i = index++;
      if (i >= items.length) return;
      await worker(items[i]);
    }
  }
  await Promise.all(Array.from({ length: Math.min(concurrency, items.length) }, run));
}

async function main() {
  const opts = parseArgs(process.argv.slice(2));
  let entries = loadEntries();

  if (opts.slug) {
    entries = entries.filter((e) => e.slug === opts.slug);
    if (entries.length === 0) {
      console.error(`No entry with slug "${opts.slug}"`);
      process.exit(1);
    }
  } else {
    const evidence = loadEvidence();
    // Only entries that still have no baseUrl, and skip ones we already gave up on
    // unless --all is passed. Re-scanning known misses every run is pure waste.
    entries = entries.filter((e) => e.docsUrl && !e.baseUrl);
    if (!opts.all) entries = entries.filter((e) => evidence[e.slug]?.outcome !== "no_spec");
    entries.sort((a, b) => a.slug.localeCompare(b.slug));
    entries = entries.slice(0, opts.limit);
  }

  console.log(
    `Discovering OpenAPI specs for ${entries.length} entries${opts.dryRun ? " (dry run)" : ""} with concurrency ${opts.concurrency}...`,
  );

  if (opts.dryRun) {
    for (const e of entries.slice(0, 15)) console.log(`  would scan ${e.slug} -> ${new URL(e.docsUrl).origin}`);
    if (entries.length > 15) console.log(`  ... and ${entries.length - 15} more`);
    return;
  }

  const evidence = loadEvidence();
  const tally = {
    found: 0,
    no_spec: 0,
    spec_without_server: 0,
    invalid_docs_url: 0,
    skipped_host: 0,
  };
  let done = 0;

  await pool(entries, opts.concurrency, async (entry) => {
    const result = await discover(entry);
    evidence[entry.slug] = { ...result, checkedAt: new Date().toISOString() };
    tally[result.outcome] = (tally[result.outcome] ?? 0) + 1;
    done++;

    if (result.outcome === "found") {
      const path = resolve(apisDir, entry.file);
      const record = readJsonSafe(path);
      record.baseUrl = result.baseUrl;
      record.baseUrlSource = "openapi";
      record.baseUrlSourceUrl = result.specUrl;
      record.baseUrlCheckedAt = new Date().toISOString();
      writeFileSync(path, JSON.stringify(record, null, 2) + "\n", "utf8");
      console.log(`  [found] ${entry.slug.padEnd(34)} ${result.baseUrl}  (${result.via})`);
    }

    if (done % 50 === 0) writeFileSync(outPath, JSON.stringify(evidence, null, 2) + "\n", "utf8");
  });

  writeFileSync(outPath, JSON.stringify(evidence, null, 2) + "\n", "utf8");

  console.log(`\nfound                ${tally.found}`);
  console.log(`no_spec              ${tally.no_spec}`);
  console.log(`spec_without_server  ${tally.spec_without_server}`);
  console.log(`skipped_host         ${tally.skipped_host ?? 0}`);
  if (tally.invalid_docs_url) console.log(`invalid_docs_url     ${tally.invalid_docs_url}`);
  console.log(`\nevidence written to data/baseurl-discovery.json`);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
