/** Central site metadata. Change these when self-hosting under your own domain. */

export const site = {
  name: "APILens",
  tagline: "An open API directory, with availability data you can trust.",
  description:
    "APILens is an open-source catalog of public APIs. Browse 2,500+ entries by category, compare options side by side, and see measured documentation availability rather than stale badges.",
  url: process.env.NEXT_PUBLIC_SITE_URL ?? "http://localhost:3000",
  repo: "https://github.com/apilens/apilens",
  license: "MIT",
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
