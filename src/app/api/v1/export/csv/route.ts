import { NextResponse } from "next/server";
import { getAllApis } from "@/lib/catalog";
import type { ApiEntry } from "@/lib/types";

export const dynamic = "force-static";

function toCsvRow(values: Array<string | number | boolean | null | undefined>): string {
  return values
    .map((v) => {
      if (v === null || v === undefined) return "";
      const s = String(v);
      return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
    })
    .join(",");
}

export async function GET() {
  const rows = getAllApis();
  const header = [
    "slug",
    "name",
    "category",
    "description",
    "auth",
    "https",
    "cors",
    "pricing_model",
    "docs_url",
  ];

  const body = [
    toCsvRow(header),
    ...rows.map((api: ApiEntry) =>
      toCsvRow([
        api.slug,
        api.name,
        api.category,
        api.description,
        api.auth,
        api.https ? "yes" : "no",
        api.cors,
        api.pricing.model,
        api.docsUrl,
      ]),
    ),
  ].join("\n");

  return new NextResponse(body, {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": 'attachment; filename="apilens-catalog.csv"',
      "Cache-Control": "public, max-age=3600, s-maxage=86400",
    },
  });
}
