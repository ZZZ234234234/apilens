import type { Metadata } from "next";
import Link from "next/link";
import { getAllApis } from "@/lib/catalog";

export const metadata: Metadata = {
  title: "Free APIs",
  description: "Public APIs with a free tier or no cost at all, in the open APILens catalog.",
  alternates: { canonical: "/free" },
};

export default function FreePage() {
  const free = getAllApis().filter(
    (a) => a.pricing.model === "free" || a.pricing.freeTier === true,
  );
  const noAuth = getAllApis().filter((a) => a.auth === "none");

  return (
    <div className="container-page py-10">
      <h1 className="text-3xl font-semibold tracking-tight">Free APIs</h1>
      <p className="mt-2 max-w-2xl text-muted">
        Entries whose pricing is recorded as free, plus everything that needs no key at all.
        Pricing changes; always confirm on the vendor&apos;s page.
      </p>

      <section className="mt-8">
        <h2 className="text-sm font-semibold uppercase tracking-wider text-muted">
          Free tier or free to use ({free.length})
        </h2>
        {free.length === 0 ? (
          <p className="mt-3 text-sm text-muted">
            No entries have verified pricing yet. The importer leaves pricing as{" "}
            <code className="rounded bg-canvas px-1 font-mono text-xs">unknown</code> until a
            contributor confirms it.
          </p>
        ) : (
          <ul className="mt-3 grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
            {free.slice(0, 60).map((api) => (
              <li key={api.slug} className="card px-4 py-3">
                <Link href={`/apis/${api.slug}`} className="text-sm font-medium hover:text-brand">
                  {api.name}
                </Link>
                <p className="mt-1 line-clamp-2 text-xs text-muted">{api.description}</p>
              </li>
            ))}
          </ul>
        )}
      </section>

      <section className="mt-12">
        <h2 className="text-sm font-semibold uppercase tracking-wider text-muted">
          No authentication required ({noAuth.length})
        </h2>
        <ul className="mt-3 grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
          {noAuth.slice(0, 60).map((api) => (
            <li key={api.slug} className="card px-4 py-3">
              <Link href={`/apis/${api.slug}`} className="text-sm font-medium hover:text-brand">
                {api.name}
              </Link>
              <p className="mt-1 line-clamp-2 text-xs text-muted">{api.description}</p>
            </li>
          ))}
        </ul>
        {noAuth.length > 60 && (
          <p className="mt-4 text-sm text-muted">
            Showing 60 of {noAuth.length}. Use the{" "}
            <Link href="/search" className="text-brand hover:underline">
              search
            </Link>{" "}
            to filter further.
          </p>
        )}
      </section>
    </div>
  );
}
