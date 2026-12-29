import { NextResponse } from "next/server";

export const dynamic = "force-dynamic";
const retired = () => NextResponse.json(
  { error: "legacy_import_retired" },
  { status: 410, headers: { "Cache-Control": "no-store" } }
);

export async function GET() { return retired(); }
export async function POST() { return retired(); }