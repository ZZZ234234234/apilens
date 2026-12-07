import type { Metadata } from "next";
import { site } from "@/lib/site";

export const metadata: Metadata = {
  title: "License and usage terms",
  description:
    "APILens is provided for study and technical exchange only. Commercial use is not permitted. Includes data sourcing and accuracy notes.",
  alternates: { canonical: "/license" },
};

export default function LicensePage() {
  return (
    <div className="container-page py-10">
      <div className="max-w-3xl">
        <h1 className="text-3xl font-semibold tracking-tight">License and usage terms</h1>
        <p className="mt-3 rounded-lg border border-warn/40 bg-warn/8 px-4 py-3 text-sm">
          <strong className="font-semibold">This project is for study and technical exchange
          only.</strong>{" "}
          Commercial use is not permitted. If you want to use it commercially, ask for written
          permission first.
        </p>

        <h2 className="mt-10 text-lg font-semibold tracking-tight">What you may do</h2>
        <ul className="mt-3 space-y-2 text-sm text-muted">
          <li>• Run it locally, or deploy it to your own device or server.</li>
          <li>• Read, copy and modify the source, and build derivative works.</li>
          <li>• Share the original or your modified version with others.</li>
        </ul>

        <h2 className="mt-8 text-lg font-semibold tracking-tight">What you may not do</h2>
        <ul className="mt-3 space-y-2 text-sm text-muted">
          <li>• Use it as part of a paid product or paid service.</li>
          <li>• Use it to promote or sell goods or services.</li>
          <li>• Deliver it as part of client work or a paid engagement.</li>
          <li>• Sell, resell or rent it, or charge for support of it.</li>
          <li>• Remove the license text or the upstream attribution.</li>
        </ul>

        <h2 className="mt-8 text-lg font-semibold tracking-tight">Where the data comes from</h2>
        <p className="mt-2 text-sm leading-relaxed text-muted">
          The initial catalog was seeded from the{" "}
          <a
            href="https://github.com/public-apis/public-apis"
            target="_blank"
            rel="noopener noreferrer"
            className="text-brand hover:underline"
          >
            public-apis
          </a>{" "}
          community list, which is MIT licensed. Those upstream fields stay under MIT and that
          attribution must always be kept — see{" "}
          <a
            href={`${site.repo}/blob/main/THIRD-PARTY-NOTICES.md`}
            target="_blank"
            rel="noopener noreferrer"
            className="text-brand hover:underline"
          >
            THIRD-PARTY-NOTICES.md
          </a>
          . Everything this project added — rewritten descriptions, derived base URLs, measured
          availability and CORS values, endpoint lists — falls under the non-commercial terms
          above.
        </p>

        <h2 className="mt-8 text-lg font-semibold tracking-tight">How accurate is it</h2>
        <p className="mt-2 text-sm leading-relaxed text-muted">
          No guarantee is made about accuracy, completeness or freshness. A field marked{" "}
          <code className="rounded bg-surface px-1 font-mono text-xs">unknown</code> is unverified —
          it does not mean the feature is missing. Availability and CORS figures come from a single
          network vantage point, so they describe what that vantage point observed, not a service&apos;s
          global state. Check the official documentation before relying on anything here.
        </p>

        <h2 className="mt-8 text-lg font-semibold tracking-tight">Trademarks</h2>
        <p className="mt-2 text-sm leading-relaxed text-muted">
          All API names, trademarks and copyrights belong to their respective owners. This site is
          an index. It has no affiliation with, or endorsement by, any vendor listed.
        </p>

        <h2 className="mt-8 text-lg font-semibold tracking-tight">Full text</h2>
        <p className="mt-2 text-sm text-muted">
          The complete license, in English and Chinese, is in{" "}
          <a
            href={`${site.repo}/blob/main/LICENSE`}
            target="_blank"
            rel="noopener noreferrer"
            className="text-brand hover:underline"
          >
            LICENSE
          </a>
          .
        </p>
      </div>
    </div>
  );
}
