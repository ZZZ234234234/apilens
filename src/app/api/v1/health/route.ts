import { NextResponse } from "next/server";
import { getAllApis, getCategories } from "@/lib/catalog";

export const dynamic = "force-static";

export async function GET() {
  return NextResponse.json(
    {
      status: "ok",
      catalog: { apis: getAllApis().length, categories: getCategories().length },
      time: new Date().toISOString(),
    },
    { headers: { "Cache-Control": "no-store" } },
  );
}
