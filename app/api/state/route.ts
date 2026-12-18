import { NextResponse } from "next/server";
import { getLanBaseUrl, getPublicUrlOverride } from "@/lib/network";
import { evaluateTourniquetEscalations } from "@/lib/tourniquet";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET() {
  const state = await evaluateTourniquetEscalations();
  return NextResponse.json({
    state,
    lanUrl: getLanBaseUrl(),
    publicUrl: getPublicUrlOverride(),
  });
}
