#!/usr/bin/env node
/**
 * Convert the upstream public-apis markdown into our `data/apis/*.json` catalog.
 *
 * The upstream list is a good starting point but it is flat: name, description,
 * auth, HTTPS, CORS. We normalize it into one JSON file per entry so that
 * contributions are reviewable and merges stay conflict-free.
 *
 * Usage:
 *   node scripts/import-public-apis.mjs _seed/public-apis.md
 *   node scripts/import-public-apis.mjs --from-seed-json _seed/seed.json
 */
import { readFileSync, writeFileSync, mkdirSync, existsSync, readdirSync, rmSync } from "node:fs";
import { resolve, dirname } from "node:path";
import { fileURLToPath } from "node:url";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const outDir = resolve(root, "data/apis");

const slugify = (s) =>
  s
    .toLowerCase()
    .replace(/&/g, " and ")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 80);

function cells(row) {
  const body = row.trim().replace(/^\|/, "").replace(/\|$/, "");
  return body.split(/(?<!\\)\|/).map((c) => c.trim().replace(/\\\|/g, "|"));
}

function link(cell) {
  const m = cell.match(/\[([^\]]+)\]\(([^)\s]+)[^)]*\)/);
  if (!m) return { label: cell.replace(/`/g, "").trim(), url: null };
  return { label: m[1].trim(), url: m[2].trim() };
}

const clean = (s) => s.replace(/`/g, "").replace(/\s+/g, " ").trim();

const HEADER_RE = /^\|?\s*API\s*\|\s*Description\s*\|\s*Auth\s*\|\s*HTTPS\s*\|\s*CORS\s*\|?\s*$/;

function fromMarkdown(path) {
  const lines = readFileSync(path, "utf8").split(/\r?\n/);
  const categories = [];
  const apis = [];
  const seen = new Set();
  const usedCategorySlugs = new Set();
  let current = null;

  for (let i = 0; i < lines.length; i++) {
    const h = lines[i].match(/^###\s+(.+?)\s*$/);
    if (h) {
      const name = clean(h[1].replace(/\[([^\]]+)\]\([^)]*\)/g, "$1"));
      let slug = slugify(name);
      if (usedCategorySlugs.has(slug)) slug = `${slug}-2`;
      usedCategorySlugs.add(slug);
      current = { name, slug };
      categories.push({ ...current, count: 0 });
      continue;
    }

    if (!current || !HEADER_RE.test(lines[i])) continue;

    for (let j = i + 2; j < lines.length; j++) {
      const row = lines[j];
      if (!row.startsWith("|")) break;
      const c = cells(row);
      if (c.length < 5) continue;

      const { label, url } = link(c[0]);
      if (!label || !url) continue;

      let slug = slugify(label);
      if (!slug) continue;
      if (seen.has(slug)) {
        let n = 2;
        while (seen.has(`${slug}-${n}`)) n++;
        slug = `${slug}-${n}`;
      }
      seen.add(slug);

      const auth = clean(c[2]).toLowerCase();
      const https = clean(c[3]).toLowerCase() === "yes";
      const corsRaw = clean(c[4]).toLowerCase();
      const cors = corsRaw === "yes" ? "yes" : corsRaw === "no" ? "no" : "unknown";

      apis.push({
        name: label,
        slug,
        category: current.slug,
        description: clean(c[1]),
        docsUrl: url,
        auth: /^(no|none)$/.test(auth) ? "none" : auth,
        https,
        cors,
        source: "public-apis",
      });
      categories[categories.length - 1].count++;
    }
  }
  return { categories: categories.filter((c) => c.count > 0), apis };
}

function fromSeedJson(path) {
  const seed = JSON.parse(readFileSync(path, "utf8"));
  return {
    categories: seed.categories.filter((c) => c.apiCount > 0).map((c) => ({ name: c.name, slug: c.slug, count: c.apiCount })),
    apis: seed.apis.map((a) => ({
      name: a.name,
      slug: a.slug,
      category: a.categorySlug,
      description: a.description,
      docsUrl: a.docsUrl,
      auth: /^no$/.test(a.authType) ? "none" : a.authType,
      https: a.https,
      cors: a.cors,
      source: "public-apis",
    })),
  };
}

const args = process.argv.slice(2);
let parsed;

if (args[0] === "--from-seed-json") {
  parsed = fromSeedJson(resolve(root, args[1] ?? "_seed/seed.json"));
} else if (args[0]) {
  parsed = fromMarkdown(resolve(root, args[0]));
} else {
  const fallback = resolve(root, "_seed/public-apis.md");
  if (!existsSync(fallback)) {
    console.error("No source given and _seed/public-apis.md is missing.");
    process.exit(1);
  }
  parsed = fromMarkdown(fallback);
}

// Derive a display domain from the docs URL for quick scanning in the UI.
function hostOf(u) {
  try {
    return new URL(u).hostname.replace(/^www\./, "");
  } catch {
    return null;
  }
}

mkdirSync(outDir, { recursive: true });

// Wipe previously generated files so removed upstream entries disappear too.
for (const f of readdirSync(outDir)) {
  if (f.endsWith(".json")) rmSync(resolve(outDir, f));
}

for (const api of parsed.apis) {
  const record = {
    name: api.name,
    slug: api.slug,
    category: api.category,
    description: api.description,
    docsUrl: api.docsUrl,
    host: hostOf(api.docsUrl),
    auth: api.auth,
    https: api.https,
    cors: api.cors,
    pricing: { model: "unknown", freeTier: null, notes: null },
    status: "unknown",
    sources: [api.source],
  };
  writeFileSync(resolve(outDir, `${api.slug}.json`), JSON.stringify(record, null, 2) + "\n", "utf8");
}

writeFileSync(
  resolve(root, "data/categories.json"),
  JSON.stringify(
    parsed.categories.map((c) => ({ name: c.name, slug: c.slug })),
    null,
    2,
  ) + "\n",
  "utf8",
);

console.log(`categories: ${parsed.categories.length}`);
console.log(`apis: ${parsed.apis.length}`);
console.log(`written to: data/apis/`);
