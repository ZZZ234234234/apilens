import { NextResponse } from "next/server";
import { getCategories } from "@/lib/catalog";

export const dynamic = "force-static";
export const revalidate = 3600;

export async function GET() {
  return NextResponse.json(
    { meta: { count: getCategories().length }, data: getCategories() },
    { headers: { "Cache-Control": "public, max-age=3600, s-maxage=86400" } },
  );
}
