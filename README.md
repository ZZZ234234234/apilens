# APILens

A self-hostable directory of public APIs where the numbers are measured.

![APILens homepage](docs/screenshots/home.png)

Most API directories are link farms: the links rot, the auth column is wrong, and
nobody notices because nothing is measured. APILens keeps the catalog in the
repository as one JSON file per entry, and runs probe workers that measure
availability and CORS, so every number on the site came from a real request.

- **2,541 entries** across 51 categories
- **1,914 with measured availability** (5+ samples each)
- **429 with a measured CORS value**, 205 of them on a route the vendor documents
- **No database** — the catalog is files in git
- **JSON and CSV export** built in
- **MIT licensed** — use it, fork it, ship it, sell it

## What the data looks like

Every field records where it came from. `measured` means a probe produced it;
`unknown` means nobody has verified it, and the site says so rather than carrying a
guess.

![Entry detail page](docs/screenshots/detail.png)

The status report sorts by uptime and shows how many samples each figure rests on,
because a percentage computed from one request is not an uptime rate.

![Availability report](docs/screenshots/status.png)

Per-entry latency history is drawn as inline SVG — no charting dependency, and
inconclusive samples are plotted as gaps rather than as slow responses.

![Latency history](docs/screenshots/latency.png)

## Quick start

```bash
git clone https://github.com/ZZZ234234234/apilens.git
cd apilens
pnpm install
pnpm dev
```

That is the whole setup. There is no database to provision and no environment
variable you must set.

For a production build:

```bash
pnpm build
pnpm start
```

To run it in Docker:

```bash
docker build -t apilens .
docker run -p 3000:3000 -e NEXT_PUBLIC_SITE_URL=https://apis.example.com apilens
```

The Dockerfile uses Next.js standalone output, which is gated behind
`NEXT_OUTPUT_STANDALONE=1` because producing it needs symlink support — Linux
containers have it, a default Windows checkout does not.

## Project layout

```
data/
  apis/               one JSON file per entry (the catalog)
  categories.json     category slugs and display names
  probes.json         latest availability summary per entry (generated)
  probe-history/      raw probe samples per entry (committed, ~1 MB)
  reachability.json   which hosts this vantage point can reach (generated)
  cors-checks.json    raw evidence behind every measured CORS value
  baseurl-discovery.json / baseurl-refine.json / endpoint-discovery.json
scripts/
  import-public-apis.mjs   rebuild the catalog from upstream public-apis
  curate.mjs               hand-written overrides for well-known entries
  validate.mjs             schema and integrity checks (runs in CI)
  probe.mjs                availability worker
  export-dataset.mjs       bundle the catalog for downstream use
src/
  app/                Next.js App Router pages and route handlers
  components/         shared UI
  lib/                catalog loader, types, formatting
```

## The entry format

Every file under `data/apis/` looks like this:

```json
{
  "name": "OpenWeatherMap",
  "slug": "openweathermap",
  "category": "weather",
  "description": "Weather forecasts and historical data",
  "docsUrl": "https://openweathermap.org/api",
  "host": "openweathermap.org",
  "auth": "apikey",
  "https": true,
  "cors": "yes",
  "pricing": { "model": "freemium", "freeTier": true, "notes": null },
  "endpoints": [
    { "method": "GET", "path": "/data/2.5/weather", "summary": "Current weather" }
  ],
  "tags": ["weather", "forecast"],
  "status": "active",
  "sources": ["public-apis"]
}
```

`auth` is one of `none`, `apikey`, `oauth`. `cors` is `yes`, `no`, or `unknown`.
When a field is not confirmed, it says `unknown` rather than guessing.

Measured entries carry extra provenance alongside those fields:

```json
{
  "cors": "yes",
  "corsSource": "measured",
  "corsCheckedAt": "2026-12-06T10:00:00.000Z",
  "corsScope": "documented_endpoint",
  "corsMeasuredPath": "/api/addresses",
  "corsProbePath": "/api/addresses",
  "baseUrl": "https://addressmock.com",
  "baseUrlSource": "openapi",
  "baseUrlSourceUrl": "https://addressmock.com/openapi.json"
}
```

## Publishing

