import type { Metadata } from "next";
import { notFound } from "next/navigation";
import Link from "next/link";
import { ApiCard, ApiRow } from "@/components/api-card";
import { getApisByCategory, getCategory, getCategories } from "@/lib/catalog";

interface Params {
  params: Promise<{ slug: string }>;
}

export async function generateStaticParams() {
  return getCategories().map((c) => ({ slug: c.slug }));
}

export async function generateMetadata({ params }: Params): Promise<Metadata> {
  const { slug } = await params;
  const category = getCategory(slug);
  if (!category) return { title: "Category not found" };

  const count = getApisByCategory(slug).length;
  return {
    title: `${category.name} APIs (${count})`,
    description: `${count} public ${category.name.toLowerCase()} APIs with auth type, CORS support and documentation links. Browse the open APILens catalog.`,
    alternates: { canonical: `/apis/category/${slug}` },
    openGraph: {
      title: `${category.name} APIs`,
      description: `${count} public ${category.name.toLowerCase()} APIs in the APILens catalog.`,
      url: `/apis/category/${slug}`,
    },
  };
}

export default async function CategoryPage({ params }: Params) {
  const { slug } = await params;
  const category = getCategory(slug);
  if (!category) notFound();

  const apis = getApisByCategory(slug);
  const noAuth = apis.filter((a) => a.auth === "none");

  return (
    <div className="container-page py-10">
      <nav aria-label="Breadcrumb" className="text-xs text-muted">
        <Link href="/" className="hover:text-ink">
          Home
        </Link>
        <span className="mx-1.5">/</span>
        <Link href="/categories" className="hover:text-ink">
          Categories
        </Link>
        <span className="mx-1.5">/</span>
        <span className="text-ink">{category.name}</span>
      </nav>

      <header className="mt-4 max-w-3xl">
        <h1 className="text-3xl font-semibold tracking-tight">{category.name} APIs</h1>
        <p className="mt-2 text-muted">
          {apis.length} public APIs in this category.{" "}
          {noAuth.length > 0 && `${noAuth.length} need no authentication at all.`}
        </p>
      </header>

      <div className="mt-8 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        {apis.slice(0, 9).map((api) => (
          <ApiCard key={api.slug} api={api} />
        ))}
      </div>

      {apis.length > 9 && (
        <section className="mt-12">
          <h2 className="text-sm font-semibold uppercase tracking-wider text-muted">
            All {apis.length} entries
          </h2>
          <div className="mt-2">
            {apis.slice(9).map((api) => (
              <ApiRow key={api.slug} api={api} />
            ))}
          </div>
        </section>
      )}

      <nav className="mt-14 border-t border-line pt-6">
        <h2 className="text-sm font-semibold">Related categories</h2>
        <div className="mt-3 flex flex-wrap gap-2">
          {getCategories()
            .filter((c) => c.slug !== slug)
            .slice(0, 8)
            .map((c) => (
              <Link
                key={c.slug}
                href={`/apis/category/${c.slug}`}
                className="focus-ring rounded-md border border-line px-2.5 py-1 text-xs text-muted hover:border-brand hover:text-ink"
              >
                {c.name}
              </Link>
            ))}
        </div>
      </nav>
    </div>
  );
}
