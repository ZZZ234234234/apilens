#!/usr/bin/env node
/**
 * Coverage report.
 *
 * Prints how much of the catalog is backed by each provenance level. This is the
 * honest scoreboard for the project: it shows the gap between "2,541 entries"
 * and "2,541 verified entries", which is the number that actually matters.
 *
 * Usage: node scripts/coverage.mjs
 */
import { readFileSync, readdirSync, existsSync } from "node:fs";
import { resolve, dirname } from "node:path";
import { fileURLToPath } from "node:url";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const apisDir = resolve(root, "data/apis");

function readJsonSafe(path) {
  return JSON.parse(readFileSync(path, "utf8").replace(/^\uFEFF/, ""));
}

function loadProbes() {
  const p = resolve(root, "data/probes.json");
  if (!existsSync(p)) return {};
  try {
    return readJsonSafe(p);
  } catch {
    return {};
  }
}

function loadCorsChecks() {
  const p = resolve(root, "data/cors-checks.json");
  if (!existsSync(p)) return {};
  try {
    return readJsonSafe(p);
  } catch {
    return {};
  }
}

const entries = readdirSync(apisDir)
  .filter((f) => f.endsWith(".json"))
  .map((f) => readJsonSafe(resolve(apisDir, f)));

const probes = loadProbes();
const corsChecks = loadCorsChecks();

const total = entries.length;
const pct = (n) => `${((n / total) * 100).toFixed(1)}%`;

const stats = {
  corsMeasured: entries.filter((e) => e.corsSource === "measured").length,
  corsCurated: entries.filter((e) => e.corsSource === "curated").length,
  corsDocumented: entries.filter(
    (e) => e.corsSource === "measured" && e.corsScope === "documented_endpoint",
  ).length,
  corsRoot: entries.filter((e) => e.corsSource === "measured" && e.corsScope !== "documented_endpoint")
    .length,
  hasBaseUrl: entries.filter((e) => Boolean(e.baseUrl)).length,
  baseUrlOpenapi: entries.filter((e) => e.baseUrlSource === "openapi").length,
  baseUrlDerived: entries.filter((e) => e.baseUrlSource === "derived").length,
  baseUrlRefined: entries.filter((e) => e.baseUrlSource === "refined").length,
  hasProbePath: entries.filter((e) => Boolean(e.corsProbePath)).length,
  hasEndpoints: entries.filter((e) => (e.endpoints?.length ?? 0) > 0).length,
  pricingKnown: entries.filter((e) => e.pricing?.model && e.pricing.model !== "unknown").length,
  probed: entries.filter((e) => probes[e.slug]).length,
  markedDown: entries.filter((e) => e.status === "down").length,
  descriptionsCurated: entries.filter((e) => e.descriptionSource === "curated").length,
};

const authCounts = {};
for (const e of entries) authCounts[e.auth] = (authCounts[e.auth] ?? 0) + 1;

console.log(`Catalog: ${total} entries\n`);
console.log("Field coverage");
console.log(`  CORS measured      ${String(stats.corsMeasured).padStart(5)}  ${pct(stats.corsMeasured)}`);
console.log(`    on a documented endpoint ${String(stats.corsDocumented).padStart(4)}  (strongest evidence)`);
console.log(`    on the API root          ${String(stats.corsRoot).padStart(4)}  (weaker — a route may differ)`);
console.log(`  CORS curated       ${String(stats.corsCurated).padStart(5)}  ${pct(stats.corsCurated)}`);
console.log(`  CORS unverified    ${String(total - stats.corsMeasured - stats.corsCurated).padStart(5)}  ${pct(total - stats.corsMeasured - stats.corsCurated)}`);
console.log(`  pricing known      ${String(stats.pricingKnown).padStart(5)}  ${pct(stats.pricingKnown)}`);
console.log(`  endpoints listed   ${String(stats.hasEndpoints).padStart(5)}  ${pct(stats.hasEndpoints)}`);
console.log(`  baseUrl recorded   ${String(stats.hasBaseUrl).padStart(5)}  ${pct(stats.hasBaseUrl)}`);
console.log(`    from OpenAPI spec  ${String(stats.baseUrlOpenapi).padStart(4)}  (vendor-declared server URL)`);
console.log(`    refined by probing ${String(stats.baseUrlRefined).padStart(4)}  (doc host pointed at a web page)`);
console.log(`    derived from URL   ${String(stats.baseUrlDerived).padStart(4)}  (docs host was an api.* host)`);
console.log(`  measurable path     ${String(stats.hasProbePath).padStart(5)}  (a documented endpoint to test CORS on)`);
console.log(`  desc. curated      ${String(stats.descriptionsCurated).padStart(5)}  ${pct(stats.descriptionsCurated)}`);
console.log(`\nAvailability`);
console.log(`  probed at least once   ${String(stats.probed).padStart(5)}  ${pct(stats.probed)}`);
console.log(`  marked down            ${String(stats.markedDown).padStart(5)}`);

const reachabilityPath = resolve(root, "data/reachability.json");
if (existsSync(reachabilityPath)) {
  let reach = {};
  try {
    reach = readJsonSafe(reachabilityPath);
  } catch {
    reach = {};
  }
  const outcomes = { reachable: 0, dns_fail: 0, connect_fail: 0, invalid_url: 0 };
  for (const rec of Object.values(reach)) {
    if (outcomes[rec.outcome] !== undefined) outcomes[rec.outcome]++;
  }
  console.log(`\nReachability from this network`);
  console.log(`  reachable              ${String(outcomes.reachable).padStart(5)}`);
  console.log(
    `  dns_fail               ${String(outcomes.dns_fail).padStart(5)}  (resolver/network, not a verdict on the service)`,
  );
  console.log(`  connect_fail           ${String(outcomes.connect_fail).padStart(5)}`);
}

const checks = Object.values(corsChecks);
const conclusiveChecks = checks.filter((c) => c.cors !== "unknown").length;
const inconclusiveChecks = checks.length - conclusiveChecks;
console.log(`\nCORS evidence (data/cors-checks.json)`);
console.log(`  attempts recorded      ${String(checks.length).padStart(5)}`);
console.log(`  conclusive             ${String(conclusiveChecks).padStart(5)}  (written to catalog)`);
console.log(`  inconclusive           ${String(inconclusiveChecks).padStart(5)}  (timeout, blocked, 404 — not written)`);

console.log(`\nAuth mix`);
for (const [k, v] of Object.entries(authCounts).sort((a, b) => b[1] - a[1])) {
  console.log(`  ${k.padEnd(16)} ${String(v).padStart(5)}  ${pct(v)}`);
}
