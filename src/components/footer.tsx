import Link from "next/link";
import { site, nav } from "@/lib/site";

export function Footer() {
  return (
    <footer className="mt-20 border-t border-line bg-surface">
      <div className="container-page grid gap-10 py-12 sm:grid-cols-2 lg:grid-cols-4">
        <div>
          <div className="text-sm font-semibold">{site.name}</div>
          <p className="mt-2 max-w-xs text-sm text-muted">{site.tagline}</p>
          <p className="mt-4 text-xs text-muted">
            For study and technical exchange only. No commercial use.{" "}
            <Link href="/license" className="hover:text-ink hover:underline">
              License
            </Link>
          </p>
        </div>

        <div>
          <div className="text-xs font-semibold uppercase tracking-wider text-muted">Browse</div>
          <ul className="mt-3 space-y-2 text-sm">
            {nav.map((item) => (
              <li key={item.href}>
                <Link href={item.href} className="text-muted transition-colors hover:text-ink">
                  {item.label}
                </Link>
              </li>
            ))}
          </ul>
        </div>

        <div>
          <div className="text-xs font-semibold uppercase tracking-wider text-muted">Project</div>
          <ul className="mt-3 space-y-2 text-sm">
            <li>
              <Link href="/about" className="text-muted transition-colors hover:text-ink">
                About
              </Link>
            </li>
            <li>
              <Link href="/data" className="text-muted transition-colors hover:text-ink">
                Dataset &amp; API
              </Link>
            </li>
            <li>
              <a href={site.repo} className="text-muted transition-colors hover:text-ink">
                Source code
              </a>
            </li>
            <li>
              <Link href="/contribute" className="text-muted transition-colors hover:text-ink">
                Contribute
              </Link>
            </li>
            <li>
              <Link href="/license" className="text-muted transition-colors hover:text-ink">
                License
              </Link>
            </li>
          </ul>
        </div>

        <div>
          <div className="text-xs font-semibold uppercase tracking-wider text-muted">Status</div>
          <ul className="mt-3 space-y-2 text-sm">
            <li>
              <Link href="/status" className="text-muted transition-colors hover:text-ink">
                Availability report
              </Link>
            </li>
            <li>
              <Link href="/api/v1/health" className="text-muted transition-colors hover:text-ink">
                API health endpoint
              </Link>
            </li>
          </ul>
        </div>
      </div>

      <div className="border-t border-line">
        <div className="container-page flex flex-col gap-2 py-5 text-xs text-muted sm:flex-row sm:items-center sm:justify-between">
          <span>
            © {new Date().getFullYear()} {site.name} contributors
          </span>
          <span>Built with Next.js. Self-hostable in one command.</span>
        </div>
      </div>
    </footer>
  );
}
