import { NextRequest, NextResponse } from "next/server";
import { StoreHttpError } from "@/lib/errors";
import { mutateDb } from "@/lib/store";
import type { SosRequest } from "@/types/partpulse";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(
  request: NextRequest,
  context: { params: Promise<{ sosId: string }> }
) {
  const { sosId } = await context.params;

  let body: { nodeId?: unknown } = {};
  try {
    body = await request.json();
  } catch {
    // Empty JSON body is allowed when dispatched from Rescue Command
  }

  const requestedNodeId =
    typeof body.nodeId === "string" && body.nodeId.trim()
      ? body.nodeId.trim()
      : undefined;

  try {
    const { result } = await mutateDb<{ sos: SosRequest }>((draft) => {
      const sos = draft.sosRequests.find((s) => s.sosId === sosId);
      if (!sos) {
        throw new StoreHttpError(404, `SOS not found: ${sosId}`);
      }

      if (requestedNodeId && sos.lockedByNodeId !== requestedNodeId) {
        throw new StoreHttpError(
          403,
          `Only the locked lender (${sos.lockedByNodeName || "unknown"}) can dispatch this runner`
        );
      }

      if (sos.status !== "LOCKED") {
        throw new StoreHttpError(
          409,
          `Cannot dispatch runner while SOS status is ${sos.status}`
        );
      }

      const nowMs = Date.now();
      const nowIso = new Date(nowMs).toISOString();

      sos.status = "RUNNER_DISPATCHED";
      sos.updatedAt = nowIso;

      if (sos.autoRestock && sos.autoRestock.status === "ORDERED") {
        sos.autoRestock.status = "DISPATCHED_FROM_HUB";
      }

      sos.timeline.push({
        eventId: `evt-${nowMs}-${Math.random().toString(36).slice(2, 6)}`,
        stage: "RUNNER_DISPATCHED",
        timestamp: nowIso,
        actorNodeId: sos.lockedByNodeId,
        summary: `Runner dispatched from ${sos.lockedByNodeName} gate with ${
          sos.challan?.lentSku ?? sos.analysis.likelySku
        } en route to ${sos.requesterName}.`,
      });

      return { sos };
    });

    return NextResponse.json(result);
  } catch (err) {
    if (err instanceof StoreHttpError) {
      return NextResponse.json({ error: err.message }, { status: err.status });
    }
    throw err;
  }
}
