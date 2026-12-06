import type { Metadata } from "next";
import Link from "next/link";
import { ApiRow } from "@/components/api-card";
import { searchApis } from "@/lib/catalog";

export const metadata: Metadata = {
  title: "Search the API catalog",
  description: "Find a public API by name, description, category or tag.",
  alternates: { canonical: "/search" },
  robots: { index: false, follow: true },
};

interface Props {
  searchParams: Promise<{ q?: string }>;
}

export default async function SearchPage({ searchParams }: Props) {
  const { q = "" } = await searchParams;
  const results = q ? searchApis(q, 100) : [];

  return (
    <div className="container-page py-10">
      <h1 className="text-3xl font-semibold tracking-tight">Search</h1>

      <form action="/search" className="mt-5 flex max-w-xl gap-2">
        <label htmlFor="q" className="sr-only">
          Search APIs
        </label>
        <input
          id="q"
          name="q"
          type="search"
          defaultValue={q}
          autoFocus
          placeholder="weather, stripe, geocoding…"
          className="focus-ring w-full rounded-lg border border-line bg-surface px-4 py-2.5 text-sm placeholder:text-muted/70"
        />
        <button
          type="submit"
          className="focus-ring rounded-lg bg-ink px-4 py-2.5 text-sm font-medium text-canvas transition-opacity hover:opacity-85"
        >
          Search
        </button>
      </form>

      {q ? (
        <section className="mt-8">
          <p className="text-sm text-muted">
            {results.length === 0
              ? `No matches for “${q}”.`
              : `${results.length} result${results.length === 1 ? "" : "s"} for “${q}”`}
          </p>
          <div className="mt-2">
            {results.map((api) => (
              <ApiRow key={api.slug} api={api} />
            ))}
          </div>
          {results.length === 0 && (
            <div className="card mt-4 p-6 text-sm text-muted">
              <p>
                Nothing matched. The catalog may still be missing it —{" "}
                <Link href="/contribute" className="text-brand hover:underline">
                  adding an entry
                </Link>{" "}
                is a one-file change.
              </p>
            </div>
          )}
        </section>
      ) : (
        <div className="mt-8 max-w-2xl text-sm text-muted">
          <p>Search matches names, descriptions, categories and tags.</p>
          <div className="mt-4 flex flex-wrap gap-2">
            {["weather", "payments", "geocoding", "blockchain", "machine learning", "news"].map(
              (term) => (
                <Link
                  key={term}
                  href={`/search?q=${encodeURIComponent(term)}`}
                  className="focus-ring rounded-md border border-line px-2.5 py-1 text-xs hover:border-brand hover:text-ink"
                >
                  {term}
                </Link>
              ),
            )}
          </div>
        </div>
      )}
    </div>
  );
}
