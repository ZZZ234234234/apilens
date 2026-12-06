import { NextResponse } from "next/server";
import { getApi } from "@/lib/catalog";

export const dynamic = "force-static";
export const dynamicParams = true;

export async function GET(
  _request: Request,
  { params }: { params: Promise<{ slug: string }> },
) {
  const { slug } = await params;
  const api = getApi(slug);
  if (!api) {
    return NextResponse.json({ error: "not_found", slug }, { status: 404 });
  }
  return NextResponse.json(
    { data: api },
    { headers: { "Cache-Control": "public, max-age=300, s-maxage=3600" } },
  );
}
