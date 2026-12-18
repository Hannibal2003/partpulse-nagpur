import { buildTourniquetTargets } from "@/lib/matcher";
import { mutateDbIf, readDb, sanitizeStateForBroadcast } from "@/lib/store";
import type { DatabaseState, SosRequest } from "@/types/partpulse";

function shouldEscalateSos(sos: SosRequest, nowMs: number): boolean {
  if (sos.status !== "PINGING") return false;

  const expiresMs = Date.parse(sos.expiresAt);
  if (Number.isFinite(expiresMs) && nowMs >= expiresMs) {
    return true;
  }

  const nonRepairTargets = sos.pingTargets.filter((t) => !t.isTourniquetTarget);
  if (
    nonRepairTargets.length > 0 &&
    nonRepairTargets.every((t) => t.response === "DECLINED")
  ) {
    return true;
  }

  return false;
}

export function escalateSosInDraft(
  draft: DatabaseState,
  nowMs: number = Date.now()
): { changed: boolean; escalatedIds: string[] } {
  const nowIso = new Date(nowMs).toISOString();
  const escalatedIds: string[] = [];

  for (const sos of draft.sosRequests) {
    if (!shouldEscalateSos(sos, nowMs)) continue;

    const requester = draft.nodes.find((n) => n.nodeId === sos.requesterNodeId);
    if (!requester) continue;

    const allDeclined =
      sos.pingTargets.filter((t) => !t.isTourniquetTarget).length > 0 &&
      sos.pingTargets
        .filter((t) => !t.isTourniquetTarget)
        .every((t) => t.response === "DECLINED");

    for (const target of sos.pingTargets) {
      if (target.response === "PENDING") {
        target.response = "EXPIRED";
      }
    }

    const repairTargets = buildTourniquetTargets({
      requester,
      nodes: draft.nodes,
      analysis: sos.analysis,
      nowIso,
    });

    for (const rTarget of repairTargets) {
      if (!sos.pingTargets.some((existing) => existing.nodeId === rTarget.nodeId)) {
        sos.pingTargets.push(rTarget);
      }
    }

    sos.status = "ESCALATED_TOURNIQUET";
    sos.updatedAt = nowIso;
    sos.timeline.push({
      eventId: `evt-${nowMs}-${Math.random().toString(36).slice(2, 6)}`,
      stage: "TOURNIQUET_ESCALATED",
      timestamp: nowIso,
      summary: allDeclined
        ? `All initial 5 km targets declined — Tourniquet Escalation dispatched to ${repairTargets.length} local repair shops.`
        : `Countdown expired (${sos.countdownSeconds}s) with no lock — Tourniquet Escalation dispatched to ${repairTargets.length} local repair shops.`,
    });

    escalatedIds.push(sos.sosId);
  }

  return {
    changed: escalatedIds.length > 0,
    escalatedIds,
  };
}

export async function evaluateTourniquetEscalations(): Promise<DatabaseState> {
  const nowMs = Date.now();
  const current = await readDb();
  const anyDue = current.sosRequests.some((sos) => shouldEscalateSos(sos, nowMs));

  if (!anyDue) {
    return sanitizeStateForBroadcast(current);
  }

  const { state } = await mutateDbIf((draft) => {
    const outcome = escalateSosInDraft(draft, Date.now());
    return { commit: outcome.changed, result: outcome };
  });

  return state;
}
