import type { MetadataRoute } from "next";
import { getAllApis, getCategories } from "@/lib/catalog";
import { site } from "@/lib/site";

export const dynamic = "force-static";

export default function sitemap(): MetadataRoute.Sitemap {
  const base = site.url.replace(/\/$/, "");

  const staticRoutes: MetadataRoute.Sitemap = [
    "",
    "/apis",
    "/categories",
    "/compare",
    "/free",
    "/data",
    "/about",
    "/contribute",
    "/status",
    "/search",
  ].map((path) => ({
    url: `${base}${path}`,
    lastModified: new Date(),
    changeFrequency: path === "" || path === "/apis" ? "daily" : "weekly",
    priority: path === "" ? 1 : 0.6,
  }));

  const categoryRoutes: MetadataRoute.Sitemap = getCategories().map((c) => ({
    url: `${base}/apis/category/${c.slug}`,
    lastModified: new Date(),
    changeFrequency: "weekly",
    priority: 0.8,
  }));

  const apiRoutes: MetadataRoute.Sitemap = getAllApis().map((a) => ({
    url: `${base}/apis/${a.slug}`,
    lastModified: a.verifiedAt ? new Date(a.verifiedAt) : new Date(),
    changeFrequency: "monthly",
    priority: 0.5,
  }));

  return [...staticRoutes, ...categoryRoutes, ...apiRoutes];
}
