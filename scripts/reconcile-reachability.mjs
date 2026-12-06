#!/usr/bin/env node
/**
 * Reconcile reachability against actual probe evidence.
 *
 * WHY THIS EXISTS
 * ---------------
 * scripts/reachability.mjs does a DNS lookup plus a TCP connect. Useful as a
 * cheap pre-filter, but it produces false negatives: a host can refuse a raw TCP
 * connection on port 443 while still answering HTTPS through a proxy, and a
 * resolver can fail on a name that the HTTP layer resolves fine.
 *
 * We saw exactly that. github.com, api.nasa.gov, api.unsplash.com and others were
 * recorded as dns_fail by the pre-check, then answered HTTP 200 when probed.
 *
 * A successful HTTP probe is strictly stronger evidence than a failed TCP
 * connect. So: if any entry has a successful probe sample, its reachability is
 * upgraded to "reachable", whatever the pre-check said.
 *
 * The reverse is not automatic. A failed probe never downgrades reachability,
 * because the failure might be transient.
 *
 * Usage: node scripts/reconcile-reachability.mjs [--dry-run]
 */
import { readFileSync, writeFileSync, readdirSync, existsSync } from "node:fs";
import { resolve, dirname } from "node:path";
import { fileURLToPath } from "node:url";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const historyDir = resolve(root, "data/probe-history");
const reachPath = resolve(root, "data/reachability.json");

const read = (p) => JSON.parse(readFileSync(p, "utf8").replace(/^\uFEFF/, ""));
const dryRun = process.argv.includes("--dry-run");

if (!existsSync(reachPath)) {
  console.log("no reachability.json; nothing to reconcile");
  process.exit(0);
}

const reach = read(reachPath);
let upgraded = 0;
const examples = [];

if (existsSync(historyDir)) {
  for (const file of readdirSync(historyDir).filter((f) => f.endsWith(".json"))) {
    const slug = file.replace(/\.json$/, "");
    let samples;
    try {
      samples = read(resolve(historyDir, file));
    } catch {
      continue;
    }
    if (!Array.isArray(samples) || samples.length === 0) continue;

    const everSucceeded = samples.some((s) => s.ok === true);
    if (!everSucceeded) continue;

    const current = reach[slug];
    if (current && current.outcome !== "reachable") {
      examples.push(`${slug}: ${current.outcome} -> reachable`);
      upgraded++;
      if (!dryRun) {
        reach[slug] = {
          ...current,
          outcome: "reachable",
          reconciledFrom: current.outcome,
          reconciledAt: new Date().toISOString(),
          note: "upgraded: an HTTP probe succeeded, which outranks a failed TCP connect",
        };
      }
    }
  }
}

if (!dryRun && upgraded > 0) {
  writeFileSync(reachPath, JSON.stringify(reach, null, 2) + "\n", "utf8");
}

console.log(
  dryRun ? `would upgrade ${upgraded} entries` : `upgraded ${upgraded} entries to reachable`,
);
for (const e of examples.slice(0, 15)) console.log(`  ${e}`);
if (examples.length > 15) console.log(`  ... and ${examples.length - 15} more`);
