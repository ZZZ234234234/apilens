#!/usr/bin/env node
/**
 * Reachability pre-check.
 *
 * Purpose: separate "this service is broken" from "we cannot reach it from here".
 * Those are different facts, and conflating them is how a directory ends up
 * calling live services dead.
 *
 * METHOD
 * ------
 * The obvious implementation --resolve the name, then open a TCP socket --is not
 * good enough. It produced false negatives in practice: docs.github.com,
 * api.nasa.gov and unsplash.com were all recorded as dns_fail while answering
 * HTTP 200 moments later in the probe.
 *
 * The reason is that node's `lookup()` goes through the system resolver, which
 * honours hosts files, caches and any interception in front of it. The HTTP stack
 * uses those same paths but adds proxies, connection reuse and retries.
 *
 * So the authority is an actual HTTP request. We still record raw DNS/TCP detail
 * because it is useful for diagnosing why something failed, but the outcome is
 * decided by whether the host answered over HTTP.
 *
 * OUTCOMES
 *   reachable    --an HTTP request completed (any status code)
 *   dns_fail     --DNS failed AND the HTTP attempt failed with a name error
 *   connect_fail --DNS resolved but no HTTP response could be obtained
 *   invalid_url  --the entry has no parseable docs URL
 *
 * A failure outcome is never treated as evidence the service is down.
 *
 * Usage:
 *   node scripts/reachability.mjs
 *   node scripts/reachability.mjs --limit 300
 *   node scripts/reachability.mjs --slug github
 *   node scripts/reachability.mjs --all          # re-check everything
 *   node scripts/reachability.mjs --concurrency 16
 *   node scripts/reachability.mjs --dry-run
 */
import { readFileSync, writeFileSync, readdirSync, existsSync } from "node:fs";
import { resolve, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { lookup } from "node:dns/promises";
import { connect } from "node:net";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const apisDir = resolve(root, "data/apis");
const outPath = resolve(root, "data/reachability.json");

const DNS_TIMEOUT_MS = 3500;
const CONNECT_TIMEOUT_MS = 4000;
const HTTP_TIMEOUT_MS = 9000;

const USER_AGENT = "APILensBot/0.1 (+https://github.com/ZZZ234234234/apilens; reachability check)";

function readJsonSafe(path) {
  return JSON.parse(readFileSync(path, "utf8").replace(/^\uFEFF/, ""));
}

function parseArgs(argv) {
  const opts = { limit: Infinity, slug: null, dryRun: false, concurrency: 12, all: false };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a === "--dry-run") opts.dryRun = true;
    else if (a === "--all") opts.all = true;
    else if (a === "--limit") opts.limit = Number(argv[++i]) || Infinity;
    else if (a.startsWith("--limit=")) opts.limit = Number(a.slice(8)) || Infinity;
    else if (a === "--concurrency") opts.concurrency = Number(argv[++i]) || 12;
    else if (a.startsWith("--concurrency=")) opts.concurrency = Number(a.slice(14)) || 12;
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

function loadResults() {
  if (!existsSync(outPath)) return {};
  try {
    return readJsonSafe(outPath);
  } catch {
    return {};
  }
}

function withTimeout(promise, ms, label) {
  return new Promise((resolvePromise, reject) => {
    const timer = setTimeout(() => reject(new Error(label)), ms);
    promise.then(
      (v) => {
        clearTimeout(timer);
        resolvePromise(v);
      },
      (e) => {
        clearTimeout(timer);
        reject(e);
      },
    );
  });
}

function tcpConnect(host, port) {
  return new Promise((resolvePromise, reject) => {
    const socket = connect({ host, port });
    const timer = setTimeout(() => {
      socket.destroy();
      reject(new Error("connect_timeout"));
    }, CONNECT_TIMEOUT_MS);
    socket.once("connect", () => {
      clearTimeout(timer);
      socket.destroy();
      resolvePromise(true);
    });
    socket.once("error", (err) => {
      clearTimeout(timer);
      socket.destroy();
      reject(err);
    });
  });
}

async function checkOne(entry) {
  const url = entry.docsUrl;
  let parsed;
  try {
    parsed = new URL(url);
  } catch {
    return { outcome: "invalid_url", host: null, checkedAt: new Date().toISOString() };
  }

  const host = parsed.hostname;
  const port = parsed.port ? Number(parsed.port) : parsed.protocol === "https:" ? 443 : 80;
  const checkedAt = new Date().toISOString();

  // Diagnostic detail. Failure here does not decide the outcome.
  let dnsOk = false;
  let tcpOk = false;
  let dnsError = null;
  let tcpError = null;

  try {
    await withTimeout(lookup(host), DNS_TIMEOUT_MS, "dns_timeout");
    dnsOk = true;
  } catch (err) {
    dnsError = String(err?.code ?? err?.message ?? "dns_error");
  }

  if (dnsOk) {
    try {
      await tcpConnect(host, port);
      tcpOk = true;
    } catch (err) {
      tcpError = String(err?.code ?? err?.message ?? "connect_error");
    }
  }

  // The authoritative check: did the host answer over HTTP?
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), HTTP_TIMEOUT_MS);
  try {
    const res = await fetch(url, {
      method: "GET",
      redirect: "follow",
      signal: controller.signal,
      headers: { "User-Agent": USER_AGENT, Accept: "*/*" },
    });
    try {
      await res.body?.cancel();
    } catch {
      /* ignore */
    }
    return {
      outcome: "reachable",
      host,
      port,
      httpStatus: res.status,
      dnsOk,
      tcpOk,
      checkedAt,
    };
  } catch (err) {
    const nameError = /ENOTFOUND|EAI_AGAIN|getaddrinfo/i.test(String(err?.cause?.code ?? err?.message ?? ""));
    return {
      outcome: nameError && !dnsOk ? "dns_fail" : "connect_fail",
      host,
      port,
      dnsOk,
      tcpOk,
      dnsError,
      tcpError,
      error: String(err?.cause?.code ?? err?.message ?? "unknown").slice(0, 80),
      checkedAt,
    };
  } finally {
    clearTimeout(timer);
  }
}

