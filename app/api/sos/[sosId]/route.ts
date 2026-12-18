import { NextRequest, NextResponse } from "next/server";
import { computeDowntimeSavedInr } from "@/lib/format";
import { evaluateTourniquetEscalations } from "@/lib/tourniquet";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(
  _request: NextRequest,
  context: { params: Promise<{ sosId: string }> }
) {
  const { sosId } = await context.params;
  const state = await evaluateTourniquetEscalations();

  const sos = state.sosRequests.find((s) => s.sosId === sosId);
  if (!sos) {
    return NextResponse.json(
      { error: `SOS not found: ${sosId}` },
      { status: 404 }
    );
  }

  const group = state.compatibilityGroups.find(
    (g) => g.groupId === sos.analysis.groupId
  );
  const baselineOemWaitHours = group?.baselineOemWaitHours ?? 18;
  const hourlyDowntimeInr = sos.analysis.estimatedHourlyDowntimeInr;

  const calc = computeDowntimeSavedInr({
    createdAtIso: sos.createdAt,
    baselineOemWaitHours,
    hourlyDowntimeInr,
    handoverAtIso:
      sos.status === "HANDED_OVER" ? sos.challan?.otpVerifiedAt ?? sos.updatedAt : null,
  });

  return NextResponse.json({
    sos,
    downtimeMetrics: {
      baselineOemWaitHours,
      hourlyDowntimeInr,
      frozen: sos.status === "HANDED_OVER",
      ...calc,
    },
  });
}
