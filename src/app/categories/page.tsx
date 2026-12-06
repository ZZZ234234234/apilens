import type { Metadata } from "next";
import Link from "next/link";
import { getCategories } from "@/lib/catalog";

export const metadata: Metadata = {
  title: "API categories",
  description: "Browse the APILens catalog by category: weather, finance, geocoding, payments, AI and more.",
  alternates: { canonical: "/categories" },
};

export default function CategoriesPage() {
  const categories = getCategories();
  const total = categories.reduce((sum, c) => sum + c.count, 0);

  return (
    <div className="container-page py-10">
      <h1 className="text-3xl font-semibold tracking-tight">Categories</h1>
      <p className="mt-2 text-muted">
        {categories.length} categories, {total.toLocaleString("en-US")} entries.
      </p>

      <div className="mt-8 grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
        {categories.map((cat) => (
          <Link
            key={cat.slug}
            href={`/apis/category/${cat.slug}`}
            className="card focus-ring group flex items-center justify-between gap-3 px-4 py-3 transition-colors hover:border-brand/50"
          >
            <span className="text-sm font-medium">{cat.name}</span>
            <span className="rounded-full bg-line/50 px-2 py-0.5 text-xs tabular-nums text-muted group-hover:bg-brand-soft group-hover:text-brand">
              {cat.count}
            </span>
          </Link>
        ))}
      </div>
    </div>
  );
}
