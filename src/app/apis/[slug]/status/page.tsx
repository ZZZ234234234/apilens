import type { Metadata } from "next";
import { notFound } from "next/navigation";
import Link from "next/link";
import { getApi } from "@/lib/catalog";
import { getProbeHistory } from "@/lib/probe-history";
import { LatencyChart } from "@/components/latency-chart";
import { formatDate, formatMs, formatPercent, relativeTime } from "@/lib/format";

interface Params {
  params: Promise<{ slug: string }>;
}

export async function generateMetadata({ params }: Params): Promise<Metadata> {
  const { slug } = await params;
  const api = getApi(slug);
  if (!api) return { title: "API not found" };
  return {
    title: `${api.name} API status & uptime`,
    description: `Measured availability for the ${api.name} API: 7-day and 30-day uptime, p50 and p95 latency, and the timestamp of the last check.`,
    alternates: { canonical: `/apis/${slug}/status` },
  };
}

export default async function ApiStatusPage({ params }: Params) {
  const { slug } = await params;
  const api = getApi(slug);
  if (!api) notFound();

  const probe = api.probes;
  const history = getProbeHistory(slug);

  return (
    <div className="container-page py-10">
      <nav aria-label="Breadcrumb" className="text-xs text-muted">
        <Link href={`/apis/${api.slug}`} className="hover:text-ink">
          {api.name}
        </Link>
        <span className="mx-1.5">/</span>
        <span className="text-ink">Status</span>
      </nav>

      <header className="mt-4">
        <h1 className="text-3xl font-semibold tracking-tight">{api.name} availability</h1>
        <p className="mt-2 max-w-2xl text-muted">
          These numbers come from our own probe worker, not from vendor marketing pages. A probe is
          a single GET to the documentation URL with a 10 second timeout.
        </p>
      </header>

      {probe ? (
        <>
          <div className="mt-8 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <Stat label="7-day uptime" value={formatPercent(probe.uptime7d, 2)} />
            <Stat label="30-day uptime" value={formatPercent(probe.uptime30d, 2)} />
            <Stat label="p50 latency" value={formatMs(probe.p50ms)} />
            <Stat label="p95 latency" value={formatMs(probe.p95ms)} />
          </div>

          <div className="card mt-6 p-5">
            <h2 className="text-sm font-semibold">Latest check</h2>
            <dl className="mt-3 grid gap-4 text-sm sm:grid-cols-3">
              <div>
                <dt className="text-xs text-muted">Result</dt>
                <dd className="mt-0.5 font-medium capitalize">
                  {probe.lastStatus === "down" ? "failed" : probe.lastStatus}
                </dd>
              </div>
              <div>
                <dt className="text-xs text-muted">Checked</dt>
                <dd className="mt-0.5">{relativeTime(probe.lastCheckedAt)}</dd>
              </div>
              <div>
                <dt className="text-xs text-muted">Samples</dt>
                <dd className="mt-0.5 tabular-nums">{probe.sampleCount ?? 0}</dd>
              </div>
            </dl>
          </div>

          <div className="mt-6">
            <LatencyChart samples={history} />
          </div>

          {probe.sampleCount !== undefined && probe.sampleCount <= 2 && (
            <p className="mt-4 rounded-lg border border-warn/30 bg-warn/8 px-4 py-3 text-sm text-muted">
              With {probe.sampleCount} sample{probe.sampleCount === 1 ? "" : "s"}, the uptime
              percentage above is one or two observations, not a measured rate. It becomes
              meaningful after a week or so of scheduled runs.
            </p>
          )}
        </>
      ) : (
        <div className="card mt-8 p-6">
          <h2 className="font-medium">No measurements yet</h2>
          <p className="mt-2 max-w-xl text-sm text-muted">
            This entry has not been probed. Clone the repo and run the probe worker to add a
            datapoint, or wait for the next scheduled run on the public instance.
          </p>
          <pre className="scroll-thin mt-4 overflow-x-auto rounded-lg border border-line bg-canvas p-3 text-xs">
            <code>{`pnpm probe --slug ${api.slug}`}</code>
          </pre>
        </div>
      )}

      <section className="mt-12">
        <h2 className="text-sm font-semibold uppercase tracking-wider text-muted">How we measure</h2>
        <ul className="mt-3 max-w-2xl space-y-2 text-sm text-muted">
          <li>• One request per entry per day, sent with an honest User-Agent.</li>
          <li>• 10 second timeout, redirects followed, no retries counted as separate samples.</li>
          <li>• Uptime is the share of checks that returned a 2xx or 3xx status.</li>
          <li>• Latency is measured from request start to headers received, not body download.</li>
          <li>• We never probe endpoints that require credentials.</li>
        </ul>
      </section>
    </div>
  );
}

function Stat({ label, value }: { label: string; value: string }) {
  return (
    <div className="card p-4">
      <div className="text-xs text-muted">{label}</div>
      <div className="mt-1 font-mono text-2xl tabular-nums tracking-tight">{value}</div>
    </div>
  );
}
