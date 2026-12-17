import { NextRequest, NextResponse } from "next/server";
import { resetDb } from "@/lib/store";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(request: NextRequest) {
  let preserveDemoSpeed = true;
  try {
    const body = (await request.json()) as { preserveDemoSpeed?: boolean };
    if (typeof body?.preserveDemoSpeed === "boolean") {
      preserveDemoSpeed = body.preserveDemoSpeed;
    }
  } catch {
    // Empty body defaults to preserving demoSpeedMode
  }

  const state = await resetDb(preserveDemoSpeed);
  return NextResponse.json({
    ok: true,
    version: state.version,
    demoConfig: state.demoConfig,
  });
}
