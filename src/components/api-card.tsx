import Link from "next/link";
import type { ApiEntry } from "@/lib/types";
import { authLabel } from "@/lib/site";
import { hostFromUrl, formatPercent } from "@/lib/format";

const statusStyles: Record<string, string> = {
  up: "bg-ok/12 text-ok",
  down: "bg-bad/12 text-bad",
  unknown: "bg-line/60 text-muted",
};

function StatusDot({ status }: { status: "up" | "down" | "unknown" }) {
  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-full px-2 py-0.5 text-[11px] font-medium ${statusStyles[status]}`}
    >
      <span
        className={`h-1.5 w-1.5 rounded-full ${
          status === "up" ? "bg-ok" : status === "down" ? "bg-bad" : "bg-muted"
        }`}
      />
      {status === "up" ? "up" : status === "down" ? "down" : "unprobed"}
    </span>
  );
}

export function ApiCard({ api }: { api: ApiEntry }) {
  const host = api.host ?? hostFromUrl(api.docsUrl);
  const probe = api.probes;
  // A "down" status means three conclusive probe failures: the docs are gone.
  // Such an entry stays reachable by URL but is not presented as a live option.
  const dead = api.status === "down";
  // "Not checked from this network" is not a fault of the service. Say so plainly
  // rather than letting an entry look broken because our resolver could not find it.
  const unreachable = !probe && api.reachability && api.reachability !== "reachable";

  return (
    <article
      className={`card group relative flex flex-col p-4 transition-colors hover:border-brand/50 ${
        dead ? "opacity-60" : ""
      }`}
    >
      <div className="flex items-start justify-between gap-3">
        <h3 className="font-medium leading-snug">
          <Link href={`/apis/${api.slug}`} className="focus-ring rounded-sm">
            {/* Stretched link keeps the whole card clickable. */}
            <span className="absolute inset-0" aria-hidden="true" />
            {api.name}
          </Link>
        </h3>
        {dead ? (
          <span className="shrink-0 rounded-full bg-bad/12 px-2 py-0.5 text-[11px] font-medium text-bad">
            dead link
          </span>
        ) : probe ? (
          <StatusDot status={probe.lastStatus} />
        ) : unreachable ? (
          <span
            title="This host could not be reached from the machine that built this catalog. That says nothing about whether the service works."
            className="shrink-0 rounded-full bg-line/60 px-2 py-0.5 text-[11px] text-muted"
          >
            {api.reachability === "dns_fail" ? "unresolved" : "unreachable"}
          </span>
        ) : (
          <span className="shrink-0 rounded-full bg-brand-soft px-2 py-0.5 text-[11px] text-brand">
            {authLabel(api.auth)}
          </span>
        )}
      </div>

      <p className="mt-2 line-clamp-2 text-sm leading-relaxed text-muted">{api.description}</p>

      <div className="mt-auto flex flex-wrap items-center gap-x-3 gap-y-1 pt-3 text-[11px] text-muted">
        <span className="truncate font-mono">{host}</span>
        <span aria-hidden="true">·</span>
        <span>{api.categoryName}</span>
        {probe?.uptime7d !== null && probe?.uptime7d !== undefined && (
          <>
            <span aria-hidden="true">·</span>
            <span>{formatPercent(probe.uptime7d, 1)} 7d</span>
          </>
        )}
      </div>
    </article>
  );
}

export function ApiRow({ api }: { api: ApiEntry }) {
  const host = api.host ?? hostFromUrl(api.docsUrl);
  return (
    <div className="group relative flex items-start gap-4 border-b border-line py-3 last:border-0">
      <div className="min-w-0 flex-1">
        <div className="flex items-center gap-2">
          <Link href={`/apis/${api.slug}`} className="focus-ring rounded-sm font-medium hover:text-brand">
            <span className="absolute inset-0" aria-hidden="true" />
            {api.name}
          </Link>
          <span className="rounded bg-brand-soft px-1.5 py-0.5 text-[10px] text-brand">
            {authLabel(api.auth)}
          </span>
        </div>
        <p className="mt-0.5 line-clamp-1 text-sm text-muted">{api.description}</p>
      </div>
      <div className="hidden shrink-0 text-right text-xs text-muted sm:block">
        <div className="font-mono">{host}</div>
        <div>{api.categoryName}</div>
      </div>
    </div>
  );
}
