import Link from "next/link";

export default function NotFound() {
  return (
    <div className="container-page flex min-h-[50vh] flex-col items-start justify-center py-20">
      <p className="font-mono text-sm text-muted">404</p>
      <h1 className="mt-2 text-3xl font-semibold tracking-tight">Entry not found</h1>
      <p className="mt-2 max-w-md text-muted">
        The slug you requested is not in the catalog. It may have been removed as a dead link, or
        never added.
      </p>
      <div className="mt-6 flex gap-3">
        <Link
          href="/apis"
          className="focus-ring rounded-lg bg-ink px-4 py-2 text-sm font-medium text-canvas"
        >
          Browse all APIs
        </Link>
        <Link
          href="/search"
          className="focus-ring rounded-lg border border-line px-4 py-2 text-sm"
        >
          Search
        </Link>
      </div>
    </div>
  );
}
