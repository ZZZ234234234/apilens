# Architecture

A short tour of how the pieces fit, for anyone maintaining a fork.

## The central decision: no database

The catalog is 2,541 JSON files under `data/apis/`. The site loads them into
memory once per process and serves pages from that index.

This is a deliberate trade-off.

**What it buys:**

- Zero setup. `pnpm install && pnpm dev` is the entire onboarding.
- Reviewable data. A pull request that changes one API shows one small diff.
- Forkable. Deploying your own instance needs no database provisioning.
- No sync problem. The dataset and the site cannot drift because they are the
  same files.

**What it costs:**

- Every data change requires a rebuild and redeploy.
- The whole catalog sits in memory (about 15 MB parsed — fine on any host).
- You cannot query it with SQL.

For a catalog that changes a few times a week, the trade is obviously correct.
If a fork ever needs per-request writes — user submissions, live vote counts —
add a small Postgres alongside; do not replace the file layer.

## Request path

```
data/apis/*.json ──► src/lib/catalog.ts (single in-memory index)
                              │
              ┌───────────────┼───────────────┐
              ▼               ▼               ▼
        Server pages     API routes      sitemap.ts
        (SSG/ISR)        (JSON/CSV)      (all URLs)
```

`src/lib/catalog.ts` caches the index on first access. Because Next.js builds
each route in its own worker, the index is built once per worker, which is why
the build stays fast despite 51 category pages.

## Rendering strategy

| Route | Strategy | Why |
| --- | --- | --- |
| `/` | Static | Changes only on deploy |
| `/apis` | Dynamic, paginated | 2.5k rows in one document would be a multi-megabyte page |
| `/apis/category/[slug]` | SSG via `generateStaticParams` | 51 pages, good SEO targets |
| `/apis/[slug]` | ISR, 24h | 2.5k pages; prerendering all of them slows the build without benefit |
| `/compare/[pair]` | Dynamic | Combinatorial, resolved on request |
| `/search` | Dynamic, `noindex` | Query-dependent |
| `/api/v1/*` | Static where possible | Catalog is a build artifact |

## The probe worker

`scripts/probe.mjs` is deliberately separate from the web app. It writes two
things:

- `data/probe-history/<slug>.json` — up to 90 daily samples per entry
- `data/probes.json` — the rolled-up summary the site reads

The distinction that matters: **a timeout is not downtime.** If our request times
out or the host blocks us, that says nothing about whether the service works for
its actual users. Those samples are marked `conclusive: false` and excluded from
uptime math. An entry with only inconclusive samples reports `null` uptime rather
than 0%, and the UI says "no conclusive sample" instead of showing a red badge.

A 5xx response *is* conclusive — the host answered and said it was broken. A
403/429 usually means bot filtering, so it stays inconclusive.

DNS failures are the exception: `ENOTFOUND` means the domain does not resolve,
which is real evidence the entry is dead. See `classifyFailure()`.

## Field-level provenance

`src/lib/trust.ts` turns the `*Source` fields on an entry into `FieldTrust`
records: a value, its origin, when it was checked, a human-readable caveat, and
whether it is stale.

The thresholds are deliberately different per source — 45 days for a measured
value, a year for a curated one — because they decay at different rates. A CORS
policy that was right in October is probably still right; a pricing page from
2023 is not.

`buildTrust()` runs once per entry while building the in-memory index, so the UI
never does provenance reasoning at render time.

## Why CORS specifically

Of all the fields, `cors` has the worst ratio of "how often it is wrong" to "how
easy it is to check". A wrong CORS value sends a developer down a dead end
(browser code that can never work because of a missing header), and it is
invisible until runtime.

`scripts/probe-cors.mjs` fixes this by measuring it.

### The four ways this measurement lies, and the guard for each

Getting a CORS value wrong is easy, and each mistake looks like a clean result.
The script accumulated four guards, one per failure mode:

| Failure mode | What it produces | Guard |
| --- | --- | --- |
| Measured the docs page | A confident `no`, because CMS pages do not send ACAO | Only entries with a `baseUrl`; never fall back to `docsUrl` |
| Measured a marketing site | Same, when the OpenAPI `servers` entry points at the homepage | Reject `text/html` responses → `unknown`, reason `html_response` |
| Measured a 404 | Nothing at that path, so absence of ACAO means nothing | Only `2xx`/`401`/`403` are conclusive |
| Measured the root of an API with no root route | An empty 404, or a CDN error page | `discover-endpoint.mjs` picks a documented route and the prober targets it |

The first guard exists because the bug actually happened: an early version fell
back to `docsUrl` and wrote `cors: "no"` into 57 entries that were never measured.
`scripts/rollback-cors.mjs` undoes that class of damage.

The second guard exists because it happened too: Alchemy's own OpenAPI document
declares `servers[0].url = https://www.alchemy.com`, a marketing site, while the API
is at `api.g.alchemy.com`. Trusting the spec would have produced a wrong `no`.

### Choosing what to measure

`discover-endpoint.mjs` reads the OpenAPI documents collected during baseUrl
discovery and scores every `GET`:

- a path parameter disqualifies it — we would have to invent an id
- a required query parameter disqualifies it — we cannot guess a value
- health/status/meta routes score highest; search/upload/batch score lowest

The chosen path is stored as `corsProbePath` and the measurement records
`corsScope: "documented_endpoint"`. Entries without a usable route keep
`corsScope: "api_root"`, which the UI presents as weaker evidence.

That distinction is the whole point: 121 entries now carry a CORS answer from a
route the vendor documents, and 218 carry one from the host root. Both are honest,
neither is presented as the same thing.

## Why the comparison pages are generated

`/compare/{a}-vs-{b}` is the highest-leverage SEO surface: search volume for
"X vs Y" is real, competition is low, and the content is derivable from fields we
already have. `getComparisonPairs()` pairs entries within a category
deterministically, so builds are reproducible and diffs stay small.

Slugs can themselves contain `-vs-`, so `resolvePair()` tries every occurrence of
the separator and keeps the first split where both sides exist.

## Adding a data source

Write an adapter that emits the entry shape, run it, run `scripts/validate.mjs`.
The importer for public-apis is the reference implementation; note that it
records only what the source proves and leaves `pricing.model` as `unknown`
rather than inferring from a marketing page.
