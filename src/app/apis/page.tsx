import type { Metadata } from "next";
import Link from "next/link";
import { ApiRow } from "@/components/api-card";
import { getAllApis, getCategories } from "@/lib/catalog";
import { formatNumber } from "@/lib/format";

export const metadata: Metadata = {
  title: "Browse all public APIs",
  description:
    "The full APILens catalog of public APIs. Browse alphabetically or jump to a category.",
  alternates: { canonical: "/apis" },
};

const PAGE_SIZE = 100;

interface Props {
  searchParams: Promise<{ page?: string }>;
}

export default async function ApisIndexPage({ searchParams }: Props) {
  const { page: pageParam } = await searchParams;
  const apis = getAllApis();
  const categories = getCategories();

  const totalPages = Math.max(1, Math.ceil(apis.length / PAGE_SIZE));
  const page = Math.min(Math.max(Number(pageParam ?? 1) || 1, 1), totalPages);
  const start = (page - 1) * PAGE_SIZE;
  const slice = apis.slice(start, start + PAGE_SIZE);

  return (
    <div className="container-page py-10">
      <h1 className="text-3xl font-semibold tracking-tight">Browse APIs</h1>
      <p className="mt-2 max-w-2xl text-muted">
        {formatNumber(apis.length)} entries across {categories.length} categories. Every entry
        links to the official docs — we do not proxy or wrap third-party APIs.
      </p>

      <nav aria-label="Categories" className="mt-5 flex flex-wrap gap-1.5">
        {categories.slice(0, 12).map((cat) => (
          <Link
            key={cat.slug}
            href={`/apis/category/${cat.slug}`}
            className="focus-ring rounded-md border border-line px-2.5 py-1 text-xs text-muted hover:border-brand hover:text-ink"
          >
            {cat.name}
          </Link>
        ))}
        <Link
          href="/categories"
          className="focus-ring rounded-md px-2.5 py-1 text-xs text-brand hover:underline"
        >
          All {categories.length} →
        </Link>
      </nav>

      <div className="mt-6 flex items-baseline justify-between gap-4 border-b border-line pb-3">
        <h2 className="text-sm font-semibold text-muted">
          {formatNumber(start + 1)}–{formatNumber(Math.min(start + PAGE_SIZE, apis.length))} of{" "}
          {formatNumber(apis.length)}
        </h2>
        <span className="text-xs text-muted">
          Page {page} / {totalPages}
        </span>
      </div>

      {/* Rendered in chunks: sending 2.5k rows in one document makes the page
          multi-megabyte, which hurts LCP and crawlers alike. */}
      <div>
        {slice.map((api) => (
          <ApiRow key={api.slug} api={api} />
        ))}
      </div>

      <Pagination page={page} totalPages={totalPages} />
    </div>
  );
}

function Pagination({ page, totalPages }: { page: number; totalPages: number }) {
  if (totalPages <= 1) return null;

  const window = 2;
  const from = Math.max(1, page - window);
  const to = Math.min(totalPages, page + window);

  const pages: number[] = [];
  for (let i = from; i <= to; i++) pages.push(i);

  return (
    <nav aria-label="Pagination" className="mt-8 flex items-center justify-center gap-1">
      {page > 1 && (
        <Link
          href={`/apis?page=${page - 1}`}
          rel="prev"
          className="focus-ring rounded-md border border-line px-3 py-1.5 text-sm hover:border-brand"
        >
          Previous
        </Link>
      )}
      {from > 1 && (
        <>
          <Link href="/apis?page=1" className="focus-ring rounded-md px-2.5 py-1.5 text-sm text-muted hover:text-ink">
            1
          </Link>
          {from > 2 && <span className="px-1 text-muted">…</span>}
        </>
      )}
      {pages.map((p) => (
        <Link
          key={p}
          href={`/apis?page=${p}`}
          aria-current={p === page ? "page" : undefined}
          className={`focus-ring rounded-md px-2.5 py-1.5 text-sm tabular-nums ${
            p === page ? "bg-ink text-canvas" : "text-muted hover:text-ink"
          }`}
        >
          {p}
        </Link>
      ))}
      {to < totalPages && (
        <>
          {to < totalPages - 1 && <span className="px-1 text-muted">…</span>}
          <Link
            href={`/apis?page=${totalPages}`}
            className="focus-ring rounded-md px-2.5 py-1.5 text-sm text-muted hover:text-ink"
          >
            {totalPages}
          </Link>
        </>
      )}
      {page < totalPages && (
        <Link
          href={`/apis?page=${page + 1}`}
          rel="next"
          className="focus-ring rounded-md border border-line px-3 py-1.5 text-sm hover:border-brand"
        >
          Next
        </Link>
      )}
    </nav>
  );
}