The repository is the artifact. There is no build-server state, no database dump,
no secrets in the tree.

```bash
git remote add origin <your-repo-url>
git push -u origin main
git push --tags
```

Then, on GitHub:

1. Descriptions can advertise the dataset. Suggested topics: `api`, `api-catalog`,
   `developer-tools`, `open-data`, `nextjs`.
2. CI (`.github/workflows/ci.yml`) runs validate + typecheck + build on every push.
3. The daily probe (`.github/workflows/probe.yml`) commits fresh samples back to
   `main`. It needs `contents: write`, which the workflow declares. If pushes are
   rejected, enable "Allow GitHub Actions to create and approve pull requests" or
   check the branch protection rules.
4. Set `NEXT_PUBLIC_SITE_URL` in your host's environment to the public origin, or
   canonical URLs and the sitemap will point at localhost.

For Vercel: import the repo, framework preset Next.js, no build settings to change.
For any Node host: `pnpm install && pnpm build && pnpm start`. For Docker, see above.

The one thing not in the repository is `_seed/`: the upstream public-apis README
and its parsed JSON are ignored because they are large and regenerable with
`pnpm data:import`. Everything the site reads at runtime is committed.

## Commands

| Command | What it does |
| --- | --- |
| `pnpm dev` | Start the dev server |
| `pnpm build` | Production build |
| `pnpm typecheck` | TypeScript only, no emit |
| `pnpm validate` | Check every catalog file |
| `pnpm coverage` | Print how much of the catalog is actually verified |
| `pnpm reachability` | Check which hosts this network can reach at all |
| `pnpm probe --limit 50` | Measure 50 least-recently-checked entries |
| `pnpm probe --slug github` | Measure one entry |
| `pnpm probe --dry-run` | Print the plan, send nothing |
| `pnpm probe --all` | Probe even hosts the reachability check called unreachable |
| `pnpm probe:cors --slug github` | Measure CORS support for one entry |
| `pnpm data:import` | Rebuild the catalog from upstream |
| `pnpm data:baseurl` | Derive `baseUrl` where the docs host is unambiguously an API host |
| `pnpm data:export` | Write `dist/apilens-catalog.json{,.gz}` |

## Trust model

Not every field is equally reliable, so every field records where it came from:

| Source | Meaning |
| --- | --- |
| `measured` | Our probe produced it. Has a timestamp and raw evidence. |
| `curated` | A human read the docs and recorded it. |
| `inferred` | Derived from other fields by rule. Lowest confidence. |
| `upstream` | Copied from a source list, never verified. |
| *(absent)* | No provenance. Rendered as unverified. |

The entry page shows a per-field badge, plus a summary ("2 of 4 fields verified").
Measured values older than 45 days and curated values older than a year are
marked **stale** in the UI. We would rather show an old timestamp than imply a
value is current.

### CORS is measured, not copied

`cors` is the field most likely to be wrong in an API directory and the cheapest
to test, so we test it. `scripts/probe-cors.mjs` sends an `OPTIONS` preflight and
then, if needed, a `GET`, both with an `Origin` header, and reads
`Access-Control-Allow-Origin`.

Only conclusive answers are written back:

- ACAO present and matching `*` or our origin → `yes`
- No ACAO on a `2xx`, `401` or `403`, and the body is not HTML → `no`
- No ACAO on a `404`/`405`/`5xx`, or a timeout → **not written**. A 404 page has
  no CORS policy to measure.
- The response is `text/html` → **not written**, reason `html_response`. We reached
  a web page, not an API. See below.
- An `unknown` result never overwrites existing data.

**Only entries with a `baseUrl` are measured.** The prober never falls back to the
documentation URL. Documentation sites are HTML pages served by a CMS and almost
never send CORS headers, so measuring one produces a confident false "no". This
mistake once polluted 57 entries; `scripts/rollback-cors.mjs` exists to undo it.

**Where `baseUrl` comes from.** Three sources, all recorded:

- `baseUrlSource: "openapi"` — read out of a published OpenAPI/Swagger document by
  `scripts/discover-baseurl.mjs`. The vendor states the server URL in machine
  readable form, so this is evidence, not inference. The scanner tries 11 common
  spec locations, including ASP.NET's `/swagger/v1/swagger.json` and several
  `/api/...` variants, because a surprising number of APIs publish a spec one
  directory off the root.
