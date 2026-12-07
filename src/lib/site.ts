/**
 * Central site metadata.
 *
 * Everything is overridable by environment variable so a fork can point at its own
 * domain and repository without editing source. The defaults are placeholders —
 * set at least NEXT_PUBLIC_SITE_URL and NEXT_PUBLIC_REPO before deploying, or
 * canonical URLs, the sitemap and every "report an error" link will point at
 * localhost and a repository that may not be yours.
 */

export const site = {
  name: process.env.NEXT_PUBLIC_SITE_NAME ?? "APILens",
  tagline: "An API directory, with availability data you can check.",
  description:
    "APILens is a catalog of public APIs. Browse entries by category, compare options side by side, and see measured availability and CORS support rather than stale badges.",
  url: process.env.NEXT_PUBLIC_SITE_URL ?? "http://localhost:3000",
  repo: process.env.NEXT_PUBLIC_REPO ?? "https://github.com/ZZZ234234234/apilens",
  // A custom non-commercial licence, not an SPDX identifier. Keep the label short
  // in the UI; the full text lives in LICENSE.
  license: "Non-Commercial",
  licenseUrl: "/license",
  dataLicense: "Non-Commercial (upstream fields remain MIT)",
  locale: "en_US",
} as const;

export const nav = [
  { href: "/apis", label: "Browse" },
  { href: "/categories", label: "Categories" },
  { href: "/compare", label: "Compare" },
  { href: "/free", label: "Free" },
  { href: "/data", label: "Data" },
] as const;

export const authLabels: Record<string, string> = {
  none: "No auth",
  apikey: "API key",
  oauth: "OAuth",
  "user-agent": "User-Agent",
  "x-mashape-key": "Mashape key",
};

export function authLabel(auth: string): string {
  return authLabels[auth] ?? auth;
}

export const pricingLabels: Record<string, string> = {
  free: "Free",
  freemium: "Freemium",
  paid: "Paid",
  unknown: "Unknown",
};
