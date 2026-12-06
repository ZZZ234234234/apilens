import Link from "next/link";
import { site, nav } from "@/lib/site";
import { getAllApis, getCategories } from "@/lib/catalog";

export function Header() {
  const total = getAllApis().length;
  const cats = getCategories().length;

  return (
    <header className="sticky top-0 z-40 border-b border-line bg-canvas/85 backdrop-blur">
      <div className="container-page flex h-14 items-center gap-6">
        <Link href="/" className="flex items-center gap-2 font-semibold tracking-tight">
          <LogoMark />
          <span>{site.name}</span>
        </Link>

        <nav aria-label="Main" className="hidden items-center gap-1 md:flex">
          {nav.map((item) => (
            <Link
              key={item.href}
              href={item.href}
              className="focus-ring rounded-md px-3 py-1.5 text-sm text-muted transition-colors hover:bg-brand-soft hover:text-ink"
            >
              {item.label}
            </Link>
          ))}
        </nav>

        <div className="ml-auto flex items-center gap-3">
          <span className="hidden text-xs text-muted sm:inline">
            {total.toLocaleString("en-US")} APIs · {cats} categories
          </span>
          <Link
            href="/search"
            className="focus-ring rounded-md border border-line px-2.5 py-1.5 text-xs text-muted transition-colors hover:border-brand hover:text-ink"
          >
            Search ⌘K
          </Link>
        </div>
      </div>
    </header>
  );
}

function LogoMark() {
  return (
    <svg width="22" height="22" viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <rect x="2.5" y="2.5" width="19" height="19" rx="5" stroke="currentColor" strokeWidth="1.6" opacity="0.35" />
      <circle cx="12" cy="12" r="4.2" stroke="currentColor" strokeWidth="1.6" />
      <circle cx="12" cy="12" r="1.4" fill="currentColor" />
    </svg>
  );
}
