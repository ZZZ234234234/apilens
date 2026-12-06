#!/usr/bin/env node
/**
 * Probe worker.
 *
 * Sends one lightweight GET to each entry's documentation URL, records status
 * code and latency, and rolls the results into data/probes.json.
 *
 * Usage:
 *   node scripts/probe.mjs                 # probe everything (respects rate limit)
 *   node scripts/probe.mjs --limit 50      # probe the 50 least-recently checked
 *   node scripts/probe.mjs --slug github   # probe one entry
 *   node scripts/probe.mjs --dry-run       # print the plan, send nothing
 *
 * The worker is deliberately boring: sequential requests, one per entry, with a
 * delay between them. We are a guest on other people's servers.
 */
import { readFileSync, writeFileSync, readdirSync, existsSync, mkdirSync } from "node:fs";
import { resolve, dirname } from "node:path";
import { fileURLToPath } from "node:url";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const apisDir = resolve(root, "data/apis");
const probesPath = resolve(root, "data/probes.json");
const historyDir = resolve(root, "data/probe-history");

const USER_AGENT = "APILensBot/0.1 (+https://github.com/ZZZ234234234/apilens; catalog health check)";
const TIMEOUT_MS = 10_000;
const DELAY_MS = 400;
const HISTORY_DAYS = 90;

/** Consecutive conclusive failures before an entry is marked down. */
const DEAD_THRESHOLD = 3;

/** Tolerate a UTF-8 BOM, which Windows editors add by default. */
function readJsonSafe(path) {
  return JSON.parse(readFileSync(path, "utf8").replace(/^\uFEFF/, ""));
}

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
    .map((f) => ({ file: f, ...readJsonSafe(resolve(apisDir, f)) }));
}

function loadProbes() {
  if (!existsSync(probesPath)) return {};
  try {
    return readJsonSafe(probesPath);
  } catch {
    return {};
  }
}

/**
 * Reachability records from scripts/reachability.mjs.
 *
 * We use these to skip hosts that this network cannot reach at all. Probing them
 * would only produce timeouts, and timeouts are noise: they tell us nothing about
 * the service and they waste minutes per entry.
 */
function loadReachability() {
  const p = resolve(root, "data/reachability.json");
  if (!existsSync(p)) return {};
  try {
    return readJsonSafe(p);
  } catch {
    return {};
  }
}

/** Rolling history: data/probe-history/<slug>.json holds the last N samples. */
function loadHistory(slug) {
  const p = resolve(historyDir, `${slug}.json`);
  if (!existsSync(p)) return [];
  try {
    return readJsonSafe(p);
  } catch {
    return [];
  }
}

function saveHistory(slug, samples) {
  mkdirSync(historyDir, { recursive: true });
  const cutoff = Date.now() - HISTORY_DAYS * 86400_000;
  const kept = samples.filter((s) => new Date(s.at).getTime() >= cutoff).slice(-HISTORY_DAYS);
  writeFileSync(resolve(historyDir, `${slug}.json`), JSON.stringify(kept), "utf8");
}

function percentile(sorted, p) {
  if (sorted.length === 0) return null;
  const idx = Math.min(sorted.length - 1, Math.ceil((p / 100) * sorted.length) - 1);
  return sorted[Math.max(0, idx)];
}

function summarize(samples) {
  const now = Date.now();
  const within = (days) =>
    samples.filter((s) => now - new Date(s.at).getTime() <= days * 86400_000);

  const d7 = within(7);
  const d30 = within(30);
  const last = samples[samples.length - 1] ?? null;

  // A timeout from our own network is not evidence that the API is down. Only
  // samples where the remote host actually answered (or the domain failed to
  // resolve) count towards uptime.
  const conclusive = (list) => list.filter((s) => s.conclusive !== false);

  const uptime = (list) => {
    const c = conclusive(list);
    if (c.length === 0) return null;
    const ok = c.filter((s) => s.ok).length;
    return (ok / c.length) * 100;
  };

  const latencies = conclusive(d30)
    .map((s) => s.ms)
    .filter((n) => typeof n === "number")
    .sort((a, b) => a - b);

  return {
    uptime7d: uptime(d7),
    uptime30d: uptime(d30),
    p50ms: percentile(latencies, 50),
    p95ms: percentile(latencies, 95),
    lastCheckedAt: last?.at ?? null,
    lastStatus: last ? (last.ok ? "up" : last.conclusive === false ? "unknown" : "down") : "unknown",
    sampleCount: samples.length,
  };
}

