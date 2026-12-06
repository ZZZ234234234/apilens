# Contribution guide

## The short version

1. Fork the repository and create a branch.
2. Add or edit a single file under `data/apis/`.
3. Run `node scripts/validate.mjs`.
4. Open a pull request.

One entry per pull request. Corrections are welcome and usually merge the same
day.

## Adding an entry

Create `data/apis/<slug>.json`. The filename must match the `slug` field.

```json
{
  "name": "Example API",
  "slug": "example-api",
  "category": "development",
  "description": "One sentence about what the API does.",
  "docsUrl": "https://example.com/docs",
  "host": "example.com",
  "auth": "none",
  "https": true,
  "cors": "unknown",
  "pricing": { "model": "unknown", "freeTier": null, "notes": null }
}
```

### Field rules

| Field | Required | Notes |
| --- | --- | --- |
| `name` | yes | Display name, not the domain. |
| `slug` | yes | Lowercase, hyphenated, must equal the filename. |
| `category` | yes | Must exist in `data/categories.json`. |
| `description` | yes | One sentence, under 300 characters, no marketing language. |
| `docsUrl` | yes | The official documentation. Not a blog post, not an affiliate link. |
| `auth` | yes | `none`, `apikey` or `oauth`. |
| `https` | yes | Boolean. Does it serve over HTTPS? |
| `cors` | yes | `yes`, `no` or `unknown`. Do not guess. |
| `pricing.model` | yes | `free`, `freemium`, `paid` or `unknown`. |

### Do not guess

If you have not confirmed a field, use `unknown`. A wrong value is worse than an
empty one, because the site presents these as facts.

## Adding a category

Add `{ "name": "Display name", "slug": "display-name" }` to
`data/categories.json`. Alphabetical order is fine; the site sorts by entry count.

## Fixing an entry

The most valuable contributions are:

- a documentation URL that moved
- an auth type that changed
- CORS support that was never documented
- an entry that is now dead (open a PR that deletes the file)

## The probe worker

You do not need to run it to contribute. If you do run it locally, be aware that
it makes real requests to real servers. Keep the default 400 ms delay, keep the
identifying User-Agent, and do not raise the limit beyond a few hundred entries
per run.

## Style

- Two-space JSON indentation, trailing newline at end of file.
- No trailing commas.
- Keep `description` free of superlatives. "Fast" and "powerful" tell a reader
  nothing.
