import { NextRequest, NextResponse } from "next/server";
import { getLanBaseUrl } from "@/lib/network";
import { readDb, sanitizeStateForBroadcast } from "@/lib/store";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(
  _request: NextRequest,
  context: { params: Promise<{ nodeId: string }> }
) {
  const { nodeId } = await context.params;
  const rawState = await readDb();
  const state = sanitizeStateForBroadcast(rawState);

  const node = state.nodes.find((n) => n.nodeId === nodeId);
  if (!node) {
    return NextResponse.json(
      { error: `Node not found: ${nodeId}` },
      { status: 404 }
    );
  }

  const targetedSos = state.sosRequests.filter(
    (sos) =>
      (sos.status === "PINGING" || sos.status === "ESCALATED_TOURNIQUET") &&
      sos.pingTargets.some(
        (t) => t.nodeId === nodeId && t.response === "PENDING"
      )
  );

  const activeRescues = state.sosRequests.filter(
    (sos) =>
      (sos.status === "LOCKED" ||
        sos.status === "RUNNER_DISPATCHED" ||
        sos.status === "HANDED_OVER") &&
      sos.lockedByNodeId === nodeId
  );

  return NextResponse.json({
    node,
    targetedSos,
    activeRescues,
    lanUrl: getLanBaseUrl(),
  });
}
