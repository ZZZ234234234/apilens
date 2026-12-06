import type { Metadata } from "next";
import Link from "next/link";
import { getAllApis } from "@/lib/catalog";
import { evidenceLabel, evidenceLevel, formatMs, formatPercent, relativeTime } from "@/lib/format";

export const metadata: Metadata = {
  title: "Availability report",
  description:
    "Every measured API in the catalog, sorted worst-first. Data comes from our own probe worker, not from vendor status pages.",
  alternates: { canonical: "/status" },
};

type Sort = "worst" | "best" | "slowest" | "recent";

const SORTS: Array<{ id: Sort; label: string }> = [
  { id: "worst", label: "Worst uptime" },
  { id: "best", label: "Best uptime" },
  { id: "slowest", label: "Slowest p95" },
  { id: "recent", label: "Recently checked" },
];

interface Props {
  searchParams: Promise<{ sort?: string; filter?: string }>;
}

export default async function StatusReportPage({ searchParams }: Props) {
  const { sort: sortParam, filter: filterParam } = await searchParams;
  const sort: Sort = (SORTS.find((s) => s.id === sortParam)?.id ?? "worst") as Sort;
  const filter = filterParam === "inconclusive" ? "inconclusive" : "all";

  const all = getAllApis();
  const probed = all.filter((a) => a.probes);

  // Entries with only inconclusive samples have no uptime figure. They are shown
  // separately rather than sorted into the list as if their value were zero.
  const measured = probed.filter((a) => a.probes!.uptime7d !== null);
  const inconclusive = probed.filter((a) => a.probes!.uptime7d === null);
  const notMeasured = all.filter((a) => !a.probes);

  const sorted = [...measured].sort((a, b) => {
    const pa = a.probes!;
    const pb = b.probes!;
    switch (sort) {
      case "best":
        return (pb.uptime7d ?? 0) - (pa.uptime7d ?? 0);
      case "slowest":
        return (pb.p95ms ?? 0) - (pa.p95ms ?? 0);
      case "recent":
        return (pb.lastCheckedAt ?? "").localeCompare(pa.lastCheckedAt ?? "");
      case "worst":
      default:
        return (pa.uptime7d ?? 0) - (pb.uptime7d ?? 0);
    }
  });

  // "Failed last check" is a factual statement about the most recent request.
  // It is deliberately not called "down": a single failed probe cannot
  // distinguish an outage from a transient blip.
  const down = measured.filter((a) => a.probes!.lastStatus === "down");
  const multiSample = probed.filter((a) => (a.probes!.sampleCount ?? 0) > 1);

  const rows = filter === "inconclusive" ? inconclusive : sorted;

  return (
    <div className="container-page py-10">
      <h1 className="text-3xl font-semibold tracking-tight">Availability report</h1>
      <p className="mt-2 max-w-2xl text-muted">
        Every entry we have actually probed. Measured by us — a periodic request to each
        documentation URL, not a copy of anyone&apos;s status page. Read the evidence column before
        drawing conclusions from a percentage.
      </p>

      {probed.length === 0 ? (
        <div className="card mt-8 p-6">
          <h2 className="font-medium">No measurements yet</h2>
          <p className="mt-2 max-w-xl text-sm text-muted">
            This instance has not run the probe worker. Run it locally to populate the report:
          </p>
          <pre className="scroll-thin mt-4 overflow-x-auto rounded-lg border border-line bg-canvas p-3 text-xs">
            <code>{`pnpm reachability && pnpm probe`}</code>
          </pre>
          <p className="mt-3 text-sm text-muted">
            Results are written to{" "}
            <code className="rounded bg-canvas px-1 font-mono text-xs">data/probes.json</code> and
            committed like any other data change.
          </p>
        </div>
      ) : (
        <>
          <dl className="mt-6 grid grid-cols-2 gap-4 sm:grid-cols-4">
            <Stat label="Measured" value={String(probed.length)} />
            <Stat
              label="Failed last check"
              value={String(down.length)}
              tone={down.length > 0 ? "bad" : undefined}
            />
            <Stat label="2+ samples" value={String(multiSample.length)} />
            <Stat label="Not measured" value={String(notMeasured.length)} />
          </dl>

          <p className="mt-3 text-xs text-muted">
            Of {all.length.toLocaleString("en-US")} entries, {probed.length} were probed. The other{" "}
            {notMeasured.length} were skipped because this vantage point could not reach them —
            mostly unreachable hosts, which is a limit of our network rather than a verdict on the
            service.
          </p>

          <p className="mt-1 text-xs text-muted">
            &ldquo;Failed last check&rdquo; means the most recent request returned an error. It is
            not a claim that the service is down right now: with one or two samples we cannot tell
            an outage from a bad minute. Only {multiSample.length} entries have been checked more
            than once.
          </p>

          <div className="mt-8 flex flex-wrap items-center gap-2">
            {SORTS.map((s) => (
              <Link
                key={s.id}
                href={`/status?sort=${s.id}`}
                aria-current={sort === s.id && filter === "all" ? "true" : undefined}
                className={`focus-ring rounded-md border px-2.5 py-1 text-xs transition-colors ${
                  sort === s.id && filter === "all"
                    ? "border-brand bg-brand-soft text-brand"
                    : "border-line text-muted hover:border-brand hover:text-ink"
                }`}
              >
                {s.label}
              </Link>
            ))}
            {inconclusive.length > 0 && (
              <Link
                href="/status?filter=inconclusive"
                aria-current={filter === "inconclusive" ? "true" : undefined}
                className={`focus-ring rounded-md border px-2.5 py-1 text-xs transition-colors ${
                  filter === "inconclusive"
                    ? "border-brand bg-brand-soft text-brand"
                    : "border-line text-muted hover:border-brand hover:text-ink"
                }`}
              >
                No conclusive sample ({inconclusive.length})
              </Link>
            )}
          </div>

          <div className="mt-4 overflow-x-auto rounded-lg border border-line">
            <table className="w-full min-w-[44rem] text-left text-sm">
              <caption className="sr-only">Measured availability per API</caption>
              <thead className="bg-surface text-xs uppercase tracking-wider text-muted">
                <tr>
                  <th scope="col" className="px-4 py-2.5 font-medium">API</th>
                  <th scope="col" className="px-4 py-2.5 font-medium">7d uptime</th>
                  <th scope="col" className="px-4 py-2.5 font-medium">30d uptime</th>
                  <th scope="col" className="px-4 py-2.5 font-medium">p50</th>
                  <th scope="col" className="px-4 py-2.5 font-medium">p95</th>
                  <th scope="col" className="px-4 py-2.5 font-medium">Evidence</th>
                  <th scope="col" className="px-4 py-2.5 font-medium">Last check</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-line">
                {rows.map((api) => {
                  const p = api.probes!;
                  const level = evidenceLevel(p.sampleCount);
                  return (
                    <tr key={api.slug}>
                      <td className="px-4 py-2.5">
                        <Link
                          href={`/apis/${api.slug}/status`}
                          className="font-medium hover:text-brand"
                        >
                          {api.name}
                        </Link>
                        <span className="ml-2 text-xs text-muted">{api.categoryName}</span>
                      </td>
                      {p.uptime7d === null ? (
                        <td colSpan={4} className="px-4 py-2.5 text-xs text-muted">
                          No conclusive sample — the request timed out, was blocked, or the host
                          did not answer in a way that proves anything either way.
                        </td>
                      ) : (
                        <>
                          <td className="px-4 py-2.5 font-mono text-xs tabular-nums">
                            <UptimeCell value={p.uptime7d} />
                          </td>
                          <td className="px-4 py-2.5 font-mono text-xs tabular-nums text-muted">
                            {formatPercent(p.uptime30d, 2)}
                          </td>
                          <td className="px-4 py-2.5 font-mono text-xs tabular-nums">
                            {formatMs(p.p50ms)}
                          </td>
                          <td className="px-4 py-2.5 font-mono text-xs tabular-nums">
                            {formatMs(p.p95ms)}
                          </td>
                        </>
                      )}
                      <td className="px-4 py-2.5">
                        <EvidenceTag level={level} samples={p.sampleCount ?? 0} />
                      </td>
                      <td className="px-4 py-2.5 text-xs text-muted">
                        {relativeTime(p.lastCheckedAt)}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>

          <p className="mt-4 max-w-3xl text-xs leading-relaxed text-muted">
            Uptime is the share of conclusive checks that returned a 2xx or 3xx. Timeouts, TLS
            errors and DNS failures are excluded rather than counted as downtime, because a failure
            on our network is not evidence the service failed. Entries with no conclusive samples
            get no uptime figure.
          </p>
        </>
      )}
    </div>
  );
}

function Stat({ label, value, tone }: { label: string; value: string; tone?: "bad" | "warn" }) {
  const color = tone === "bad" ? "text-bad" : tone === "warn" ? "text-warn" : "";
  return (
    <div>
      <dt className="text-xs uppercase tracking-wider text-muted">{label}</dt>
      <dd className={`mt-0.5 text-xl font-semibold tabular-nums ${color}`}>{value}</dd>
    </div>
  );
}

function UptimeCell({ value }: { value: number | null }) {
  if (value === null) return <span className="text-muted">—</span>;
  const tone = value >= 99 ? "text-ok" : value >= 95 ? "" : value >= 80 ? "text-warn" : "text-bad";
  return <span className={tone}>{value.toFixed(2)}%</span>;
}

/**
 * How many observations back this row. A "100.00%" resting on a single request is
 * not the same claim as one resting on thirty, and the table should not pretend
 * otherwise.
 */
function EvidenceTag({ level, samples }: { level: ReturnType<typeof evidenceLevel>; samples: number }) {
  const tone =
    level === "solid"
      ? "bg-ok/12 text-ok"
      : level === "moderate"
        ? "bg-brand-soft text-brand"
        : "bg-line/60 text-muted";
  return (
    <span
      title={`${samples} sample${samples === 1 ? "" : "s"} collected. More samples mean a more reliable figure.`}
      className={`inline-flex items-center rounded px-1.5 py-0.5 text-[10px] font-medium ${tone}`}
    >
      {level === "single" || level === "thin"
        ? `${samples} sample${samples === 1 ? "" : "s"}`
        : evidenceLabel(level)}
    </span>
  );
}
