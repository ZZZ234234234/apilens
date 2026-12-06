#!/usr/bin/env node
/**
 * Curated overrides for well-known entries.
 *
 * The upstream import is intentionally mechanical: it records only what the
 * source table proves. This file adds the fields that require a human to read
 * the docs — endpoints, pricing shape, tags, and whether the entry is worth
 * featuring.
 *
 * Run after import: node scripts/curate.mjs
 */
import { readFileSync, writeFileSync, existsSync } from "node:fs";
import { resolve, dirname } from "node:path";
import { fileURLToPath } from "node:url";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const apisDir = resolve(root, "data/apis");

/** @type {Record<string, object>} */
const curated = {
  github: {
    baseUrl: "https://api.github.com",
    pricing: { model: "freemium", freeTier: true, notes: "Free for public repos; paid per-seat for GitHub Enterprise." },
    endpoints: [
      { method: "GET", path: "/users/{username}", summary: "Fetch a user profile" },
      { method: "GET", path: "/repos/{owner}/{repo}", summary: "Repository metadata" },
      { method: "GET", path: "/repos/{owner}/{repo}/issues", summary: "List issues" },
      { method: "POST", path: "/repos/{owner}/{repo}/issues", summary: "Create an issue" },
    ],
    tags: ["git", "repositories", "issues", "ci"],
    status: "active",
    featured: true,
    verifiedAt: "2026-12-02",
  },
  gitlab: {
    baseUrl: "https://gitlab.com/api/v4",
    pricing: { model: "freemium", freeTier: true, notes: "Free tier on gitlab.com; self-managed under MIT." },
    endpoints: [
      { method: "GET", path: "/projects", summary: "List projects" },
      { method: "GET", path: "/projects/{id}/issues", summary: "List project issues" },
    ],
    tags: ["git", "ci", "devops"],
    status: "active",
    verifiedAt: "2026-12-02",
  },
  openweathermap: {
    baseUrl: "https://api.openweathermap.org",
    pricing: { model: "freemium", freeTier: true, notes: "Free tier: 1,000 calls/day, 60/min. Paid plans from ~$40/mo." },
    endpoints: [
      { method: "GET", path: "/data/2.5/weather", summary: "Current weather by city or coordinates" },
      { method: "GET", path: "/data/2.5/forecast", summary: "5-day / 3-hour forecast" },
      { method: "GET", path: "/data/3.0/onecall", summary: "Minute, hourly and daily forecast" },
    ],
    tags: ["weather", "forecast", "geocoding"],
    status: "active",
    featured: true,
    verifiedAt: "2026-12-02",
  },
  coingecko: {
    baseUrl: "https://api.coingecko.com/api/v3",
    pricing: { model: "freemium", freeTier: true, notes: "Demo tier: 30 calls/min, no key. Pro from ~$129/mo." },
    endpoints: [
      { method: "GET", path: "/simple/price", summary: "Spot prices for several coins" },
      { method: "GET", path: "/coins/markets", summary: "Market data with market cap and volume" },
      { method: "GET", path: "/coins/{id}", summary: "Full metadata for one coin" },
    ],
    tags: ["crypto", "prices", "market-data"],
    status: "active",
    featured: true,
    verifiedAt: "2026-12-02",
  },
  unsplash: {
    baseUrl: "https://api.unsplash.com",
    pricing: { model: "freemium", freeTier: true, notes: "Demo app: 50 req/hour. Production requires approval." },
    endpoints: [
      { method: "GET", path: "/photos", summary: "List editorial photos" },
      { method: "GET", path: "/search/photos", summary: "Search the photo library" },
    ],
    tags: ["images", "photography", "search"],
    status: "active",
    verifiedAt: "2026-12-02",
  },
  mapbox: {
    baseUrl: "https://api.mapbox.com",
    pricing: { model: "freemium", freeTier: true, notes: "50,000 map loads/month free, then usage-based." },
    endpoints: [
      { method: "GET", path: "/geocoding/v5/mapbox.places/{query}.json", summary: "Forward geocoding" },
      { method: "GET", path: "/directions/v5/mapbox/driving/{coords}", summary: "Driving directions" },
    ],
    tags: ["maps", "geocoding", "routing"],
    status: "active",
    featured: true,
    verifiedAt: "2026-12-02",
  },
  nasa: {
    baseUrl: "https://api.nasa.gov",
    pricing: { model: "freemium", freeTier: true, notes: "Free with a key; DEMO_KEY works at 30 req/hour." },
    endpoints: [
      { method: "GET", path: "/planetary/apod", summary: "Astronomy picture of the day" },
      { method: "GET", path: "/neo/rest/v1/feed", summary: "Near-Earth objects by date range" },
    ],
    tags: ["space", "science", "imagery"],
    status: "active",
    featured: true,
    verifiedAt: "2026-12-02",
  },
  hackernews: {
    baseUrl: "https://hacker-news.firebaseio.com/v0",
    pricing: { model: "free", freeTier: true, notes: "Public Firebase endpoint, no key." },
    endpoints: [
      { method: "GET", path: "/topstories.json", summary: "IDs of the current top stories" },
      { method: "GET", path: "/item/{id}.json", summary: "A single story or comment" },
    ],
    tags: ["news", "community", "firebase"],
    status: "active",
    verifiedAt: "2026-12-02",
  },
  jsonplaceholder: {
    baseUrl: "https://jsonplaceholder.typicode.com",
    pricing: { model: "free", freeTier: true, notes: "Fake REST API for prototyping. No key, no limits worth worrying about." },
    endpoints: [
      { method: "GET", path: "/posts", summary: "100 sample posts" },
      { method: "GET", path: "/users", summary: "10 sample users" },
      { method: "POST", path: "/posts", summary: "Echo a created resource (not persisted)" },
    ],
    tags: ["mock", "testing", "prototyping"],
    status: "active",
    verifiedAt: "2026-12-02",
  },
  cloudflare: {
    pricing: { model: "freemium", freeTier: true, notes: "API access is free; usage is billed for the underlying products." },
    tags: ["dns", "cdn", "infrastructure"],
    status: "active",
    verifiedAt: "2026-12-02",
  },
  ipify: {
    baseUrl: "https://api.ipify.org",
    pricing: { model: "freemium", freeTier: true, notes: "Unlimited free for the basic endpoint; paid for higher volume." },
    endpoints: [{ method: "GET", path: "/?format=json", summary: "Return the caller's public IP" }],
    tags: ["ip", "networking"],
    status: "active",
    verifiedAt: "2026-12-02",
  },
};

let updated = 0;
let missing = [];

for (const [slug, patch] of Object.entries(curated)) {
  const path = resolve(apisDir, `${slug}.json`);
  if (!existsSync(path)) {
    missing.push(slug);
    continue;
  }
  const entry = JSON.parse(readFileSync(path, "utf8"));
  const merged = { ...entry, ...patch };
  // Preserve the original catalog identity fields.
  merged.slug = entry.slug;
  merged.category = entry.category;
  merged.docsUrl = entry.docsUrl;
  writeFileSync(path, JSON.stringify(merged, null, 2) + "\n", "utf8");
  updated++;
}

console.log(`curated entries updated: ${updated}`);
if (missing.length) console.log(`not in catalog (skipped): ${missing.join(", ")}`);
