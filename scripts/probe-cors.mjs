#!/usr/bin/env node
/**
 * CORS prober.
 *
 * The `cors` field is the one column in every API directory that is both
 * frequently wrong and cheap to measure. So we measure it.
 *
 * Method:
 *   1. Resolve a callable origin for the entry (baseUrl, else the docs host root).
 *   2. Send an OPTIONS preflight with Origin and Access-Control-Request-Method.
 *   3. If that is inconclusive, send a GET with Origin and read the response.
 *
 * Result values:
 *   yes      --ACAO present and matches our origin or is "*"
 *   no       --the host answered and did not send ACAO
 *   unknown  --we could not get a conclusive answer (timeout, blocked, 5xx)
 *
 * Important: "unknown" is a real outcome, not a failure. A timeout says nothing
 * about the server's CORS policy.
 *
 * Usage:
 *   node scripts/probe-cors.mjs                  # every entry with a baseUrl
 *   node scripts/probe-cors.mjs --limit 200
 *   node scripts/probe-cors.mjs --slug github
 *   node scripts/probe-cors.mjs --all            # include entries without baseUrl
 *   node scripts/probe-cors.mjs --dry-run
 */
import { readFileSync, writeFileSync, readdirSync, existsSync, mkdirSync } from "node:fs";
import { resolve, dirname } from "node:path";
import { fileURLToPath } from "node:url";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const apisDir = resolve(root, "data/apis");
const outPath = resolve(root, "data/cors-checks.json");

const USER_AGENT = "APILensBot/0.1 (+https://github.com/ZZZ234234234/apilens)";
const TIMEOUT_MS = 8000;
const DELAY_MS = 300;
const TEST_ORIGIN = "https://apilens.dev";

function parseArgs(argv) {
  const opts = { limit: Infinity, slug: null, dryRun: false, all: false };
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
    .map((f) => ({ file: f, ...JSON.parse(readFileSync(resolve(apisDir, f), "utf8").replace(/^\uFEFF/, "")) }));
}

function loadResults() {
  if (!existsSync(outPath)) return {};
  try {
    return JSON.parse(readFileSync(outPath, "utf8").replace(/^\uFEFF/, ""));
  } catch {
    return {};
  }
}

/**
 * Where do we send the probe?
 *
 * ONLY baseUrl. Never docsUrl.
 *
 * This is the single most important rule in this file. Documentation sites are
 * HTML pages served by a CMS or static host, and they almost never send
 * Access-Control-Allow-Origin. Measuring one tells you about the marketing site,
 * not the API.
 *
 * Concretely: docs.0x.org returns no ACAO header, while api.0x.org returns "*".
 * An earlier version of this script fell back to docsUrl and wrote "no CORS"
 * into 57 catalog entries that were never actually measured. Those had to be
 * rolled back with scripts/rollback-cors.mjs.
 *
 * If an entry has no baseUrl, we do not know its API origin, so we cannot
 * measure it. Return null and let the caller record "unknown".
 *
 * WHICH PATH
 * ----------
 * Prefer `corsProbePath` when the entry has one: that is a route named in the
 * vendor's own OpenAPI document (see scripts/discover-endpoint.mjs), so a CORS
 * answer from it describes a real API surface rather than whatever happens to be
 * mounted at the host root.
 *
 * Root is the fallback, and every measurement records which of the two it used so
 * the UI can say how strong the evidence is.
 */
function probeTarget(entry) {
  const candidate = entry.baseUrl;
  if (!candidate) return null;
  try {
    const u = new URL(candidate);
    if (!/^https?:$/.test(u.protocol)) return null;

    const path =
      typeof entry.corsProbePath === "string" && entry.corsProbePath.startsWith("/")
        ? entry.corsProbePath
        : "/";

    return { origin: u.origin, url: `${u.origin}${path}`, path };
  } catch {
    return null;
  }
}

/**
 * Which status codes give us a meaningful answer about CORS policy?
 *
 *   2xx --the endpoint exists and answered. Missing ACAO means "no CORS".
 *   401/403 --plausible for a real API surface: it wants a key. Missing ACAO is
 *             meaningful only if we actually reached the API, not a CDN edge.
 *   404/405 --the path or method does not exist. A 404 page has no CORS policy
 *             to measure. Treating "no ACAO on a 404" as "CORS disabled" is how
 *             directories end up with confidently wrong data.
 *   5xx --broken or overloaded. Says nothing.
 *
 * So we only trust 2xx and the auth-ish 4xx codes, and we require the same
 * evidence from at least one pass.
 */
function isConclusiveStatus(status) {
  if (status >= 200 && status < 300) return true;
  return status === 401 || status === 403;
}

