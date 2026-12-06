import { NextResponse } from "next/server";
import { getAllApis, getApi, getCategories, searchApis } from "@/lib/catalog";

// Reads query params, so it must render per request. Responses carry
// Cache-Control so a CDN can still absorb the traffic.
export const dynamic = "force-dynamic";

/**
 * GET /api/v1/apis
 *
 * Query params:
 *   category  filter by category slug
 *   auth      filter by auth type (none, apikey, oauth)
 *   q         substring search
 *   limit     max items (default 100, cap 500)
 *   offset    pagination offset
 *   format    "full" (default) or "lite"
 */
export async function GET(request: Request) {
  const url = new URL(request.url);
  const category = url.searchParams.get("category");
  const auth = url.searchParams.get("auth");
  const q = url.searchParams.get("q");
  const format = url.searchParams.get("format") ?? "full";
  const limit = Math.min(Math.max(Number(url.searchParams.get("limit") ?? 100) || 100, 1), 500);
  const offset = Math.max(Number(url.searchParams.get("offset") ?? 0) || 0, 0);

  let items = q ? searchApis(q, 500) : getAllApis();
  if (category) items = items.filter((a) => a.category === category);
  if (auth) items = items.filter((a) => a.auth === auth);

  const total = items.length;
  const page = items.slice(offset, offset + limit);

  const data =
    format === "lite"
      ? page.map((a) => ({
          name: a.name,
          slug: a.slug,
          category: a.category,
          auth: a.auth,
          docsUrl: a.docsUrl,
        }))
      : page;

  return NextResponse.json(
    {
      meta: { total, limit, offset, count: data.length, generatedAt: new Date().toISOString() },
      data,
    },
    {
      headers: {
        "Cache-Control": "public, max-age=300, s-maxage=3600, stale-while-revalidate=86400",
      },
    },
  );
}
