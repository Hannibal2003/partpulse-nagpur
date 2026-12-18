import { NextResponse } from "next/server";
import { getLanBaseUrl, getPublicUrlOverride } from "@/lib/network";
import { readDb } from "@/lib/store";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET() {
  const state = await readDb();
  return NextResponse.json({
    ok: true,
    lanUrl: getLanBaseUrl(),
    publicUrl: getPublicUrlOverride(),
    geminiConfigured: Boolean(process.env.GEMINI_API_KEY?.trim()),
    geminiModel: process.env.GEMINI_MODEL?.trim() || "gemini-3.5-flash-lite",
    demoSpeedMode: state.demoConfig.demoSpeedMode,
    dbVersion: state.version,
    nodeCount: state.nodes.length,
  });
}
