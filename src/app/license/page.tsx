import type { Metadata } from "next";
import { site } from "@/lib/site";

export const metadata: Metadata = {
  title: "License",
  description:
    "APILens is MIT licensed. Use it, modify it, ship it, sell it — just keep the copyright notice.",
  alternates: { canonical: "/license" },
};

export default function LicensePage() {
  return (
    <div className="container-page py-10">
      <div className="max-w-3xl">
        <h1 className="text-3xl font-semibold tracking-tight">License</h1>

        <p className="mt-3 rounded-lg border border-ok/40 bg-ok/8 px-4 py-3 text-sm">
          <strong className="font-semibold">MIT.</strong> Use it, modify it, ship it, sell it. The
          only condition is that you keep the copyright notice.
        </p>

        <h2 className="mt-10 text-lg font-semibold tracking-tight">What that means</h2>
        <ul className="mt-3 space-y-2 text-sm text-muted">
          <li>• Run it locally or deploy it wherever you like.</li>
          <li>• Copy, modify and build on it.</li>
          <li>• Use it commercially, including in a paid product or client work.</li>
          <li>• Sell it or charge for support, if you can find someone to pay.</li>
          <li>• Distribute your modified version under your own terms.</li>
        </ul>

        <h2 className="mt-8 text-lg font-semibold tracking-tight">The one condition</h2>
        <p className="mt-2 text-sm leading-relaxed text-muted">
          Keep the copyright notice and the permission notice in any copy or substantial portion
          you distribute. That is the whole of it.
        </p>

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
          community list, which is also MIT licensed. The provenance is recorded in{" "}
          <a
            href={`${site.repo}/blob/main/THIRD-PARTY-NOTICES.md`}
            target="_blank"
            rel="noopener noreferrer"
            className="text-brand hover:underline"
          >
            THIRD-PARTY-NOTICES.md
          </a>
          . Because both are MIT, there is no licensing conflict to work around.
        </p>

        <h2 className="mt-8 text-lg font-semibold tracking-tight">How accurate is it</h2>
        <p className="mt-2 text-sm leading-relaxed text-muted">
          The licence grants rights to the software; it says nothing about the accuracy of the
          data. No guarantee is made about completeness or freshness. A field marked{" "}
          <code className="rounded bg-surface px-1 font-mono text-xs">unknown</code> is unverified —
          it does not mean the feature is missing. Availability and CORS figures come from a single
          network vantage point, so they describe what that vantage point observed, not a
          service&apos;s global state. Check the official documentation before relying on anything
          here.
        </p>

        <h2 className="mt-8 text-lg font-semibold tracking-tight">Trademarks</h2>
        <p className="mt-2 text-sm leading-relaxed text-muted">
          All API names, trademarks and copyrights belong to their respective owners. This site is
          an index. It has no affiliation with, or endorsement by, any vendor listed.
        </p>

        <h2 className="mt-8 text-lg font-semibold tracking-tight">Full text</h2>
        <p className="mt-2 text-sm text-muted">
          The complete MIT license is in{" "}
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
