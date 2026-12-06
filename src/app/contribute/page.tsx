import type { Metadata } from "next";
import { site } from "@/lib/site";

export const metadata: Metadata = {
  title: "Contribute",
  description: "How to add or fix an entry in the APILens catalog. One JSON file per pull request.",
  alternates: { canonical: "/contribute" },
};

export default function ContributePage() {
  return (
    <div className="container-page py-10">
      <div className="max-w-2xl">
        <h1 className="text-3xl font-semibold tracking-tight">Contribute</h1>
        <p className="mt-2 text-muted">
          The catalog is one JSON file per entry. There is no admin panel and no database
          migration — a pull request is the whole workflow.
        </p>

        <h2 className="mt-10 text-lg font-semibold tracking-tight">Add an API</h2>
        <ol className="mt-3 space-y-3 text-sm text-muted">
          <li>
            <span className="font-medium text-ink">1.</span> Fork{" "}
            <a href={site.repo} className="text-brand hover:underline">
              the repository
            </a>{" "}
            and create a branch.
          </li>
          <li>
            <span className="font-medium text-ink">2.</span> Add{" "}
            <code className="rounded bg-surface px-1 font-mono text-xs">data/apis/&lt;slug&gt;.json</code>{" "}
            using the schema below. The slug must match the filename.
          </li>
          <li>
            <span className="font-medium text-ink">3.</span> If it belongs to a new category, add
            it to <code className="rounded bg-surface px-1 font-mono text-xs">data/categories.json</code>.
          </li>
          <li>
            <span className="font-medium text-ink">4.</span> Run{" "}
            <code className="rounded bg-surface px-1 font-mono text-xs">pnpm typecheck</code> and{" "}
            <code className="rounded bg-surface px-1 font-mono text-xs">pnpm build</code>.
          </li>
          <li>
            <span className="font-medium text-ink">5.</span> Open the pull request. CI validates
            the JSON and checks that the docs URL responds.
          </li>
        </ol>

        <h2 className="mt-10 text-lg font-semibold tracking-tight">Required fields</h2>
        <pre className="scroll-thin mt-3 overflow-x-auto rounded-lg border border-line bg-surface p-4 text-xs leading-relaxed">
          <code>{`{
  "name": "Example API",
  "slug": "example-api",
  "category": "development",
  "description": "One sentence about what it does.",
  "docsUrl": "https://example.com/docs",
  "auth": "none",          // none | apikey | oauth
  "https": true,
  "cors": "unknown",       // yes | no | unknown
  "pricing": { "model": "unknown", "freeTier": null, "notes": null }
}`}</code>
        </pre>

        <h2 className="mt-10 text-lg font-semibold tracking-tight">Rules</h2>
        <ul className="mt-3 space-y-2 text-sm text-muted">
          <li>• Link the official documentation, not a blog post or an affiliate page.</li>
          <li>• Do not guess. If you cannot confirm CORS, use <code className="rounded bg-surface px-1 font-mono text-xs">unknown</code>.</li>
          <li>• One entry per pull request keeps review fast.</li>
          <li>• Dead entries are removed, not hidden. We would rather have 2,000 live links than 3,000 stale ones.</li>
        </ul>

        <h2 className="mt-10 text-lg font-semibold tracking-tight">Fix something instead</h2>
        <p className="mt-2 text-sm text-muted">
          The most useful contributions are corrections: a wrong auth type, a new category, a docs
          URL that moved. Those are one-line diffs and usually merge the same day.
        </p>
      </div>
    </div>
  );
}