async function pool(items, concurrency, worker) {
  let index = 0;
  async function run() {
    while (true) {
      const i = index++;
      if (i >= items.length) return;
      await worker(items[i], i);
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
    const prior = loadResults();
    entries = entries.filter((e) => e.docsUrl);
    if (!opts.all) entries = entries.filter((e) => !prior[e.slug]);
    entries.sort((a, b) => a.slug.localeCompare(b.slug));
    entries = entries.slice(0, opts.limit);
  }

  console.log(
    `Checking reachability for ${entries.length} entries${opts.dryRun ? " (dry run)" : ""} with concurrency ${opts.concurrency}...`,
  );

  if (opts.dryRun) {
    for (const e of entries.slice(0, 20)) console.log(`  would check ${e.slug} -> ${e.docsUrl}`);
    if (entries.length > 20) console.log(`  ... and ${entries.length - 20} more`);
    return;
  }

  const prior = loadResults();
  const tally = { reachable: 0, dns_fail: 0, connect_fail: 0, invalid_url: 0 };
  let done = 0;

  await pool(entries, opts.concurrency, async (entry) => {
    const result = await checkOne(entry);
    prior[entry.slug] = result;
    tally[result.outcome] = (tally[result.outcome] ?? 0) + 1;
    done++;
    if (done % 25 === 0) writeFileSync(outPath, JSON.stringify(prior, null, 2) + "\n", "utf8");
  });

  writeFileSync(outPath, JSON.stringify(prior, null, 2) + "\n", "utf8");

  console.log(`\nreachable    ${tally.reachable}`);
  console.log(`dns_fail     ${tally.dns_fail}`);
  console.log(`connect_fail ${tally.connect_fail}`);
  if (tally.invalid_url > 0) console.log(`invalid_url  ${tally.invalid_url}`);
  console.log(`\nwritten to data/reachability.json (${Object.keys(prior).length} records)`);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