- `baseUrlSource: "refined"` — the previous value answered with HTML, so
  `scripts/refine-baseurl.mjs` tried `api.<apex>` and `apis.<apex>` and kept the
  first origin that answered with a non-HTML payload. The response is the evidence.
- `baseUrlSource: "derived"` — the docs host was unambiguously an API host
  (`api.example.com`) and the origin was taken from it.

**An OpenAPI spec is not a guarantee.** Alchemy publishes
`www.alchemy.com/openapi.json` declaring `servers[0].url = https://www.alchemy.com`,
while the actual API is at `api.g.alchemy.com`. Measuring the declared server would
have described a marketing site. `scripts/audit-baseurl.mjs` flags entries whose
baseUrl origin equals the docs origin, and the CORS prober independently rejects
HTML responses. Two guards, because one is not enough.

**Which path gets measured.** Not the root, when a better route is available.
`scripts/discover-endpoint.mjs` reads the same OpenAPI documents and picks the
cleanest `GET` that needs no path parameters and no required query values,
preferring health/status/meta routes. 267 entries now record that path as
`corsProbePath`, and the prober targets it.

Each measurement therefore carries a scope:

- `corsScope: "documented_endpoint"` (121 entries) — a route the vendor documents.
  Strongest evidence we can get without credentials.
- `corsScope: "api_root"` (218 entries) — the host root. Weaker: many APIs mount
  nothing there, and a per-route policy may differ.

The entry page states which was used and names the exact path, so a reader can
judge the claim rather than trusting a badge.

Of 430 entries with a baseUrl, 141 CORS attempts still return HTML, time out, or
404. Those are recorded as `unknown`, never as "no".

Raw evidence goes to `data/cors-checks.json`, separate from the catalog, so a
disputed value can always be traced back to a request.

### Dead links

`scripts/probe.mjs` marks an entry `status: "down"` after three consecutive
*conclusive* failures, and restores it to `active` on the first success.

Two distinctions make this trustworthy:

- **Timeouts are not downtime.** A timeout or TLS error from our network says
  nothing about the service, so those samples are inconclusive and excluded.
- **DNS failure is not downtime either.** It usually means our resolver cannot
  find the host — censorship, split-horizon DNS, a flaky resolver. This was
  learned the hard way: several hosts resolved on their apex domain but not on a
  subdomain, which is a resolver problem, not a dead service.

Conclusive evidence only comes from an HTTP response: the host answered and said
it was broken (5xx) or refused for a reason that is not bot filtering.

Dead entries keep their page so existing links keep working, but they carry a
warning banner and appear dimmed in listings.

### Reachability is separate from availability

`scripts/reachability.mjs` answers a different question: *can this deployment
reach the host at all?* It records `reachable`, `dns_fail` or `connect_fail` in
`data/reachability.json`.

This exists because a catalog built from one vantage point cannot honestly report
global availability. Running it first also saves the probe from spending ten
seconds timing out on every host the network cannot reach.

**The outcome is decided by an HTTP request, not by DNS.** An earlier version
resolved the name and opened a TCP socket, and it produced a lot of false
negatives: `docs.github.com` and `api.nasa.gov` were recorded as `dns_fail` while
answering HTTP 200 moments later. The system resolver honours hosts files, caches
and whatever sits in front of it; the HTTP stack is the thing that actually
matters. DNS and TCP detail are still recorded as diagnostics, but they do not
decide the verdict.

That correction moved the map from 886 reachable hosts to 1,914. The first number
was never real.

`scripts/reconcile-reachability.mjs` handles the remaining edge: if any probe
sample succeeded, the entry is upgraded to `reachable` regardless of what the
pre-check said. A successful HTTP request outranks a failed TCP connect.

The UI keeps the two concepts apart. An entry that could not be reached says
"unresolved" or "unreachable", never "down", and the entry page explains that this
is a limit of our vantage point rather than a verdict on the service.

On the instance that generated the committed data, 1,914 of 2,541 entries were
reachable — the rest are mostly hosts this network cannot reach.

### Sample counts are shown, not hidden

