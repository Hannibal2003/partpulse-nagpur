import { NextResponse } from "next/server";
import { getLanBaseUrl } from "@/lib/network";
import { readDb, sanitizeStateForBroadcast } from "@/lib/store";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET() {
  const raw = await readDb();
  return NextResponse.json({
    state: sanitizeStateForBroadcast(raw),
    lanUrl: getLanBaseUrl(),
  });
}
