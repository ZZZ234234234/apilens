#!/usr/bin/env node
/**
 * Refine baseUrl for entries whose current value points at a web page.
 *
 * THE PROBLEM
 * -----------
 * 181 of our 430 CORS attempts returned `text/html`. Their baseUrl came from an
 * OpenAPI document whose `servers[0].url` was the vendor's marketing site, or from
 * a docs host that happens to be an api.* subdomain of a website. Measuring CORS
 * there describes a web page, not an API.
 *
 * THE APPROACH
 * ------------
 * Do not guess --test. For each affected entry, take the registrable domain and
 * try a small, ordered list of conventional API hosts. A candidate is accepted
 * only when it answers with a non-HTML payload. That is a measurement, not an
 * inference: we are asking "does this host behave like an API?" and letting the
 * server answer.
 *
 * Candidates, in order:
 *   api.<apex>       apis.<apex>      <apex> itself if the current host was www.*
 *
 * A candidate is rejected when it:
 *   - does not respond over HTTP
 *   - returns text/html
 *   - returns a 404 (nothing at the root, so nothing we can measure)
 *
 * Rejection is recorded too. "We tried api.example.com and it is a parking page"
 * is a useful fact.
 *
 * Usage:
 *   node scripts/refine-baseurl.mjs --dry-run
 *   node scripts/refine-baseurl.mjs --limit 100
 *   node scripts/refine-baseurl.mjs --concurrency 10
 *
 * Output:
 *   data/baseurl-refine.json   evidence for every candidate tried
 *   data/apis/<slug>.json      baseUrl + baseUrlSource: "refined"
 */
import { readFileSync, writeFileSync, readdirSync, existsSync } from "node:fs";
import { resolve, dirname } from "node:path";
import { fileURLToPath } from "node:url";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const apisDir = resolve(root, "data/apis");
const corsChecksPath = resolve(root, "data/cors-checks.json");
const outPath = resolve(root, "data/baseurl-refine.json");

const USER_AGENT = "APILensBot/0.1 (+https://github.com/ZZZ234234234/apilens)";
const TIMEOUT_MS = 7000;
const TEST_ORIGIN = "https://apilens.dev";

function readJsonSafe(path) {
  return JSON.parse(readFileSync(path, "utf8").replace(/^\uFEFF/, ""));
}

function parseArgs(argv) {
  const opts = { limit: Infinity, dryRun: false, concurrency: 10, all: false, slug: null };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a === "--dry-run") opts.dryRun = true;
    else if (a === "--all") opts.all = true;
    else if (a === "--limit") opts.limit = Number(argv[++i]) || Infinity;
    else if (a.startsWith("--limit=")) opts.limit = Number(a.slice(8)) || Infinity;
    else if (a === "--concurrency") opts.concurrency = Number(argv[++i]) || 10;
    else if (a.startsWith("--concurrency=")) opts.concurrency = Number(a.slice(14)) || 10;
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

function loadCorsChecks() {
  if (!existsSync(corsChecksPath)) return {};
  try {
    return readJsonSafe(corsChecksPath);
  } catch {
    return {};
  }
}

/**
 * Reduce a hostname to its registrable domain.
 *
 * This is a heuristic and it knows it: without the public suffix list we cannot
 * handle every case (example.co.uk, example.com.au). We keep the last two labels,
 * which is correct for .com/.net/.org/.io/.dev and wrong for two-part suffixes.
 * A wrong apex produces candidates that simply fail, which is a harmless outcome -- * the failure is recorded and nothing is written.
 */
function registrableDomain(hostname) {
  const host = hostname.toLowerCase();
  const parts = host.split(".");
  if (parts.length <= 2) return host;
  // Handle a few common two-label public suffixes so we do not produce
  // "co.uk" style candidates.
  const TWO_PART_SUFFIXES = new Set([
    "co.uk",
    "org.uk",
    "ac.uk",
    "com.au",
    "net.au",
    "org.au",
    "co.nz",
    "co.jp",
    "co.kr",
    "co.in",
    "com.br",
    "com.mx",
    "com.tr",
    "co.za",
    "com.sg",
    "com.hk",
    "co.il",
  ]);
  const lastTwo = parts.slice(-2).join(".");
  if (TWO_PART_SUFFIXES.has(lastTwo)) return parts.slice(-3).join(".");
  return lastTwo;
}

/** Candidate API origins for a given host, in preference order. */
function candidatesFor(hostname) {
  const apex = registrableDomain(hostname);
  const out = [];

  const add = (h) => {
    if (!out.includes(h)) out.push(h);
  };

  if (hostname.startsWith("www.")) {
    add(apex); // www.example.com -> example.com
  }
  add(`api.${apex}`);
  add(`apis.${apex}`);
  add(`api.${apex}`.replace(/^api\.api\./, "api.")); // guard against double api.

  return out.map((h) => `https://${h}`);
}