A probe summary computed from one request is not an uptime rate. The status table
carries an evidence column (`1 sample`, `few samples`, `moderate`, `solid`) and the
entry page warns explicitly when a figure rests on a single check.

Every reachable entry that has been probed holds at least five samples, which is the
point where a percentage stops being a restatement of one request. It is still not a
longitudinal measure — five checks over three days will not catch a service that
fails every Tuesday night.

Sixty probed entries sit below five samples. All of them are hosts this network
fails to connect to: they were probed once, produced an inconclusive sample, and
were then excluded from subsequent runs by the reachability filter. They are listed
with no uptime figure rather than a misleading one.

The per-entry status page also plots latency over time as an inline SVG, with no
charting dependency. Inconclusive samples are plotted as gaps rather than as high
latency: we never learned what their latency was, so drawing them as slow would be
inventing data.

### The honest totals

| What | Count | Share |
| --- | --- | --- |
| Entries in the catalog | 2,541 | 100% |
| Reachable from this network | 1,914 | 75% |
| Probed at least once | 1,974 | 78% |
| With 5+ samples | 1,914 | 75% |
| CORS measured conclusively | 429 | 17% |
| — of those, on a documented endpoint | 205 | 8% |
| Pricing recorded | 11 | 0.4% |
| Endpoint lists curated | 10 | 0.4% |

The bottom two rows are the honest weak spot. Availability and CORS can be
measured by a worker; pricing and endpoint lists require a human to read the docs.
That is the work still outstanding.

### Reporting errors

Every field has a "Report: …" control that opens a pre-filled GitHub issue with
the slug, field name and current value. Wikipedia model: do not assume the data
starts correct, assume it can be corrected quickly.

## The probe worker

The worker sends one `GET` to each entry's documentation URL, with a ten second
timeout and an identifying User-Agent:

```
APILensBot/0.1 (+https://github.com/ZZZ234234234/apilens; catalog health check)
```

It records status code and time-to-first-byte, appends the sample to
`data/probe-history/<slug>.json`, and recomputes the summary in
`data/probes.json`: 7-day and 30-day uptime, p50 and p95 latency, last check
time.

Requests are sequential with a 400 ms delay. We are a guest on other people's
servers, so the worker is deliberately boring. It never probes endpoints that
require credentials.

To run it on a schedule, use cron:

```cron
0 4 * * * cd /srv/apilens && pnpm probe --limit 500 >> /var/log/apilens-probe.log 2>&1
```

Then commit the updated `data/probes.json` and history files, or serve them from
wherever your deployment reads data.

## HTTP API

| Endpoint | Description |
| --- | --- |
| `GET /api/v1/apis` | Full catalog. `category`, `auth`, `q`, `limit`, `offset`, `format=lite` |
| `GET /api/v1/apis/{slug}` | One entry |
| `GET /api/v1/categories` | Categories with counts |
| `GET /api/v1/export/csv` | Whole catalog as CSV |
| `GET /api/v1/health` | Liveness and catalog size |

No key, no rate limit on the static export. Cache your results.

## Contributing

Adding an API is one file and one pull request:

1. Fork and branch.
2. Add `data/apis/<slug>.json` following the format above.
3. Run `pnpm validate`.
4. Open the PR. CI validates the schema and checks that the docs URL responds.

The most useful contributions are corrections: a wrong auth type, a dead link, a
docs URL that moved. One entry per PR keeps review fast.

## Configuration

Set `NEXT_PUBLIC_SITE_URL` to your public origin when self-hosting, so canonical
URLs, the sitemap and JSON-LD point at the right place:

```bash
NEXT_PUBLIC_SITE_URL=https://apis.example.com pnpm build
```

## Credits

The initial catalog was seeded from
[public-apis](https://github.com/public-apis/public-apis), a community list
maintained for years. Thank you to those contributors. Their fields remain under
MIT; see [THIRD-PARTY-NOTICES.md](THIRD-PARTY-NOTICES.md).

## License

MIT. Use it, modify it, ship it, sell it — keep the copyright notice and you are
done. Full text in [LICENSE](LICENSE).

The upstream `public-apis` data is also MIT, so the two are compatible and there is
no licensing arithmetic to work through before you can build on this.
