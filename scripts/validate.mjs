#!/usr/bin/env node
/**
 * Validate every catalog file. Run in CI and before a release.
 *
 * Checks:
 *   - every data/apis/*.json parses
 *   - filename matches slug
 *   - required fields present and within allowed values
 *   - category exists in data/categories.json
 *   - docsUrl is a valid absolute URL
 *   - no duplicate slugs or duplicate docs URLs
 */
import { readFileSync, readdirSync } from "node:fs";
import { resolve, dirname } from "node:path";
import { fileURLToPath } from "node:url";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const apisDir = resolve(root, "data/apis");

const AUTH = new Set(["none", "apikey", "oauth", "user-agent", "x-mashape-key"]);
const CORS = new Set(["yes", "no", "unknown"]);
const PRICING = new Set(["free", "freemium", "paid", "unknown"]);

const errors = [];
const warnings = [];

const categories = JSON.parse(readFileSync(resolve(root, "data/categories.json"), "utf8"));
const categorySlugs = new Set(categories.map((c) => c.slug));

const files = readdirSync(apisDir).filter((f) => f.endsWith(".json"));
const seenSlugs = new Set();
const seenUrls = new Map();

for (const file of files) {
  const path = resolve(apisDir, file);
  let entry;
  try {
    entry = JSON.parse(readFileSync(path, "utf8"));
  } catch (err) {
    errors.push(`${file}: invalid JSON — ${err.message}`);
    continue;
  }

  const expectedSlug = file.replace(/\.json$/, "");
  if (entry.slug !== expectedSlug) {
    errors.push(`${file}: slug "${entry.slug}" does not match filename`);
  }

  for (const field of ["name", "slug", "category", "description", "docsUrl", "auth"]) {
    if (!entry[field]) errors.push(`${file}: missing required field "${field}"`);
  }

  if (seenSlugs.has(entry.slug)) errors.push(`${file}: duplicate slug "${entry.slug}"`);
  seenSlugs.add(entry.slug);

  if (entry.category && !categorySlugs.has(entry.category)) {
    errors.push(`${file}: unknown category "${entry.category}"`);
  }

  if (entry.auth && !AUTH.has(entry.auth)) {
    errors.push(`${file}: invalid auth "${entry.auth}" (allowed: ${[...AUTH].join(", ")})`);
  }

  if (entry.cors && !CORS.has(entry.cors)) {
    errors.push(`${file}: invalid cors "${entry.cors}"`);
  }

  if (entry.pricing && !PRICING.has(entry.pricing.model)) {
    errors.push(`${file}: invalid pricing.model "${entry.pricing.model}"`);
  }

  if (typeof entry.https !== "boolean") {
    errors.push(`${file}: "https" must be a boolean`);
  }

  if (entry.docsUrl) {
    try {
      const u = new URL(entry.docsUrl);
      if (!/^https?:$/.test(u.protocol)) errors.push(`${file}: docsUrl must be http(s)`);
      const key = entry.docsUrl.replace(/\/$/, "");
      if (seenUrls.has(key)) {
        warnings.push(`${file}: same docsUrl as ${seenUrls.get(key)}`);
      } else {
        seenUrls.set(key, file);
      }
    } catch {
      errors.push(`${file}: docsUrl is not a valid URL — ${entry.docsUrl}`);
    }
  }

  if (entry.description && entry.description.length > 300) {
    warnings.push(`${file}: description is ${entry.description.length} chars (keep under 300)`);
  }
}

// Categories that no entry uses are dead weight in navigation.
for (const cat of categories) {
  const used = [...seenSlugs].some((s) => {
    try {
      return JSON.parse(readFileSync(resolve(apisDir, `${s}.json`), "utf8")).category === cat.slug;
    } catch {
      return false;
    }
  });
  if (!used) warnings.push(`category "${cat.slug}" has no entries`);
}

console.log(`Checked ${files.length} entries, ${categories.length} categories.`);

if (warnings.length > 0) {
  console.log(`\n${warnings.length} warning(s):`);
  for (const w of warnings.slice(0, 30)) console.log(`  warn  ${w}`);
  if (warnings.length > 30) console.log(`  … and ${warnings.length - 30} more`);
}

if (errors.length > 0) {
  console.error(`\n${errors.length} error(s):`);
  for (const e of errors.slice(0, 50)) console.error(`  error ${e}`);
  if (errors.length > 50) console.error(`  … and ${errors.length - 50} more`);
  process.exit(1);
}

console.log("\nCatalog is valid.");
