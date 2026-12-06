#!/usr/bin/env node
/**
 * Export the catalog as a single JSON bundle for downstream consumers.
 * Writes dist/apilens-catalog.json (and .json.gz via Node's zlib).
 */
import { readFileSync, readdirSync, writeFileSync, mkdirSync } from "node:fs";
import { resolve, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { gzipSync } from "node:zlib";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const apisDir = resolve(root, "data/apis");
const outDir = resolve(root, "dist");

const categories = JSON.parse(readFileSync(resolve(root, "data/categories.json"), "utf8"));

let probes = {};
try {
  probes = JSON.parse(readFileSync(resolve(root, "data/probes.json"), "utf8"));
} catch {
  /* optional */
}

const apis = readdirSync(apisDir)
  .filter((f) => f.endsWith(".json"))
  .map((f) => JSON.parse(readFileSync(resolve(apisDir, f), "utf8")))
  .sort((a, b) => a.slug.localeCompare(b.slug));

const bundle = {
  name: "APILens catalog",
  version: "1",
  license: "CC BY 4.0",
  homepage: "https://github.com/ZZZ234234234/apilens",
  generatedAt: new Date().toISOString(),
  counts: { apis: apis.length, categories: categories.length },
  categories,
  apis,
  probes,
};

mkdirSync(outDir, { recursive: true });

const json = JSON.stringify(bundle, null, 2);
writeFileSync(resolve(outDir, "apilens-catalog.json"), json, "utf8");

const gz = gzipSync(Buffer.from(json, "utf8"), { level: 9 });
writeFileSync(resolve(outDir, "apilens-catalog.json.gz"), gz);

console.log(`apis: ${apis.length}`);
console.log(`json: ${(Buffer.byteLength(json) / 1024).toFixed(1)} KB`);
console.log(`gzip: ${(gz.length / 1024).toFixed(1)} KB`);
console.log(`written to dist/apilens-catalog.json{,.gz}`);
