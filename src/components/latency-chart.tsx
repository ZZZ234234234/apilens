import type { ProbeSample } from "@/lib/probe-history";
import { formatMs, relativeTime } from "@/lib/format";

/**
 * Latency over time, as an inline SVG.
 *
 * No chart library: one series, one axis, a handful of points. Drawing it
 * directly keeps the page weight near zero and the output readable by crawlers.
 *
 * Inconclusive samples (timeouts, blocked requests) are plotted as gaps rather
 * than as high latency, because we do not know what their latency was.
 */
export function LatencyChart({ samples }: { samples: ProbeSample[] }) {
  const points = samples.filter((s) => s.conclusive && s.ms !== null);

  if (points.length < 2) {
    return (
      <div className="rounded-lg border border-line bg-surface p-4">
        <h3 className="text-sm font-semibold">Latency history</h3>
        <p className="mt-2 text-sm text-muted">
          Not enough samples to plot a trend yet
          {points.length === 1 ? " — one data point so far." : "."} Run the probe worker a few more
          times.
        </p>
      </div>
    );
  }

  const W = 720;
  const H = 180;
  const PAD_L = 44;
  const PAD_R = 12;
  const PAD_T = 16;
  const PAD_B = 28;

  const plotW = W - PAD_L - PAD_R;
  const plotH = H - PAD_T - PAD_B;

  const times = points.map((p) => new Date(p.at).getTime());
  const tMin = Math.min(...times);
  const tMax = Math.max(...times);
  const span = Math.max(1, tMax - tMin);

  const maxMs = Math.max(...points.map((p) => p.ms as number));
  // Headroom above the peak so the top gridline and the line itself are not
  // clipped against the plot edge.
  const ceiling = niceCeiling(maxMs * 1.1);

  const x = (t: number) => PAD_L + ((t - tMin) / span) * plotW;
  const y = (ms: number) => PAD_T + plotH - (ms / ceiling) * plotH;

  const path = points
    .map((p, i) => `${i === 0 ? "M" : "L"}${x(times[i]).toFixed(1)},${y(p.ms as number).toFixed(1)}`)
    .join(" ");

  // A faint area under the line helps read the shape without a filled chart.
  const baseline = PAD_T + plotH;
  const area = `${path} L${x(times[times.length - 1]).toFixed(1)},${baseline} L${x(times[0]).toFixed(1)},${baseline} Z`;

  const gridLines = [0, 0.25, 0.5, 0.75, 1].map((f) => ceiling * f);

  return (
    <div className="rounded-lg border border-line bg-surface p-4">
      <div className="flex items-baseline justify-between gap-3">
        <h3 className="text-sm font-semibold">Latency history</h3>
        <span className="text-xs text-muted">{points.length} samples</span>
      </div>

      <svg
        viewBox={`0 0 ${W} ${H}`}
        className="mt-3 h-auto w-full"
        role="img"
        aria-label={`Latency over time, ${points.length} samples, minimum ${formatMs(Math.min(...points.map((p) => p.ms as number)))}, maximum ${formatMs(maxMs)}`}
      >
        {gridLines.map((v) => (
          <g key={v}>
            <line
              x1={PAD_L}
              x2={W - PAD_R}
              y1={y(v)}
              y2={y(v)}
              stroke="currentColor"
              strokeOpacity={v === 0 ? "0.25" : "0.1"}
              strokeWidth="1"
            />
            <text
              x={PAD_L - 6}
              y={y(v) + 3}
              textAnchor="end"
              fontSize="10"
              fill="currentColor"
              opacity="0.55"
            >
              {v >= 1000 ? `${(v / 1000).toFixed(1)}s` : `${Math.round(v)}ms`}
            </text>
          </g>
        ))}

        <path d={area} fill="currentColor" opacity="0.06" />
        <path d={path} fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinejoin="round" />

        {points.map((p, i) => (
          <circle
            key={p.at}
            cx={x(times[i])}
            cy={y(p.ms as number)}
            r={p.ok ? 2.5 : 3.5}
            fill={p.ok ? "currentColor" : "#d14343"}
            opacity={p.ok ? 0.75 : 1}
          >
            <title>
              {`${new Date(p.at).toLocaleString("en-US")} — ${p.ok ? "up" : "failed"} ${p.status ?? ""} ${formatMs(p.ms)}`}
            </title>
          </circle>
        ))}
      </svg>

      <div className="mt-2 flex items-center justify-between text-[11px] text-muted">
        <span>{relativeTime(points[0].at)}</span>
        <span>{relativeTime(points[points.length - 1].at)}</span>
      </div>

      <p className="mt-2 text-[11px] text-muted">
        Timeouts and blocked requests are excluded: we never learned their latency, so plotting them
        as slow would be inventing data. Red dots are checks that returned an error.
      </p>
    </div>
  );
}

/** Round up to a readable axis maximum: 250, 500, 1000, 2000... */
function niceCeiling(max: number): number {
  if (max <= 0) return 1;
  const magnitude = Math.pow(10, Math.floor(Math.log10(max)));
  for (const step of [1, 1.5, 2, 2.5, 3, 4, 5, 7.5, 10]) {
    const candidate = step * magnitude;
    if (candidate >= max) return candidate;
  }
  return 10 * magnitude;
}
