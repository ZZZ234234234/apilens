import type { Metadata } from "next";
import Link from "next/link";
import { getAllApis, getCategories } from "@/lib/catalog";
import { site } from "@/lib/site";
import { formatNumber } from "@/lib/format";
import { CopyButton } from "@/components/copy-button";

export const metadata: Metadata = {
  title: "Dataset & JSON API",
  description: "Download the APILens catalog as JSON or CSV, or query it over HTTP.",
  alternates: { canonical: "/data" },
};

const endpoints = [
  {
    method: "GET",
    path: "/api/v1/apis",
    description:
      "The full catalog. Supports category, auth, q, limit, offset and format=lite.",
  },
  {
    method: "GET",
    path: "/api/v1/apis/{slug}",
    description: "A single entry by slug, including endpoints and probe summaries.",
  },
  {
    method: "GET",
    path: "/api/v1/categories",
    description: "Category list with entry counts.",
  },
  { method: "GET", path: "/api/v1/export/csv", description: "The whole catalog as CSV." },
  { method: "GET", path: "/api/v1/health", description: "Liveness check and catalog size." },
];

export default function DataPage() {
  const total = getAllApis().length;
  const categories = getCategories().length;

  return (
    <div className="container-page py-10">
      <h1 className="text-3xl font-semibold tracking-tight">Dataset &amp; JSON API</h1>
      <p className="mt-2 max-w-2xl text-muted">
        The catalog is {formatNumber(total)} entries across {categories} categories. It is
        stored as one JSON file per entry in the repository, which means the dataset and the site
        can never drift apart.
      </p>

      <section className="mt-10">
        <h2 className="text-lg font-semibold tracking-tight">HTTP API</h2>
        <p className="mt-1 text-sm text-muted">
          No key, no rate limit on the static export. Be reasonable and cache your results.
        </p>

        <div className="mt-4 divide-y divide-line rounded-lg border border-line bg-surface">
          {endpoints.map((ep) => (
            <div key={ep.path} className="flex flex-col gap-2 p-4 sm:flex-row sm:items-start sm:gap-4">
              <div className="flex w-56 shrink-0 items-center gap-2">
                <span className="rounded bg-brand-soft px-1.5 py-0.5 text-[10px] font-semibold text-brand">
                  {ep.method}
                </span>
                <code className="truncate font-mono text-xs">{ep.path}</code>
              </div>
              <p className="flex-1 text-sm text-muted">{ep.description}</p>
              <CopyButton value={`${site.url}${ep.path}`} />
            </div>
          ))}
        </div>
      </section>

      <section className="mt-12">
        <h2 className="text-lg font-semibold tracking-tight">Downloads</h2>
        <div className="mt-4 grid gap-3 sm:grid-cols-2">
          <DownloadCard
            title="JSON catalog"
            meta={`${formatNumber(total)} entries · application/json`}
            href="/api/v1/apis?limit=500"
            note="Paginated at 500 per request. Use offset to walk the whole set."
          />
          <DownloadCard
            title="CSV catalog"
            meta={`${formatNumber(total)} rows · text/csv`}
            href="/api/v1/export/csv"
            note="Flat table for spreadsheets and quick analysis."
          />
        </div>
      </section>

      <section className="mt-12">
        <h2 className="text-lg font-semibold tracking-tight">Entry schema</h2>
        <p className="mt-1 text-sm text-muted">
          Each file under <code className="rounded bg-canvas px-1 font-mono text-xs">data/apis/</code>{" "}
          follows this shape.
        </p>
        <pre className="scroll-thin mt-4 overflow-x-auto rounded-lg border border-line bg-surface p-4 text-xs leading-relaxed">
          <code>{`{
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
}`}</code>
        </pre>
      </section>

      <section className="mt-12">
        <h2 className="text-lg font-semibold tracking-tight">Licensing</h2>
        <div className="mt-3 max-w-2xl space-y-3 text-sm text-muted">
          <p className="rounded-md border border-warn/40 bg-warn/8 px-3 py-2">
            <strong className="font-semibold">For study and technical exchange only.</strong>{" "}
            Commercial use is not permitted.{" "}
            <Link href="/license" className="text-brand hover:underline">
              Full terms
            </Link>
          </p>
          <p>
            You may read, copy, modify, run and share this project. You may not use it in a paid
            product or service, as part of client work, or otherwise commercially.
          </p>
          <p>
            Upstream catalog fields come from{" "}
            <a
              href="https://github.com/public-apis/public-apis"
              target="_blank"
              rel="noopener noreferrer"
              className="text-brand hover:underline"
            >
              public-apis
            </a>
            , which is MIT licensed. Those fields stay under MIT and their attribution must be
            kept. What this project added — rewritten descriptions, derived base URLs, measured
            availability and CORS values — falls under the non-commercial terms.
          </p>
        </div>
      </section>

      <p className="mt-10 text-sm">
        <Link href="/contribute" className="text-brand hover:underline">
          Improve an entry →
        </Link>
      </p>
    </div>
  );
}

function DownloadCard({
  title,
  meta,
  href,
  note,
}: {
  title: string;
  meta: string;
  href: string;
  note: string;
}) {
  return (
    <a
      href={href}
      className="card focus-ring block p-4 transition-colors hover:border-brand/50"
    >
      <div className="font-medium">{title}</div>
      <div className="mt-0.5 text-xs text-muted">{meta}</div>
      <p className="mt-2 text-sm text-muted">{note}</p>
    </a>
  );
}
