#!/usr/bin/env node
/**
 * Audit discovered baseUrls against the docs origin.
 *
 * WHY
 * ---
 * An OpenAPI document is authoritative about the API it describes, but it is
 * authoritative *for that document*. A vendor can publish a spec whose
 * `servers[0].url` is their marketing site rather than the API host — Alchemy does
 * exactly this: www.alchemy.com/openapi.json declares servers = https://www.alchemy.com,
 * while the actual API lives at api.g.alchemy.com.
 *
 * Measuring CORS on www.alchemy.com would tell us about a marketing page. That is
 * the same class of error as measuring the docs page, just with a more trustworthy
 * sounding source.
 *
 * So: flag entries where the discovered baseUrl origin equals the docsUrl origin.
 * That does not automatically make it wrong (some APIs really do serve docs and
 * API from one host), but it removes the "the spec proves it" assumption and
 * demotes the entry for human review.
 *
 * Usage:
 *   node scripts/audit-baseurl.mjs            # report
 *   node scripts/audit-baseurl.mjs --demote   # clear baseUrl for suspicious entries
 */
import { readFileSync, writeFileSync, readdirSync } from "node:fs";
import { resolve, dirname } from "node:path";
import { fileURLToPath } from "node:url";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const apisDir = resolve(root, "data/apis");

const read = (p) => JSON.parse(readFileSync(p, "utf8").replace(/^\uFEFF/, ""));
const demote = process.argv.includes("--demote");

/** Hosts that are documentation or marketing surfaces, never an API origin. */
const DOC_HOST_PATTERN = /^(www|docs?|developer|developers|devportal|portal|blog|help|support)\./;

const report = {
  sameOrigin: [],
  docLikeHost: [],
  ok: [],
};

for (const file of readdirSync(apisDir).filter((f) => f.endsWith(".json"))) {
  const entry = read(resolve(apisDir, file));
  if (!entry.baseUrl || !entry.docsUrl) continue;

  let base, docs;
  try {
    base = new URL(entry.baseUrl);
    docs = new URL(entry.docsUrl);
  } catch {
    continue;
  }

  const suspiciousDocHost = DOC_HOST_PATTERN.test(base.hostname);

  if (base.origin === docs.origin) {
    report.sameOrigin.push({ slug: entry.slug, origin: base.origin, file });
  } else if (suspiciousDocHost) {
    report.docLikeHost.push({ slug: entry.slug, baseUrl: entry.baseUrl, file });
  } else {
    report.ok.push(entry.slug);
  }
}

console.log(`baseUrl distinct from docs origin, not doc-like: ${report.ok.length}`);
console.log(`baseUrl same origin as docs           : ${report.sameOrigin.length}`);
console.log(`baseUrl on a www/docs-like host        : ${report.docLikeHost.length}`);

if (report.sameOrigin.length) {
  console.log("\n--- same origin as docs (weaker evidence) ---");
  for (const e of report.sameOrigin.slice(0, 20)) console.log(`  ${e.slug.padEnd(34)} ${e.origin}`);
  if (report.sameOrigin.length > 20) console.log(`  ... and ${report.sameOrigin.length - 20} more`);
}

if (report.docLikeHost.length) {
  console.log("\n--- baseUrl points at a docs/marketing host ---");
  for (const e of report.docLikeHost.slice(0, 20)) console.log(`  ${e.slug.padEnd(34)} ${e.baseUrl}`);
  if (report.docLikeHost.length > 20) console.log(`  ... and ${report.docLikeHost.length - 20} more`);
}

if (demote) {
  let cleared = 0;
  for (const e of [...report.sameOrigin, ...report.docLikeHost]) {
    const path = resolve(apisDir, e.file);
    const entry = read(path);
    // Keep the value as a note so the information is not destroyed, but stop
    // presenting it as a measured API origin.
    entry.baseUrlSuspect = entry.baseUrl;
    delete entry.baseUrl;
    entry.baseUrlSource = "unverified";
    writeFileSync(path, JSON.stringify(entry, null, 2) + "\n", "utf8");
    cleared++;
  }
  console.log(`\ndemoted ${cleared} entries to baseUrlSource=unverified`);
}
