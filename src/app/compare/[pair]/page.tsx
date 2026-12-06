import type { Metadata } from "next";
import { notFound } from "next/navigation";
import Link from "next/link";
import { getApi } from "@/lib/catalog";
import { site } from "@/lib/site";
import { formatMs, formatPercent } from "@/lib/format";
import type { ApiEntry } from "@/lib/types";

interface Params {
  params: Promise<{ pair: string }>;
}

/**
 * Slugs may themselves contain "-vs-", so resolve the separator by trying every
 * occurrence and keeping the first split where both sides exist in the catalog.
 */
function resolvePair(pair: string): [ApiEntry, ApiEntry] | null {
  const needle = "-vs-";
  let idx = pair.indexOf(needle);
  while (idx !== -1) {
    const left = pair.slice(0, idx);
    const right = pair.slice(idx + needle.length);
    const a = getApi(left);
    const b = getApi(right);
    if (a && b && a.slug !== b.slug) return [a, b];
    idx = pair.indexOf(needle, idx + 1);
  }
  return null;
}

export async function generateMetadata({ params }: Params): Promise<Metadata> {
  const { pair } = await params;
  const resolved = resolvePair(pair);
  if (!resolved) return { title: "Comparison not found" };
  const [a, b] = resolved;

  return {
    title: `${a.name} vs ${b.name}`,
    description: `Compare ${a.name} and ${b.name}: authentication, CORS support, HTTPS, pricing and documentation links.`,
    alternates: { canonical: `/compare/${pair}` },
    openGraph: {
      title: `${a.name} vs ${b.name}`,
      description: `A side-by-side comparison of two ${a.categoryName.toLowerCase()} APIs.`,
      url: `/compare/${pair}`,
    },
  };
}

export default async function ComparePairPage({ params }: Params) {
  const { pair } = await params;
  const resolved = resolvePair(pair);
  if (!resolved) notFound();
  const [a, b] = resolved;

  const rows: Array<{ label: string; render: (api: ApiEntry) => React.ReactNode }> = [
    {
      label: "Description",
      render: (api) => <span className="text-sm leading-relaxed">{api.description}</span>,
    },
    { label: "Category", render: (api) => api.categoryName },
    {
      label: "Authentication",
      render: (api) =>
        api.auth === "none" ? "None" : api.auth === "apikey" ? "API key" : api.auth === "oauth" ? "OAuth" : api.auth,
    },
    { label: "HTTPS", render: (api) => (api.https ? "Yes" : "No") },
    {
      label: "CORS",
      render: (api) =>
        api.cors === "yes" ? "Allowed" : api.cors === "no" ? "Not allowed" : "Unknown",
    },
    {
      label: "Pricing",
      render: (api) =>
        api.pricing.model === "unknown"
          ? "Not recorded"
          : api.pricing.model.charAt(0).toUpperCase() + api.pricing.model.slice(1),
    },
    {
      label: "7-day uptime",
      render: (api) => (api.probes ? formatPercent(api.probes.uptime7d, 2) : "Not probed"),
    },
    {
      label: "p50 latency",
      render: (api) => (api.probes ? formatMs(api.probes.p50ms) : "—"),
    },
    {
      label: "Docs",
      render: (api) => (
        <a
          href={api.docsUrl}
          target="_blank"
          rel="noopener noreferrer"
          className="break-all text-brand hover:underline"
        >
          {new URL(api.docsUrl).hostname.replace(/^www\./, "")}
        </a>
      ),
    },
  ];

  const jsonLd = {
    "@context": "https://schema.org",
    "@type": "WebPage",
    name: `${a.name} vs ${b.name}`,
    description: `Side-by-side comparison of the ${a.name} and ${b.name} APIs.`,
    url: `${site.url}/compare/${pair}`,
    about: [a.name, b.name],
  };

  return (
    <div className="container-page py-10">
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }}
      />

      <nav aria-label="Breadcrumb" className="text-xs text-muted">
        <Link href="/compare" className="hover:text-ink">
          Compare
        </Link>
        <span className="mx-1.5">/</span>
        <span className="text-ink">
          {a.name} vs {b.name}
        </span>
      </nav>

      <h1 className="mt-4 text-3xl font-semibold tracking-tight">
        {a.name} <span className="text-muted">vs</span> {b.name}
      </h1>
      <p className="mt-2 max-w-2xl text-muted">
        Two entries in the {a.categoryName} category, compared on the fields the catalog actually
        records.
      </p>

      <div className="scroll-thin mt-8 overflow-x-auto rounded-lg border border-line">
        <table className="w-full min-w-[36rem] text-left text-sm">
          <caption className="sr-only">
            Field-by-field comparison of {a.name} and {b.name}
          </caption>
          <thead className="bg-surface">
            <tr>
              <th scope="col" className="w-40 px-4 py-3 text-xs font-medium uppercase tracking-wider text-muted">
                Field
              </th>
              <th scope="col" className="px-4 py-3 font-semibold">
                <Link href={`/apis/${a.slug}`} className="hover:text-brand">
                  {a.name}
                </Link>
              </th>
              <th scope="col" className="px-4 py-3 font-semibold">
                <Link href={`/apis/${b.slug}`} className="hover:text-brand">
                  {b.name}
                </Link>
              </th>
            </tr>
          </thead>
          <tbody className="divide-y divide-line">
            {rows.map((row) => (
              <tr key={row.label} className="align-top">
                <th scope="row" className="px-4 py-3 text-xs font-medium uppercase tracking-wider text-muted">
                  {row.label}
                </th>
                <td className="px-4 py-3">{row.render(a)}</td>
                <td className="px-4 py-3">{row.render(b)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <div className="mt-8 flex flex-wrap gap-3">
        <Link
          href={`/apis/${a.slug}`}
          className="focus-ring rounded-lg border border-line px-4 py-2 text-sm hover:border-brand"
        >
          {a.name} details
        </Link>
        <Link
          href={`/apis/${b.slug}`}
          className="focus-ring rounded-lg border border-line px-4 py-2 text-sm hover:border-brand"
        >
          {b.name} details
        </Link>
      </div>
    </div>
  );
}
