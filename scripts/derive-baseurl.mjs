#!/usr/bin/env node
/**
 * Derive baseUrl for entries where the API origin is genuinely unambiguous.
 *
 * We do NOT guess. The previous version of this script accepted any docsUrl with
 * "/api" or "/v1" in the path, which produced 699 "derived" origins including
 * github.com, rapidapi.com and airtable.com — marketing sites, not API hosts.
 * Measuring CORS against those would repeat exactly the mistake that polluted 57
 * entries.
 *
 * So the rule is now host-only and deliberately narrow: an entry gets a baseUrl
 * only when its docsUrl is served from a hostname that is unambiguously an API
 * host, AND that host is not a known documentation or marketplace domain.
 *
 * Even then, the value is marked baseUrlSource: "derived" so the catalog never
 * presents an inference as an observation.
 *
 * Usage:
 *   node scripts/derive-baseurl.mjs --dry-run
 *   node scripts/derive-baseurl.mjs
 */
import { readFileSync, writeFileSync, readdirSync } from "node:fs";
import { resolve, dirname } from "node:path";
import { fileURLToPath } from "node:url";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const apisDir = resolve(root, "data/apis");

const read = (p) => JSON.parse(readFileSync(p, "utf8").replace(/^\uFEFF/, ""));

const dryRun = process.argv.includes("--dry-run");

/**
 * Hosts that are documentation portals, code hosts, or API marketplaces. A URL
 * on one of these is never an API origin no matter what the path looks like.
 */
const NOT_API_HOSTS = [
  "github.com",
  "gitlab.com",
  "bitbucket.org",
  "rapidapi.com",
  "rapidapi.io",
  "airtable.com",
  "readme.io",
  "readme.com",
  "postman.com",
  "swagger.io",
  "stoplight.io",
  "docs.google.com",
  "sites.google.com",
  "notion.so",
  "medium.com",
  "dev.to",
];

function isNotApiHost(host) {
  return NOT_API_HOSTS.some((h) => host === h || host.endsWith(`.${h}`));
}

/**
 * Returns the origin if, and only if, the host is unambiguously an API host.
 * Returns null otherwise. There is no path-based fallback on purpose.
 */
function deriveOrigin(docsUrl) {
  let u;
  try {
    u = new URL(docsUrl);
  } catch {
    return null;
  }
  if (!/^https?:$/.test(u.protocol)) return null;

  const host = u.hostname.toLowerCase();
  if (isNotApiHost(host)) return null;

  // "api.example.com", "apis.example.com", "api-v2.example.com" are API hosts.
  // "api.example.com" with a /docs path is still an API host: the path is docs,
  // but the origin being measured is the API server.
  const hostIsApi = /^(api|apis|api\d*|api-v\d+|graphql|rest)([.-]|$)/.test(host);

  // Explicit documentation subdomains are excluded even if they contain "api".
  // Match the label anywhere in the hostname, not just at the front: hosts like
  // "api.docs.import.io" and "api.developer.monday.com" are documentation
  // servers with an "api." prefix, not API origins.
  const labels = host.split(".");
  const DOCS_LABELS = new Set([
    "docs",
    "doc",
    "developer",
    "developers",
    "devportal",
    "portal",
    "apidocs",
    "api-docs",
    "documentation",
    "help",
    "support",
    "status",
  ]);
  const hostIsDocs = labels.some((label) => DOCS_LABELS.has(label));

  if (hostIsApi && !hostIsDocs && labels.length >= 2) return u.origin;
  return null;
}

const files = readdirSync(apisDir).filter((f) => f.endsWith(".json"));
let derived = 0;
const samples = [];

for (const file of files) {
  const path = resolve(apisDir, file);
  const entry = read(path);

  if (entry.baseUrl) continue;

  const origin = deriveOrigin(entry.docsUrl);
  if (!origin) continue;

  derived++;
  samples.push(`${entry.slug.padEnd(36)} ${origin}`);

  if (!dryRun) {
    entry.baseUrl = origin;
    entry.baseUrlSource = "derived";
    writeFileSync(path, JSON.stringify(entry, null, 2) + "\n", "utf8");
  }
}

console.log(`${dryRun ? "would derive" : "derived"} baseUrl for ${derived} entries`);
for (const s of samples.slice(0, 40)) console.log(`  ${s}`);
if (samples.length > 40) console.log(`  ... and ${samples.length - 40} more`);