/**
 * Classify a fetch failure.
 *
 * Not every network error is our fault, and the difference matters. But the
 * reverse is also true, and it burned us: from a network where DNS resolution is
 * unreliable (censorship, split-horizon DNS, a flaky resolver), ENOTFOUND is
 * NOT proof that a domain is dead.
 *
 * We saw this concretely. docs.aviationapi.com failed to resolve while
 * aviationapi.com resolved fine, and api.bilbop.org failed while bilbop.org
 * resolved. Same for several others. Treating those as dead would have marked
 * live services down and deleted them from the catalog.
 *
 * So a DNS failure is only *weak* evidence. It is recorded as inconclusive with
 * a distinct error code so it can be investigated, and it never counts towards
 * the dead-link threshold on its own.
 *
 * REAL uptime evidence comes from an HTTP response: the host answered.
 */
function classifyFailure(err) {
  const code = err?.cause?.code ?? err?.code ?? "";
  const message = String(err?.message ?? err);

  const dnsCodes = new Set(["ENOTFOUND", "EAI_AGAIN", "ENODATA"]);
  const isDns = dnsCodes.has(code) || /getaddrinfo|name not resolved/i.test(message);
  if (isDns) {
    // Inconclusive: could be a dead domain, could be our resolver.
    return { conclusive: false, error: `dns_${code || "failure"}` };
  }

  if (err?.name === "AbortError" || /timeout|aborted/i.test(message)) {
    return { conclusive: false, error: "timeout" };
  }

  // TLS and connection errors are ambiguous: a dead host and a hostile network
  // look identical from a single vantage point.
  return { conclusive: false, error: String(code || message).slice(0, 80) };
}

async function probeOne(entry) {
  const url = entry.docsUrl;
  if (!url || !/^https?:\/\//i.test(url)) {
    return { ok: false, status: null, ms: null, error: "invalid_url", conclusive: false };
  }

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), TIMEOUT_MS);
  const started = performance.now();

  try {
    const res = await fetch(url, {
      method: "GET",
      redirect: "follow",
      signal: controller.signal,
      headers: { "User-Agent": USER_AGENT, Accept: "text/html,application/json;q=0.9,*/*;q=0.8" },
    });
    const ms = Math.round(performance.now() - started);
    // Release the socket without downloading large pages.
    try {
      await res.body?.cancel();
    } catch {
      /* ignore */
    }
    // A 5xx from the host is a real signal. A 403/429 usually means bot filtering,
    // which says nothing about general availability, so we keep it inconclusive.
    const conclusive = res.status < 400 || res.status >= 500;
    return {
      ok: res.status >= 200 && res.status < 400,
      status: res.status,
      ms,
      error: null,
      conclusive,
    };
  } catch (err) {
    const ms = Math.round(performance.now() - started);
    const { conclusive, error } = classifyFailure(err);
    return { ok: false, status: null, ms, error, conclusive };
  } finally {
    clearTimeout(timer);
  }
}

/**
 * Count trailing conclusive failures. Inconclusive samples are skipped rather
 * than breaking the streak: if we failed to reach a host three times for reasons
 * that were our fault, that tells us nothing either way.
 */
function consecutiveFailures(samples) {
  let count = 0;
  for (let i = samples.length - 1; i >= 0; i--) {
    const s = samples[i];
    if (s.conclusive === false) continue;
    if (s.ok) break;
    count++;
  }
  return count;
}

