import { NextRequest, NextResponse } from "next/server";
import { mutateDb } from "@/lib/store";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function PATCH(request: NextRequest) {
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON body" }, { status: 400 });
  }

  const demoSpeedMode = (body as { demoSpeedMode?: unknown })?.demoSpeedMode;
  if (typeof demoSpeedMode !== "boolean") {
    return NextResponse.json(
      { error: "demoSpeedMode must be a boolean" },
      { status: 400 }
    );
  }

  const { state } = await mutateDb((draft) => {
    draft.demoConfig.demoSpeedMode = demoSpeedMode;
  });

  return NextResponse.json({
    demoConfig: state.demoConfig,
    version: state.version,
  });
}
