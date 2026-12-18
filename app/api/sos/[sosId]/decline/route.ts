import { NextRequest, NextResponse } from "next/server";
import { StoreHttpError } from "@/lib/errors";
import { mutateDb } from "@/lib/store";
import { escalateSosInDraft } from "@/lib/tourniquet";
import type { SosRequest } from "@/types/partpulse";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(
  request: NextRequest,
  context: { params: Promise<{ sosId: string }> }
) {
  const { sosId } = await context.params;

  let body: { nodeId?: unknown };
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON body" }, { status: 400 });
  }

  const nodeId = typeof body.nodeId === "string" ? body.nodeId.trim() : "";
  if (!nodeId) {
    return NextResponse.json({ error: "nodeId is required" }, { status: 400 });
  }

  try {
    const { result } = await mutateDb<{ sos: SosRequest; escalated: boolean }>(
      (draft) => {
        const sos = draft.sosRequests.find((s) => s.sosId === sosId);
        if (!sos) {
          throw new StoreHttpError(404, `SOS not found: ${sosId}`);
        }

        const target = sos.pingTargets.find((t) => t.nodeId === nodeId);
        if (!target) {
          throw new StoreHttpError(
            403,
            `Node ${nodeId} was not targeted on SOS ${sosId}`
          );
        }

        if (target.response === "PENDING") {
          const nowIso = new Date().toISOString();
          target.response = "DECLINED";
          target.respondedAt = nowIso;
          sos.updatedAt = nowIso;
        }

        const { escalatedIds } = escalateSosInDraft(draft, Date.now());
        return {
          sos,
          escalated: escalatedIds.includes(sosId),
        };
      }
    );

    return NextResponse.json(result);
  } catch (err) {
    if (err instanceof StoreHttpError) {
      return NextResponse.json({ error: err.message }, { status: err.status });
    }
    throw err;
  }
}