async function probeCandidate(origin) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), TIMEOUT_MS);
  const started = performance.now();
  try {
    const res = await fetch(origin, {
      method: "GET",
      redirect: "follow",
      signal: controller.signal,
      headers: {
        "User-Agent": USER_AGENT,
        Origin: TEST_ORIGIN,
        Accept: "application/json, */*;q=0.5",
      },
    });
    const ms = Math.round(performance.now() - started);
    const contentType = (res.headers.get("content-type") ?? "").toLowerCase();
    const acao = res.headers.get("access-control-allow-origin");

    let bodyPrefix = "";
    try {
      const text = await res.text();
      bodyPrefix = text.slice(0, 400);
    } catch {
      /* ignore */
    }

    const looksHtml =
      contentType.includes("text/html") ||
      /^\s*<!doctype html|^\s*<html/i.test(bodyPrefix);

    // JSON at the root, or a JSON-looking body even without a content type, is
    // the signal we want. A 401/403 with JSON is even stronger: the API exists and
    // wants credentials.
    const looksJson =
      contentType.includes("json") ||
      /^\s*[[{]/.test(bodyPrefix.trim());

    // A 404 that answers with JSON is still proof of an API host: the server
    // parsed the request and replied in its own format, there is simply nothing
    // mounted at "/". We keep the origin but flag it so the CORS prober knows the
    // root is empty and should not be treated as a policy statement.
    const isEmptyApiRoot = res.status === 404 && looksJson;

    const conclusive = !looksHtml && (res.status < 400 || res.status === 401 || res.status === 403);

    return {
      origin,
      status: res.status,
      ms,
      contentType: contentType.slice(0, 60),
      acao: acao ?? null,
      looksHtml,
      looksJson,
      isEmptyApiRoot,
      conclusive,
      accepted: (conclusive && looksJson) || isEmptyApiRoot,
    };
  } catch (err) {
    return {
      origin,
      status: null,
      ms: Math.round(performance.now() - started),
      error: String(err?.cause?.code ?? err?.message ?? "error").slice(0, 60),
      looksHtml: false,
      looksJson: false,
      conclusive: false,
      accepted: false,
    };
  } finally {
    clearTimeout(timer);
  }
}

async function refine(entry) {
  const currentOrigin = entry.baseUrl ? new URL(entry.baseUrl).origin : null;
  const hostname = new URL(entry.docsUrl || entry.baseUrl).hostname;
  const candidates = candidatesFor(hostname).filter((c) => c !== currentOrigin);

  const attempts = [];
  for (const origin of candidates) {
    const result = await probeCandidate(origin);
    attempts.push(result);
    if (result.accepted) {
      return {
        outcome: "refined",
        from: entry.baseUrl ?? null,
        baseUrl: result.origin,
        status: result.status,
        acao: result.acao,
        emptyRoot: result.isEmptyApiRoot ?? false,
        attempts,
        checkedAt: new Date().toISOString(),
      };
    }
  }

  return {
    outcome: "no_candidate",
    from: entry.baseUrl ?? null,
    attempts,
    checkedAt: new Date().toISOString(),
  };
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
  const corsChecks = loadCorsChecks();
  let entries = loadEntries();

  // Target: entries whose CORS attempt hit HTML. Those are the ones we know are
  // pointed at a web page rather than an API surface.
  const htmlSlugs = new Set(
    Object.entries(corsChecks)
      .filter(([, v]) => v?.reason === "html_response")
      .map(([slug]) => slug),
  );

  entries = entries.filter((e) => htmlSlugs.has(e.slug) && e.docsUrl);

  if (opts.slug) {
    entries = entries.filter((e) => e.slug === opts.slug);
    if (entries.length === 0) {
      console.error(`No html_response entry with slug "${opts.slug}"`);
      process.exit(1);
    }
  } else {
    const evidence = loadEvidence();
    if (!opts.all) {
      entries = entries.filter((e) => !evidence[e.slug]);
    }
    entries.sort((a, b) => a.slug.localeCompare(b.slug));
    entries = entries.slice(0, opts.limit);
  }

  console.log(
    `Refining baseUrl for ${entries.length} entries that currently return HTML${opts.dryRun ? " (dry run)" : ""}...`,
  );

  if (opts.dryRun) {
    for (const e of entries.slice(0, 15)) {
      console.log(`  ${e.slug.padEnd(34)} ${e.baseUrl ?? "(none)"} -> ${candidatesFor(new URL(e.docsUrl).hostname).join(", ")}`);
    }
    if (entries.length > 15) console.log(`  ... and ${entries.length - 15} more`);
    return;
  }

  const evidence = loadEvidence();
  const tally = { refined: 0, no_candidate: 0 };
  let done = 0;

  await pool(entries, opts.concurrency, async (entry) => {
    const result = await refine(entry);
    evidence[entry.slug] = result;
    tally[result.outcome] = (tally[result.outcome] ?? 0) + 1;
    done++;

    if (result.outcome === "refined") {
      const path = resolve(apisDir, entry.file);
      const record = readJsonSafe(path);
      record.baseUrl = result.baseUrl;
      record.baseUrlSource = "refined";
      record.baseUrlRefinedFrom = result.from;
      record.baseUrlCheckedAt = result.checkedAt;
      if (result.emptyRoot) record.baseUrlEmptyRoot = true;
      writeFileSync(path, JSON.stringify(record, null, 2) + "\n", "utf8");
      console.log(
        `  [refined] ${entry.slug.padEnd(32)} ${result.from ?? "(none)"} -> ${result.baseUrl} (HTTP ${result.status}${result.emptyRoot ? ", empty root" : ""})`,
      );
    }

    if (done % 20 === 0) writeFileSync(outPath, JSON.stringify(evidence, null, 2) + "\n", "utf8");
  });

  writeFileSync(outPath, JSON.stringify(evidence, null, 2) + "\n", "utf8");

  console.log(`\nrefined       ${tally.refined}`);
  console.log(`no_candidate  ${tally.no_candidate}`);
  console.log(`\nevidence written to data/baseurl-refine.json`);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