/** Apply or clear the "down" status based on the current streak. */
function reconcileStatus(entry, streak) {
  const entryPath = resolve(apisDir, entry.file);
  if (!existsSync(entryPath)) return null;

  const record = readJsonSafe(entryPath);

  if (streak >= DEAD_THRESHOLD && record.status !== "down") {
    record.status = "down";
    record.statusReason = `${streak} consecutive conclusive failures`;
    record.statusChangedAt = new Date().toISOString();
    writeFileSync(entryPath, JSON.stringify(record, null, 2) + "\n", "utf8");
    return "down";
  }

  if (streak === 0 && record.status === "down") {
    record.status = "active";
    record.statusReason = null;
    record.statusChangedAt = new Date().toISOString();
    writeFileSync(entryPath, JSON.stringify(record, null, 2) + "\n", "utf8");
    return "recovered";
  }

  return null;
}

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

/** Write the summary file. Called periodically so an interrupted run keeps its work. */
function flushProbes(probes) {
  writeFileSync(probesPath, JSON.stringify(probes, null, 2) + "\n", "utf8");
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
    const probes = loadProbes();
    const reachability = loadReachability();

    // Skip hosts this network cannot reach. Probing them yields timeouts and
    // wastes the run; more importantly, it invites writing down "down" for a
    // service that is fine somewhere else.
    //
    // --reachable-only is the default when reachability data exists; pass
    // --all to ignore it.
    let skippedUnreachable = 0;
    if (!opts.all && Object.keys(reachability).length > 0) {
      const before = entries.length;
      entries = entries.filter((e) => {
        const r = reachability[e.slug];
        if (!r) return true; // not checked yet: give it a try
        return r.outcome === "reachable";
      });
      skippedUnreachable = before - entries.length;
    }

    // Least-recently-checked first so a --limit run rotates through the catalog.
    entries.sort((a, b) => {
      const ta = probes[a.slug]?.lastCheckedAt ?? "1970-01-01";
      const tb = probes[b.slug]?.lastCheckedAt ?? "1970-01-01";
      return ta.localeCompare(tb);
    });
    entries = entries.slice(0, opts.limit);

    if (skippedUnreachable > 0) {
      console.log(
        `Skipping ${skippedUnreachable} entries this network cannot reach (see data/reachability.json).\n` +
          `Use --all to probe them anyway.\n`,
      );
    }
  }

  console.log(`Probing ${entries.length} entries${opts.dryRun ? " (dry run)" : ""}...`);

  const probes = loadProbes();
  let checked = 0;
  let failed = 0;
  let marked = 0;

  for (const entry of entries) {
    if (opts.dryRun) {
      console.log(`  would probe ${entry.slug} -> ${entry.docsUrl}`);
      continue;
    }

    const result = await probeOne(entry);
    checked++;
    if (!result.ok) failed++;

    const sample = { at: new Date().toISOString(), ...result };
    const history = loadHistory(entry.slug);
    history.push(sample);
    saveHistory(entry.slug, history);

    probes[entry.slug] = summarize(history);

    const streak = consecutiveFailures(history);
    const transition = reconcileStatus(entry, streak);
    if (transition === "down") {
      marked++;
      console.log(`  [down] ${entry.slug} after ${streak} consecutive failures`);
    } else if (transition === "recovered") {
      console.log(`  [back] ${entry.slug} is reachable again`);
    }

    const verdict = result.ok ? "up  " : result.conclusive === false ? "????" : "DOWN";
    const statusText = String(result.status ?? "-").padStart(4);
    const msText = String(result.ms ?? "-").padStart(6);
    console.log(
      `  ${verdict} ${entry.slug.padEnd(36)} ${statusText} ${msText}ms${result.error ? `  (${result.error})` : ""}`,
    );

    // Checkpoint regularly. A 500-entry run takes many minutes, and losing the
    // whole batch to one Ctrl-C (or a closed terminal) is unacceptable.
    if (checked % 25 === 0) flushProbes(probes);

    await sleep(DELAY_MS);
  }

  if (!opts.dryRun) {
    flushProbes(probes);
    console.log(`\nWrote data/probes.json - ${checked - failed}/${checked} reachable.`);
    if (marked > 0) console.log(`Entries newly marked down: ${marked}`);
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
