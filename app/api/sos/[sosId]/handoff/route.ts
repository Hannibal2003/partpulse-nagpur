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

  let body: { gateOtp?: unknown };
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON body" }, { status: 400 });
  }

  const submittedOtp =
    typeof body.gateOtp === "string" ? body.gateOtp.trim() : "";
  if (!/^\d{4}$/.test(submittedOtp)) {
    return NextResponse.json(
      { error: "Please enter a valid 4-digit Gate OTP" },
      { status: 400 }
    );
  }

  try {
    const { result } = await mutateDb<{ sos: SosRequest }>((draft) => {
      const sos = draft.sosRequests.find((s) => s.sosId === sosId);
      if (!sos) {
        throw new StoreHttpError(404, `SOS not found: ${sosId}`);
      }

      if (sos.status !== "RUNNER_DISPATCHED") {
        throw new StoreHttpError(
          409,
          sos.status === "HANDED_OVER"
            ? "Gate OTP already verified and line restored"
            : `Dispatch runner before verifying Gate OTP (current status: ${sos.status})`
        );
      }

      if (!sos.challan || submittedOtp !== sos.challan.gateOtp) {
        throw new StoreHttpError(
          400,
          "Invalid 4-digit Gate OTP. Check the lender's locked swap pass."
        );
      }

      const nowMs = Date.now();
      const nowIso = new Date(nowMs).toISOString();

      sos.status = "HANDED_OVER";
      sos.updatedAt = nowIso;
      sos.challan.otpVerifiedAt = nowIso;

      sos.timeline.push({
        eventId: `evt-${nowMs}-${Math.random().toString(36).slice(2, 6)}`,
        stage: "GATE_OTP_HANDOFF",
        timestamp: nowIso,
        actorNodeId: sos.requesterNodeId,
        summary: `Gate OTP ${submittedOtp} verified at ${sos.requesterName} gate. Machine line restored & Downtime Saved frozen.`,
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
