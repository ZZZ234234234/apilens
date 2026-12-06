/**
 * Repair history samples that were written before the DNS-classification fix.
 *
 * An earlier version of probe.mjs treated a DNS failure (ENOTFOUND) as conclusive
 * evidence that a host was dead. That was wrong for this vantage point: several
 * hosts whose apex domain resolves fine failed to resolve on a subdomain, which
 * points at the resolver or at censorship, not at a dead service.
 *
 * Any sample with error starting "dns_" and conclusive: true is downgraded to
 * conclusive: false, and the derived probe summaries are recomputed.
 *
 * Usage: node scripts/repair-dns-history.mjs [--dry-run]
 */
import { readFileSync, writeFileSync, readdirSync, existsSync } from "node:fs";
import { resolve, dirname } from "node:path";
import { fileURLToPath } from "node:url";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const historyDir = resolve(root, "data/probe-history");
const probesPath = resolve(root, "data/probes.json");

const read = (p) => JSON.parse(readFileSync(p, "utf8").replace(/^\uFEFF/, ""));
const dryRun = process.argv.includes("--dry-run");

if (!existsSync(historyDir)) {
  console.log("no probe history yet");
  process.exit(0);
}

function percentile(sorted, p) {
  if (sorted.length === 0) return null;
  const idx = Math.min(sorted.length - 1, Math.ceil((p / 100) * sorted.length) - 1);
  return sorted[Math.max(0, idx)];
}

function summarize(samples) {
  const now = Date.now();
  const within = (days) => samples.filter((s) => now - new Date(s.at).getTime() <= days * 86400_000);
  const conclusive = (list) => list.filter((s) => s.conclusive !== false);

  const uptime = (list) => {
    const c = conclusive(list);
    if (c.length === 0) return null;
    return (c.filter((s) => s.ok).length / c.length) * 100;
  };

  const last = samples[samples.length - 1] ?? null;
  const latencies = conclusive(within(30))
    .map((s) => s.ms)
    .filter((n) => typeof n === "number")
    .sort((a, b) => a - b);

  return {
    uptime7d: uptime(within(7)),
    uptime30d: uptime(within(30)),
    p50ms: percentile(latencies, 50),
    p95ms: percentile(latencies, 95),
    lastCheckedAt: last?.at ?? null,
    lastStatus: last ? (last.ok ? "up" : last.conclusive === false ? "unknown" : "down") : "unknown",
    sampleCount: samples.length,
  };
}

const probes = existsSync(probesPath) ? read(probesPath) : {};
let fixedSamples = 0;
let fixedSlugs = 0;

for (const file of readdirSync(historyDir).filter((f) => f.endsWith(".json"))) {
  const path = resolve(historyDir, file);
  const samples = read(path);
  let changed = false;

  for (const s of samples) {
    if (s.conclusive === true && typeof s.error === "string" && s.error.startsWith("dns_")) {
      s.conclusive = false;
      changed = true;
      fixedSamples++;
    }
  }

  if (changed) {
    fixedSlugs++;
    if (!dryRun) {
      writeFileSync(path, JSON.stringify(samples), "utf8");
      const slug = file.replace(/\.json$/, "");
      probes[slug] = summarize(samples);
    }
  }
}

if (!dryRun && fixedSlugs > 0) {
  writeFileSync(probesPath, JSON.stringify(probes, null, 2) + "\n", "utf8");
}

console.log(
  dryRun
    ? `would downgrade ${fixedSamples} DNS samples across ${fixedSlugs} entries`
    : `downgraded ${fixedSamples} DNS samples across ${fixedSlugs} entries; summaries recomputed`,
);
