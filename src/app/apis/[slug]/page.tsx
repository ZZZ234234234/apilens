import type { Metadata } from "next";
import { notFound } from "next/navigation";
import Link from "next/link";
import { getApi, getApisByCategory, getCategory } from "@/lib/catalog";
import { AuthBadge, CorsBadge, PricingBadge } from "@/components/badges";
import { TrustBadge, TrustLegend } from "@/components/trust-badge";
import { ReportField } from "@/components/report-field";
import { formatDate, formatMs, formatPercent, hostFromUrl, relativeTime, evidenceLevel } from "@/lib/format";
import { site } from "@/lib/site";

interface Params {
  params: Promise<{ slug: string }>;
}

// The catalog is large (2.5k entries). Prerendering every detail page makes the
// build slow without much benefit, so we render on demand and cache aggressively.
export const revalidate = 86400;
export const dynamicParams = true;

export async function generateMetadata({ params }: Params): Promise<Metadata> {
  const { slug } = await params;
  const api = getApi(slug);
  if (!api) return { title: "API not found" };

  const description =
    api.description.length > 150 ? `${api.description.slice(0, 147)}…` : api.description;

  return {
    title: `${api.name} API`,
    description: `${description} Auth: ${api.auth}. Docs: ${api.docsUrl}`,
    alternates: { canonical: `/apis/${slug}` },
    openGraph: {
      title: `${api.name} API`,
      description,
      url: `/apis/${slug}`,
      type: "article",
    },
  };
}

