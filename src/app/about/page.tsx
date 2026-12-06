import type { Metadata } from "next";
import { site } from "@/lib/site";
import { getAllApis, getCategories } from "@/lib/catalog";
import { TrustLegend } from "@/components/trust-badge";

export const metadata: Metadata = {
  title: "About",
  description: "Why APILens exists, how the data is collected, and what it deliberately does not do.",
  alternates: { canonical: "/about" },
};

export default function AboutPage() {
  const total = getAllApis().length;
  const categories = getCategories().length;

  return (
    <div className="container-page py-10">
      <div className="max-w-2xl">
        <h1 className="text-3xl font-semibold tracking-tight">About {site.name}</h1>

        <div className="mt-6 space-y-4 text-pretty leading-relaxed text-muted">
          <p>
            Most API directories are link farms. They list hundreds of entries, the links rot, the
            auth column is wrong, and nobody notices because nobody measures anything.
          </p>
          <p>
            {site.name} is an attempt at the opposite: a small, open catalog of {total} public APIs
            across {categories} categories, where every field is either sourced from upstream,
            contributed by a human, or measured by our own probe worker. When we do not know
            something, the field says <code className="rounded bg-surface px-1 font-mono text-xs">unknown</code>{" "}
            instead of guessing.
          </p>
        </div>

        <h2 className="mt-10 text-lg font-semibold tracking-tight">What we measure</h2>
        <p className="mt-2 leading-relaxed text-muted">
          A daily GET to each entry&apos;s documentation URL, with a ten second timeout. We record
          status code and time-to-first-byte, then roll that up into 7-day and 30-day uptime plus
          p50 and p95 latency. We never probe endpoints that need credentials, and we send an
          identifying User-Agent so operators can contact us.
        </p>

        <h2 className="mt-10 text-lg font-semibold tracking-tight">How much to trust each field</h2>
        <p className="mt-2 leading-relaxed text-muted">
          Not every field is equally reliable, so every value is labelled with where it came from.
          A measured field has a timestamp and raw evidence behind it; an imported field is a claim
          nobody has checked.
        </p>
        <div className="mt-4">
          <TrustLegend />
        </div>
        <p className="mt-4 leading-relaxed text-muted">
          Fields measured more than 45 days ago, and curated fields older than a year, are marked
          as stale in the interface. We would rather show an old timestamp than pretend a value is
          current.
        </p>

        <h2 className="mt-10 text-lg font-semibold tracking-tight">Dead links</h2>
        <p className="mt-2 leading-relaxed text-muted">
          If an entry fails three consecutive checks with a conclusive result — a real HTTP error
          or a domain that no longer resolves — it is marked dead and stops appearing as a live
          option. Timeouts are not counted, because a timeout on our network says nothing about the
          service. A dead entry keeps its page so existing links keep working, but it carries a
          warning banner.
        </p>

        <h2 className="mt-10 text-lg font-semibold tracking-tight">
          How CORS is measured, and where it stops
        </h2>
        <p className="mt-2 leading-relaxed text-muted">
          CORS is the field most often wrong in API directories and the cheapest to test, so we
          test it: an <code className="rounded bg-surface px-1 font-mono text-xs">OPTIONS</code>{" "}
          preflight with an <code className="rounded bg-surface px-1 font-mono text-xs">Origin</code>{" "}
          header, reading <code className="rounded bg-surface px-1 font-mono text-xs">Access-Control-Allow-Origin</code>.
          Only entries with a known API base URL are measured — we never test a documentation page,
          because an HTML docs site almost never sends CORS headers and that would produce a false
          "no".
        </p>
        <p className="mt-3 leading-relaxed text-muted">
          The probe targets the API host root. That is a real measurement, but it is not the whole
          story: a CORS policy is set per route, so{" "}
          <code className="rounded bg-surface px-1 font-mono text-xs">/</code> can differ from the
          endpoint you care about. Treat a measured <em>yes</em> as strong evidence that the API
          supports browser calls, and a measured <em>no</em> as a prompt to check the specific
          endpoint.
        </p>
        <p className="mt-3 leading-relaxed text-muted">
          Of 2,541 entries, 127 currently have a known API base URL and can be measured at all. The
          rest say <code className="rounded bg-surface px-1 font-mono text-xs">unknown</code>,
          which is the honest answer when we have not tested anything.
        </p>

        <h2 className="mt-10 text-lg font-semibold tracking-tight">What this is not</h2>
        <ul className="mt-2 space-y-2 text-muted">
          <li>• Not a proxy. We do not forward your requests or hold your keys.</li>
          <li>• Not a marketplace. There is no paid placement in the catalog.</li>
          <li>• Not a ranking. Entries are sorted alphabetically, not by sponsorship.</li>
        </ul>

        <h2 className="mt-10 text-lg font-semibold tracking-tight">Built to be forked</h2>
        <p className="mt-2 leading-relaxed text-muted">
          The site is a Next.js app with no database. The catalog lives in the repository as one
          JSON file per entry, so deploying your own instance is a clone and a build. If you
          disagree with a field, a pull request is the whole contribution flow.
        </p>

        <h2 className="mt-10 text-lg font-semibold tracking-tight">Credits</h2>
        <p className="mt-2 leading-relaxed text-muted">
          The initial catalog was seeded from the{" "}
          <a
            href="https://github.com/public-apis/public-apis"
            className="text-brand hover:underline"
            target="_blank"
            rel="noopener noreferrer"
          >
            public-apis
          </a>{" "}
          community list, which has been maintained for years. Thank you to those contributors.
        </p>
      </div>
    </div>
  );
}
