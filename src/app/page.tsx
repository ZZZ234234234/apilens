import Link from "next/link";
import { ApiCard } from "@/components/api-card";
import { getAllApis, getCategories, getFeaturedApis, getFreeApis } from "@/lib/catalog";
import { formatNumber } from "@/lib/format";
import { site } from "@/lib/site";

export default function HomePage() {
  const apis = getAllApis();
  const categories = getCategories();
  const featured = getFeaturedApis(6);
  const free = getFreeApis().length;
  const noAuth = apis.filter((a) => a.auth === "none").length;

  return (
    <>
      <section className="border-b border-line bg-surface">
        <div className="container-page py-16 sm:py-24">
          <p className="text-xs font-semibold uppercase tracking-[0.14em] text-brand">
            Open dataset · MIT licensed
          </p>
          <h1 className="mt-4 max-w-3xl text-balance text-4xl font-semibold leading-[1.1] tracking-tight sm:text-5xl">
            An API directory that measures instead of guessing.
          </h1>
          <p className="mt-5 max-w-2xl text-pretty text-lg leading-relaxed text-muted">
            {formatNumber(apis.length)} public APIs across {categories.length} categories, with
            specs you can filter and availability we actually check. Self-host it, fork the data,
            or query the JSON API.
          </p>

          <form action="/search" className="mt-8 flex max-w-xl gap-2">
            <label htmlFor="home-search" className="sr-only">
              Search APIs
            </label>
            <input
              id="home-search"
              name="q"
              type="search"
              placeholder="weather, payments, geocoding…"
              className="focus-ring w-full rounded-lg border border-line bg-canvas px-4 py-2.5 text-sm placeholder:text-muted/70"
            />
            <button
              type="submit"
              className="focus-ring rounded-lg bg-ink px-4 py-2.5 text-sm font-medium text-canvas transition-opacity hover:opacity-85"
            >
              Search
            </button>
          </form>

          <dl className="mt-10 flex flex-wrap gap-x-10 gap-y-4 text-sm">
            <Stat label="APIs" value={formatNumber(apis.length)} />
            <Stat label="Categories" value={String(categories.length)} />
            <Stat label="Free to use" value={formatNumber(free)} />
            <Stat label="No auth needed" value={formatNumber(noAuth)} />
          </dl>
        </div>
      </section>

      <section className="container-page py-14">
        <div className="flex items-end justify-between gap-4">
          <div>
            <h2 className="text-xl font-semibold tracking-tight">Start here</h2>
            <p className="mt-1 text-sm text-muted">Entries with documented endpoints and a known auth story.</p>
          </div>
          <Link href="/apis" className="focus-ring text-sm text-brand hover:underline">
            All APIs →
          </Link>
        </div>

        <div className="mt-6 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {featured.map((api) => (
            <ApiCard key={api.slug} api={api} />
          ))}
        </div>
      </section>

      <section className="border-y border-line bg-surface">
        <div className="container-page py-14">
          <div className="flex items-end justify-between gap-4">
            <div>
              <h2 className="text-xl font-semibold tracking-tight">Browse by category</h2>
              <p className="mt-1 text-sm text-muted">The largest categories in the catalog.</p>
            </div>
            <Link href="/categories" className="focus-ring text-sm text-brand hover:underline">
              All categories →
            </Link>
          </div>

          <div className="mt-6 grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-4">
            {categories.slice(0, 16).map((cat) => (
              <Link
                key={cat.slug}
                href={`/apis/category/${cat.slug}`}
                className="card focus-ring group flex items-baseline justify-between gap-2 px-3.5 py-3 transition-colors hover:border-brand/50"
              >
                <span className="truncate text-sm font-medium">{cat.name}</span>
                <span className="shrink-0 text-xs tabular-nums text-muted">{cat.count}</span>
              </Link>
            ))}
          </div>
        </div>
      </section>

      <section className="container-page py-14">
        <div className="grid gap-8 lg:grid-cols-2">
          <div className="card p-6">
            <h2 className="text-lg font-semibold tracking-tight">Fork the dataset</h2>
            <p className="mt-2 text-sm leading-relaxed text-muted">
              Every entry is a reviewable JSON file in the repo. Download the whole catalog, or
              subscribe to the JSON API from your own tooling.
            </p>
            <pre className="scroll-thin mt-4 overflow-x-auto rounded-lg border border-line bg-canvas p-3 text-xs">
              <code>{`curl ${site.url}/api/v1/apis?category=weather`}</code>
            </pre>
            <Link href="/data" className="focus-ring mt-4 inline-block text-sm text-brand hover:underline">
              Data formats &amp; schema →
            </Link>
          </div>

          <div className="card p-6">
            <h2 className="text-lg font-semibold tracking-tight">Contributions welcome</h2>
            <p className="mt-2 text-sm leading-relaxed text-muted">
              Found a dead endpoint, a wrong auth type, or a missing API? One file, one pull
              request. No database migrations, no admin panel.
            </p>
            <Link href="/contribute" className="focus-ring mt-4 inline-block text-sm text-brand hover:underline">
              How to contribute →
            </Link>
          </div>
        </div>
      </section>
    </>
  );
}

function Stat({ label, value }: { label: string; value: string }) {
  return (
    <div>
      <dt className="text-xs uppercase tracking-wider text-muted">{label}</dt>
      <dd className="mt-1 text-2xl font-semibold tabular-nums tracking-tight">{value}</dd>
    </div>
  );
}