export default async function ApiDetailPage({ params }: Params) {
  const { slug } = await params;
  const api = getApi(slug);
  if (!api) notFound();

  const category = getCategory(api.category);
  const siblings = getApisByCategory(api.category)
    .filter((a) => a.slug !== api.slug)
    .slice(0, 6);

  const host = api.host ?? hostFromUrl(api.docsUrl);
  const probe = api.probes;
  const trust = api.trust ?? {};

  // Summarise how much of this entry is actually backed by evidence, so the
  // header can say "2 of 4 fields verified" instead of stacking a badge per field.
  const trackedFields = ["cors", "auth", "pricing", "description"] as const;
  const verifiedCount = trackedFields.filter(
    (f) => trust[f] && (trust[f].source === "measured" || trust[f].source === "curated") && !trust[f].stale,
  ).length;
  const totalFields = trackedFields.length;
  const staleFields = trackedFields
    .filter((f) => trust[f]?.stale)
    .map((f) => (f === "cors" ? "CORS" : f === "auth" ? "Auth" : f === "pricing" ? "Pricing" : "Description"));

  const jsonLd = {
    "@context": "https://schema.org",
    "@type": "SoftwareApplication",
    name: api.name,
    applicationCategory: "DeveloperApplication",
    description: api.description,
    url: `${site.url}/apis/${api.slug}`,
    operatingSystem: "Any",
    offers: {
      "@type": "Offer",
      price: api.pricing.model === "free" ? "0" : undefined,
      priceCurrency: "USD",
      description: api.pricing.notes ?? undefined,
    },
  };

  return (
    <div className="container-page py-10">
      <script
        type="application/ld+json"
        // Safe: JSON.stringify output, no user-controlled HTML.
        dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }}
      />

      <nav aria-label="Breadcrumb" className="text-xs text-muted">
        <Link href="/apis" className="hover:text-ink">
          APIs
        </Link>
        <span className="mx-1.5">/</span>
        <Link href={`/apis/category/${api.category}`} className="hover:text-ink">
          {api.categoryName}
        </Link>
        <span className="mx-1.5">/</span>
        <span className="text-ink">{api.name}</span>
      </nav>

      <div className="mt-4 grid gap-10 lg:grid-cols-[minmax(0,1fr)_20rem]">
        <div className="min-w-0">
          <header>
            {api.status === "down" && (
              <div className="mb-4 rounded-lg border border-bad/40 bg-bad/8 px-4 py-3">
                <p className="text-sm font-medium text-bad">This entry appears to be dead</p>
                <p className="mt-1 text-sm text-muted">
                  {api.statusReason ?? "Repeated checks failed to reach the documentation URL."}
                  {api.statusChangedAt ? ` Last confirmed ${formatDate(api.statusChangedAt)}.` : ""}{" "}
                  The entry stays online so existing links keep working, but do not rely on it.
                </p>
                <p className="mt-1 text-xs text-muted">
                  This says the host answered with an error three times in a row. Being able to
                  connect to it is not the same as it working.
                </p>
                <a
                  href={api.docsUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="focus-ring mt-2 inline-block text-sm text-brand hover:underline"
                >
                  Try the URL yourself ↗
                </a>
              </div>
            )}
            <h1 className="text-3xl font-semibold tracking-tight">{api.name}</h1>
            <div className="mt-3 flex max-w-2xl items-start gap-2">
              <p className="text-pretty leading-relaxed text-muted">{api.description}</p>
              {trust.description && <TrustBadge trust={trust.description} compact />}
            </div>
            <div className="mt-4 flex flex-wrap items-center gap-2">
              <AuthBadge auth={api.auth} />
              <PricingBadge pricing={api.pricing} />
              <CorsBadge cors={api.cors} />
              <span className="text-xs text-muted">{api.https ? "HTTPS" : "HTTP only"}</span>
              <span className="text-line" aria-hidden="true">|</span>
              <span className="inline-flex items-center gap-1 text-xs text-muted">
                <span
                  className={`h-1.5 w-1.5 rounded-full ${
                    verifiedCount >= 2 ? "bg-ok" : verifiedCount === 1 ? "bg-warn" : "bg-muted"
                  }`}
                  aria-hidden="true"
                />
                {verifiedCount === 0
                  ? "No field verified yet"
                  : `${verifiedCount} of ${totalFields} fields verified`}
              </span>
            </div>
            {staleFields.length > 0 && (
              <p className="mt-3 rounded-md border border-warn/30 bg-warn/8 px-3 py-2 text-xs text-muted">
                {staleFields.join(", ")}{" "}
                {staleFields.length === 1 ? "is" : "are"} unverified or out of date. Check the
                official docs before relying on{" "}
                {staleFields.length === 1 ? "it" : "them"}.
              </p>
            )}
          </header>

          <div className="mt-6 flex flex-wrap gap-2">
            <a
              href={api.docsUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="focus-ring rounded-lg bg-ink px-4 py-2 text-sm font-medium text-canvas transition-opacity hover:opacity-85"
            >
              Official docs ↗
            </a>
            <Link
              href={`/apis/${api.slug}/status`}
              className="focus-ring rounded-lg border border-line px-4 py-2 text-sm text-muted transition-colors hover:border-brand hover:text-ink"
            >
              Availability
            </Link>
          </div>

          {api.endpoints && api.endpoints.length > 0 && (
            <section className="mt-12">
              <h2 className="text-lg font-semibold tracking-tight">Endpoints</h2>
              <div className="mt-3 overflow-hidden rounded-lg border border-line">
                <table className="w-full text-left text-sm">
                  <thead className="bg-surface text-xs uppercase tracking-wider text-muted">
                    <tr>
                      <th scope="col" className="px-3 py-2 font-medium">Method</th>
                      <th scope="col" className="px-3 py-2 font-medium">Path</th>
                      <th scope="col" className="px-3 py-2 font-medium">Summary</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-line">
                    {api.endpoints.map((ep) => (
                      <tr key={`${ep.method} ${ep.path}`}>
                        <td className="whitespace-nowrap px-3 py-2 font-mono text-xs text-brand">{ep.method}</td>
                        <td className="whitespace-nowrap px-3 py-2 font-mono text-xs">{ep.path}</td>
                        <td className="px-3 py-2 text-muted">{ep.summary}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </section>
          )}

          <section className="mt-12">
            <h2 className="text-lg font-semibold tracking-tight">Integration notes</h2>
            <dl className="mt-3 divide-y divide-line rounded-lg border border-line bg-surface text-sm">
              <Row label="Authentication" trust={trust.auth}>
                {api.auth === "none"
                  ? "None required — you can call it directly."
                  : `Requires ${api.auth === "apikey" ? "an API key" : api.auth === "oauth" ? "an OAuth flow" : api.auth}.`}
              </Row>
              <Row label="CORS" trust={trust.cors}>
                {api.cors === "yes"
                  ? "Allows browser requests — usable from client-side code."
                  : api.cors === "no"
                    ? "No CORS headers — calls must go through your backend."
                    : "Not documented. Assume backend-only until verified."}
                {api.corsSource === "measured" && (
                  <span className="mt-1 block text-xs text-muted">
                    Measured with an <code className="font-mono">OPTIONS</code> preflight to{" "}
                    <code className="font-mono">
                      {api.baseUrl ?? "the API host"}
                      {api.corsMeasuredPath ?? "/"}
                    </code>
                    {api.corsScope === "documented_endpoint" ? (
                      <>, a route listed in the vendor&apos;s OpenAPI document.</>
                    ) : (
                      <>, the API host root. Other routes may send different headers.</>
                    )}
                  </span>
                )}
              </Row>
              <Row label="HTTPS">
                {api.https ? "Served over HTTPS." : "No HTTPS — avoid sending credentials."}
              </Row>
              <Row label="Pricing" trust={trust.pricing}>
                {api.pricing.notes ?? "Not recorded yet."}
              </Row>
              <Row label="Docs">
                <a
                  href={api.docsUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="break-all text-brand hover:underline"
                >
                  {api.docsUrl}
                </a>
              </Row>
              <Row label="Last verified">{formatDate(api.verifiedAt)}</Row>
            </dl>

            <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-1">
              <span className="text-xs text-muted">Something wrong?</span>
              <ReportField slug={api.slug} name={api.name} field="docsUrl" value={api.docsUrl} repo={site.repo} label="docs link" />
              <ReportField slug={api.slug} name={api.name} field="auth" value={api.auth} repo={site.repo} label="auth" />
              <ReportField slug={api.slug} name={api.name} field="cors" value={api.cors} repo={site.repo} label="CORS" />
              <ReportField slug={api.slug} name={api.name} field="pricing" value={api.pricing.model} repo={site.repo} label="pricing" />
            </div>

            <details className="mt-4 rounded-lg border border-line bg-surface px-4 py-3 text-sm">
              <summary className="cursor-pointer text-muted">How to read these badges</summary>
              <div className="mt-3">
                <TrustLegend />
              </div>
            </details>
          </section>

          {api.tags && api.tags.length > 0 && (
            <section className="mt-10">
              <h2 className="text-sm font-semibold uppercase tracking-wider text-muted">Tags</h2>
              <div className="mt-2 flex flex-wrap gap-1.5">
                {api.tags.map((tag) => (
                  <span key={tag} className="rounded-md border border-line px-2 py-0.5 text-xs text-muted">
                    {tag}
                  </span>
                ))}
              </div>
            </section>
          )}
        </div>

        <aside className="space-y-4">
          <div className="card p-4">
            <h2 className="text-xs font-semibold uppercase tracking-wider text-muted">
              Measured availability
            </h2>
            {probe ? (
              <>
                {probe.uptime7d === null && probe.uptime30d === null ? (
                  <p className="mt-3 text-sm text-muted">
                    Checked {relativeTime(probe.lastCheckedAt)}, but the request did not get a
                    conclusive answer — a timeout or blocked request on our side is not proof the
                    service is down. No uptime figure is reported until a real response arrives.
                  </p>
                ) : (
                  <>
                    <div className="mt-3 grid grid-cols-2 gap-3">
                      <Metric label="7-day uptime" value={formatPercent(probe.uptime7d, 2)} />
                      <Metric label="30-day uptime" value={formatPercent(probe.uptime30d, 2)} />
                      <Metric label="p50 latency" value={formatMs(probe.p50ms)} />
                      <Metric label="p95 latency" value={formatMs(probe.p95ms)} />
                    </div>
                    {evidenceLevel(probe.sampleCount) === "single" && (
                      <p className="mt-2 rounded border border-warn/30 bg-warn/8 px-2 py-1.5 text-xs text-muted">
                        Based on a single check. Treat this as one observation, not as a
                        measured uptime rate.
                      </p>
                    )}
                  </>
                )}
                <p className="mt-3 border-t border-line pt-3 text-xs text-muted">
                  Last checked {relativeTime(probe.lastCheckedAt)} · {probe.sampleCount ?? 0}{" "}
                  sample{(probe.sampleCount ?? 0) === 1 ? "" : "s"}. Method: GET to the docs URL,
                  10s timeout.
                </p>
              </>
            ) : api.reachability && api.reachability !== "reachable" ? (
              <p className="mt-3 text-sm text-muted">
                Not measured. This host could not be reached from the machine that built this
                catalog —{" "}
                {api.reachability === "dns_fail"
                  ? "its name did not resolve"
                  : "it refused a connection"}{" "}
                here. That is a limitation of our vantage point, not evidence the service is down,
                so we record no uptime for it rather than a misleading zero.
              </p>
            ) : (
              <p className="mt-3 text-sm text-muted">
                Not yet probed. Run{" "}
                <code className="rounded bg-canvas px-1 py-0.5 font-mono text-xs">pnpm probe</code>{" "}
                locally to collect a datapoint.
              </p>
            )}
          </div>

          <div className="card p-4">
            <h2 className="text-xs font-semibold uppercase tracking-wider text-muted">Details</h2>
            <dl className="mt-3 space-y-2 text-sm">
              <div className="flex justify-between gap-3">
                <dt className="text-muted">Host</dt>
                <dd className="truncate font-mono text-xs">{host}</dd>
              </div>
              <div className="flex justify-between gap-3">
                <dt className="text-muted">Category</dt>
                <dd>
                  <Link href={`/apis/category/${api.category}`} className="text-brand hover:underline">
                    {category?.name ?? api.categoryName}
                  </Link>
                </dd>
              </div>
              <div className="flex justify-between gap-3">
                <dt className="text-muted">Status</dt>
                <dd className="capitalize">{api.status ?? "unknown"}</dd>
              </div>
              {api.reachability && (
                <div className="flex justify-between gap-3">
                  <dt className="text-muted">Host reachable</dt>
                  <dd className="text-xs capitalize">
                    {api.reachability === "reachable"
                      ? "yes"
                      : api.reachability.replace("_", " ")}
                  </dd>
                </div>
              )}
              <div className="flex justify-between gap-3">
                <dt className="text-muted">Source</dt>
                <dd className="text-xs">{api.sources?.join(", ") || "—"}</dd>
              </div>
            </dl>
          </div>

          {siblings.length > 0 && (
            <div className="card p-4">
              <h2 className="text-xs font-semibold uppercase tracking-wider text-muted">
                Similar in {api.categoryName}
              </h2>
              <ul className="mt-3 space-y-2 text-sm">
                {siblings.map((s) => (
                  <li key={s.slug}>
                    <Link href={`/apis/${s.slug}`} className="hover:text-brand">
                      {s.name}
                    </Link>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </aside>
      </div>
    </div>
  );
}

function Row({
  label,
  trust,
  children,
}: {
  label: string;
  trust?: import("@/lib/types").FieldTrust;
  children: React.ReactNode;
}) {
  return (
    <div className="flex flex-col gap-1 px-4 py-3 sm:flex-row sm:gap-6">
      <dt className="w-40 shrink-0 text-muted">
        <span>{label}</span>
        {trust && (
          <span className="mt-1 block sm:hidden">
            <TrustBadge trust={trust} compact />
          </span>
        )}
        {trust && (
          <span className="hidden sm:block">
            <TrustBadge trust={trust} compact />
          </span>
        )}
        {!trust && <span className="hidden sm:block" />}
      </dt>
      <dd className="min-w-0 flex-1">{children}</dd>
    </div>
  );
}

function Metric({ label, value }: { label: string; value: string }) {
  return (
    <div>
      <div className="text-xs text-muted">{label}</div>
      <div className="mt-0.5 font-mono text-sm tabular-nums">{value}</div>
    </div>
  );
}