function classify(headers, origin) {
  const acao = headers.get("access-control-allow-origin");
  if (!acao) return "no";
  const value = acao.trim();
  if (value === "*" || value === origin) return "yes";
  // Some servers reflect the origin but only for an allowlist; we sent our own
  // origin, so a bare echo would have matched above. Anything else is a no.
  return "no";
}

/**
 * Record which path was measured and how much weight that carries.
 *
 * A route named in the vendor's OpenAPI document is the best evidence we can get
 * without credentials: it exists, the vendor says so, and it is the thing users
 * call. The host root is weaker --many APIs mount nothing there.
 */
function tagPath(result, path) {
  const documented = path && path !== "/";
  return {
    ...result,
    measuredPath: path ?? "/",
    scope: documented ? "documented_endpoint" : "api_root",
  };
}

function resultFrom(res, method, origin, ms) {
  const status = res.status;
  const acao = res.headers.get("access-control-allow-origin");

  // What did we actually hit? A response that is HTML is a web page, not an API
  // surface. Its CORS policy describes the marketing site, not the API, so a
  // missing ACAO there must not be reported as "the API has no CORS".
  //
  // This matters because an OpenAPI document can legitimately point at the
  // vendor's own website (Alchemy's does), and 327 of our entries share an origin
  // between docs and baseUrl.
  const contentType = (res.headers.get("content-type") ?? "").toLowerCase();
  const looksHtml = contentType.includes("text/html");

  // Positive evidence: the server is telling us it permits cross-origin reads.
  // Trust it regardless of status code.
  if (acao) {
    return {
      cors: classify(res.headers, origin),
      method,
      status,
      ms,
      reason: null,
      checkedAt: new Date().toISOString(),
      measuredPath: "/",
      scope: "api_root",
      contentType: contentType.slice(0, 60),
    };
  }

  if (looksHtml) {
    // We reached a rendered web page. There is no API surface here to measure.
    return {
      cors: "unknown",
      method,
      status,
      ms,
      reason: "html_response",
      contentType: contentType.slice(0, 60),
    };
  }

  // No ACAO. Whether that means "no CORS" depends entirely on the status code.
  if (isConclusiveStatus(status)) {
    return {
      cors: "no",
      method,
      status,
      ms,
      reason: null,
      checkedAt: new Date().toISOString(),
      measuredPath: "/",
      scope: "api_root",
      contentType: contentType.slice(0, 60),
    };
  }

  return {
    cors: "unknown",
    method,
    status,
    ms,
    reason: `inconclusive_status_${status}`,
    contentType: contentType.slice(0, 60),
  };
}

async function fetchWithTimeout(url, init) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), TIMEOUT_MS);
  try {
    const res = await fetch(url, { ...init, signal: controller.signal, redirect: "follow" });
    try {
      await res.body?.cancel();
    } catch {
      /* ignore */
    }
    return res;
  } finally {
    clearTimeout(timer);
  }
}

