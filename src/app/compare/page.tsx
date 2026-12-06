import type { Metadata } from "next";
import Link from "next/link";
import { getComparisonPairs, getCategory } from "@/lib/catalog";

export const metadata: Metadata = {
  title: "Compare APIs",
  description: "Side-by-side comparisons of public APIs in the same category: auth, CORS, pricing and documentation.",
  alternates: { canonical: "/compare" },
};

export default function CompareIndexPage() {
  const pairs = getComparisonPairs(4);

  return (
    <div className="container-page py-10">
      <h1 className="text-3xl font-semibold tracking-tight">Compare APIs</h1>
      <p className="mt-2 max-w-2xl text-muted">
        Comparisons are generated from the catalog, so they stay current as entries change. Pick a
        pair, or build your own from any two entries.
      </p>

      <form action="/compare" className="mt-5 flex max-w-2xl flex-col gap-2 sm:flex-row">
        <input
          name="a"
          placeholder="slug, e.g. openweathermap"
          aria-label="First API slug"
          className="focus-ring w-full rounded-lg border border-line bg-surface px-3 py-2 text-sm"
        />
        <input
          name="b"
          placeholder="slug, e.g. weatherapi"
          aria-label="Second API slug"
          className="focus-ring w-full rounded-lg border border-line bg-surface px-3 py-2 text-sm"
        />
        <button
          type="submit"
          className="focus-ring shrink-0 rounded-lg bg-ink px-4 py-2 text-sm font-medium text-canvas"
        >
          Compare
        </button>
      </form>

      <section className="mt-10">
        <h2 className="text-sm font-semibold uppercase tracking-wider text-muted">
          Generated comparisons
        </h2>
        <div className="mt-3 grid gap-2 sm:grid-cols-2">
          {pairs.map(([a, b]) => (
            <Link
              key={`${a.slug}-${b.slug}`}
              href={`/compare/${a.slug}-vs-${b.slug}`}
              className="card focus-ring flex items-center justify-between gap-3 px-4 py-3 text-sm transition-colors hover:border-brand/50"
            >
              <span className="truncate">
                <span className="font-medium">{a.name}</span>
                <span className="mx-2 text-muted">vs</span>
                <span className="font-medium">{b.name}</span>
              </span>
              <span className="shrink-0 text-xs text-muted">
                {getCategory(a.category)?.name ?? a.categoryName}
              </span>
            </Link>
          ))}
        </div>
      </section>
    </div>
  );
}
