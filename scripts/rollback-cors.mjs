#!/usr/bin/env node
/**
 * Roll back CORS measurements that were taken against a documentation website
 * instead of an API endpoint.
 *
 * WHY THIS EXISTS
 * ---------------
 * An earlier version of probe-cors.mjs fell back to the entry's docsUrl when it
 * had no baseUrl. That is wrong: docs sites are HTML pages served by a CMS, and
 * they almost never send Access-Control-Allow-Origin. Measuring them produces a
 * confident "no CORS" for APIs that actually allow it.
 *
 * Example: docs.0x.org returns no ACAO, but api.0x.org returns "*". The old
 * prober wrote "no" into the catalog for 0x.
 *
 * This script resets those entries to their pre-measurement state so the data
 * stops asserting something we did not measure.
 *
 * Usage:
 *   node scripts/rollback-cors.mjs --dry-run
 *   node scripts/rollback-cors.mjs
 */
import { readFileSync, writeFileSync, readdirSync } from "node:fs";
import { resolve, dirname } from "node:path";
import { fileURLToPath } from "node:url";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const apisDir = resolve(root, "data/apis");

function readJsonSafe(path) {
  return JSON.parse(readFileSync(path, "utf8").replace(/^\uFEFF/, ""));
}

const dryRun = process.argv.includes("--dry-run");

const files = readdirSync(apisDir).filter((f) => f.endsWith(".json"));
let rolledBack = 0;
let kept = 0;

for (const file of files) {
  const path = resolve(apisDir, file);
  const entry = readJsonSafe(path);

  // Only measurements with a real API origin are trustworthy.
  const measuredAgainstApi = entry.corsSource === "measured" && Boolean(entry.baseUrl);

  if (entry.corsSource === "measured" && !measuredAgainstApi) {
    rolledBack++;
    if (dryRun) {
      console.log(`  would reset ${entry.slug} (cors=${entry.cors}, docsUrl=${entry.docsUrl})`);
      continue;
    }
    // We do not know the true value any more, and we do not know the original
    // upstream value either. "unknown" is the honest answer.
    entry.cors = "unknown";
    delete entry.corsSource;
    delete entry.corsCheckedAt;
    writeFileSync(path, JSON.stringify(entry, null, 2) + "\n", "utf8");
  } else if (measuredAgainstApi) {
    kept++;
  }
}

console.log(
  dryRun
    ? `\nwould roll back ${rolledBack} entries, keep ${kept} API-origin measurements`
    : `\nrolled back ${rolledBack} entries to cors=unknown, kept ${kept} API-origin measurements`,
);