async function checkOne(entry) {
  const target = probeTarget(entry);
  if (!target) {
    return { cors: "unknown", method: null, status: null, ms: null, reason: "no_callable_url" };
  }

  const origin = TEST_ORIGIN;
  const commonHeaders = { "User-Agent": USER_AGENT, Origin: origin, Accept: "*/*" };

  // Pass 1: preflight. Most CORS-enabled APIs answer this explicitly.
  const started = performance.now();
  try {
    const res = await fetchWithTimeout(target.url, {
      method: "OPTIONS",
      headers: {
        ...commonHeaders,
        "Access-Control-Request-Method": "GET",
        "Access-Control-Request-Headers": "authorization,content-type",
      },
    });
    const ms = Math.round(performance.now() - started);
    const result = tagPath(resultFrom(res, "OPTIONS", origin, ms), target.path);

    // A conclusive answer from the preflight is the best evidence we can get.
    // Anything else (404/405 for "no OPTIONS route", 5xx, missing ACAO on a
    // status we do not trust) falls through to the GET pass.
    if (result.cors !== "unknown") return result;

    // Keep the preflight observation in case the GET pass fails entirely.
    var preflight = result;
  } catch {
    // fall through
  }

  // Pass 2: plain GET with an Origin header. Servers that allow simple requests
  // will echo ACAO here even when they do not answer preflights.
  const started2 = performance.now();
  try {
    const res = await fetchWithTimeout(target.url, { method: "GET", headers: commonHeaders });
    const ms = Math.round(performance.now() - started2);
    return tagPath(resultFrom(res, "GET", origin, ms), target.path);
  } catch (err) {
    const ms = Math.round(performance.now() - started2);
    if (typeof preflight !== "undefined") {
      // We learned something from the preflight (e.g. it answered 405), even if
      // it was not conclusive. Report that rather than a bare network error.
      return { ...preflight, ms: ms + preflight.ms };
    }
    return {
      cors: "unknown",
      method: "GET",
      status: null,
      ms,
      reason: String(err?.message ?? err).slice(0, 100),
    };
  }
}

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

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
    const prior = loadResults();

    // Rotation, not alphabet. A --limit run must make progress through the
    // catalog, otherwise every nightly run re-checks the same first N slugs.
    //
    // Order: never-checked first (oldest first), then entries whose last check
    // is oldest. Entries with a baseUrl are slightly favoured because measuring
    // the actual API origin is more useful than measuring the docs page.
    const rank = (e) => {
      const checked = prior[e.slug]?.checkedAt ?? "";
      return checked === "" ? 0 : 1;
    };

    // Only entries with a known API origin can be measured. Everything else is
    // skipped loudly rather than silently measured against the wrong host.
    const measurable = entries.filter((e) => Boolean(e.baseUrl));
    const skipped = entries.length - measurable.length;

    entries = measurable.sort((a, b) => {
      const ra = rank(a);
      const rb = rank(b);
      if (ra !== rb) return ra - rb;

      const ta = prior[a.slug]?.checkedAt ?? "";
      const tb = prior[b.slug]?.checkedAt ?? "";
      if (ta !== tb) return ta.localeCompare(tb);

      return a.slug.localeCompare(b.slug);
    });

    if (skipped > 0) {
      console.log(
        `${skipped} entries have no baseUrl and cannot be measured -skipping them.\n` +
          `Add a "baseUrl" to an entry to make it measurable.`,
      );
    }

    entries = entries.slice(0, opts.limit);
  }

  console.log(`Checking CORS for ${entries.length} entries${opts.dryRun ? " (dry run)" : ""}...`);

  const results = loadResults();
  let changed = 0;
  const tally = { yes: 0, no: 0, unknown: 0, same: 0 };

  /** Persist progress. A 400-entry run takes many minutes; losing it is wasteful. */
  const flush = () => {
    mkdirSync(dirname(outPath), { recursive: true });
    writeFileSync(outPath, JSON.stringify(results, null, 2) + "\n", "utf8");
  };

  let done = 0;
  for (const entry of entries) {
    if (opts.dryRun) {
      console.log(`  would check ${entry.slug} -> ${probeTarget(entry)?.url ?? "(no url)"}`);
      continue;
    }

    const result = await checkOne(entry);
    const previous = entry.cors;

    // Record the measurement separately from the catalog field. The catalog is
    // curated data; cors-checks.json is raw evidence.
    results[entry.slug] = result;
    tally[result.cors] = (tally[result.cors] ?? 0) + 1;

    const agrees = result.cors === previous;
    if (agrees) tally.same++;

    // Record provenance whenever we got a conclusive measurement -even one that
    // agrees. "Measured yes" and "copied yes from upstream" are different claims
    // and the UI must be able to tell them apart.
    if (result.cors !== "unknown") {
      const path = resolve(apisDir, entry.file);
      const current = JSON.parse(readFileSync(path, "utf8").replace(/^\uFEFF/, ""));
      const needsUpdate =
        current.cors !== result.cors ||
        current.corsSource !== "measured" ||
        !current.corsCheckedAt;

      if (needsUpdate) {
        current.cors = result.cors;
        current.corsSource = "measured";
        current.corsCheckedAt = result.checkedAt;
        // Be explicit about what was measured. "cors: no" against an API root is
        // weaker evidence than the same answer against a documented endpoint.
        current.corsMeasuredPath = result.measuredPath ?? "/";
        current.corsScope = result.scope ?? "api_root";
        if (result.contentType) current.corsContentType = result.contentType;
        writeFileSync(path, JSON.stringify(current, null, 2) + "\n", "utf8");
        if (!agrees) changed++;
      }
    }

    const mark = agrees ? " " : "->";
    console.log(
      `  ${mark} ${entry.slug.padEnd(34)} ${String(previous).padEnd(8)} ${mark} ${result.cors.padEnd(8)} ${String(result.status ?? "-").padStart(4)}  ${result.reason ?? ""}`,
    );

    done++;
    if (done % 20 === 0) flush();

    await sleep(DELAY_MS);
  }

  if (!opts.dryRun) {
    flush();
    console.log(
      `\nchecked ${entries.length}: ${tally.yes} yes, ${tally.no} no, ${tally.unknown} unknown`,
    );
    console.log(`catalog entries corrected: ${changed}`);
    console.log(`evidence written to data/cors-checks.json`);
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
