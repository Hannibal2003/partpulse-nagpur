import { NextRequest, NextResponse } from "next/server";
import { formatInr } from "@/lib/format";
import {
  buildTourniquetTargets,
  matchTop5NearbyNodes,
} from "@/lib/matcher";
import { mutateDb } from "@/lib/store";
import { evaluateTourniquetEscalations } from "@/lib/tourniquet";
import type {
  PartAnalysisResult,
  SosRequest,
  TimelineEvent,
} from "@/types/partpulse";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET() {
  const state = await evaluateTourniquetEscalations();
  return NextResponse.json({
    sosRequests: state.sosRequests,
  });
}

function makeEventId(prefix: string): string {
  return `${prefix}-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
}

export async function POST(request: NextRequest) {
  let body: {
    requesterNodeId?: unknown;
    brokenPartPhotoUrl?: unknown;
    coinScaleUsed?: unknown;
    voiceNoteText?: unknown;
    analysis?: unknown;
  };

  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON body" }, { status: 400 });
  }

  const requesterNodeId =
    typeof body.requesterNodeId === "string" ? body.requesterNodeId.trim() : "";
  if (!requesterNodeId) {
    return NextResponse.json(
      { error: "requesterNodeId is required" },
      { status: 400 }
    );
  }

  const analysis = body.analysis as PartAnalysisResult | undefined;
  if (!analysis || typeof analysis.partName !== "string" || typeof analysis.likelySku !== "string") {
    return NextResponse.json(
      { error: "Valid analysis payload is required" },
      { status: 400 }
    );
  }

  const brokenPartPhotoUrl =
    typeof body.brokenPartPhotoUrl === "string" && body.brokenPartPhotoUrl.trim()
      ? body.brokenPartPhotoUrl.trim()
      : "/samples/broken-bearing-6205.png";
  const coinScaleUsed = Boolean(body.coinScaleUsed);
  const voiceNoteText =
    typeof body.voiceNoteText === "string" ? body.voiceNoteText.trim() : "";

  const { result } = await mutateDb<{ error?: string; sos?: SosRequest }>(
    (draft) => {
      const requester = draft.nodes.find((n) => n.nodeId === requesterNodeId);
      if (!requester) {
        return { error: `Unknown requester node: ${requesterNodeId}` };
      }

      const nowMs = Date.now();
      const nowIso = new Date(nowMs).toISOString();
      const top5Targets = matchTop5NearbyNodes({
        requester,
        nodes: draft.nodes,
        groups: draft.compatibilityGroups,
        analysis,
        nowIso,
      });

      const timeline: TimelineEvent[] = [
        {
          eventId: makeEventId("evt"),
          stage: "SOS_CREATED",
          timestamp: nowIso,
          actorNodeId: requester.nodeId,
          summary: `SOS raised by ${requester.name} (${requester.shortCode}) in ${requester.zone}.`,
        },
        {
          eventId: makeEventId("evt"),
          stage: "AI_MATCHED",
          timestamp: nowIso,
          summary: `Matched ${analysis.partName} (${analysis.likelySku}) — est. downtime ${formatInr(
            analysis.estimatedHourlyDowntimeInr
          )}/hr.`,
        },
      ];

      const zeroMatchesIn5Km = top5Targets.length === 0;
      const pingTargets = zeroMatchesIn5Km
        ? buildTourniquetTargets({
            requester,
            nodes: draft.nodes,
            analysis,
            nowIso,
          })
        : top5Targets;

      const demoSpeed = draft.demoConfig.demoSpeedMode;
      const countdownSeconds = zeroMatchesIn5Km
        ? 0
        : demoSpeed
        ? draft.demoConfig.speedCountdownSeconds
        : draft.demoConfig.normalCountdownSeconds;

      const expiresAt = zeroMatchesIn5Km
        ? nowIso
        : new Date(nowMs + countdownSeconds * 1000).toISOString();

      if (zeroMatchesIn5Km) {
        timeline.push({
          eventId: makeEventId("evt"),
          stage: "TOURNIQUET_ESCALATED",
          timestamp: nowIso,
          summary: `0 factory/dealer matches within 5 km — immediately escalated to ${pingTargets.length} repair shops for tested temporary donor part.`,
        });
      } else {
        timeline.push({
          eventId: makeEventId("evt"),
          stage: "TARGETED_PING",
          timestamp: nowIso,
          summary: `Targeted ping dispatched to top ${pingTargets.length} nearby node(s) within 5 km.`,
        });
      }

      const sosId = `SOS-NGP-${101 + draft.sosRequests.length}`;
      const newSos: SosRequest = {
        sosId,
        createdAt: nowIso,
        updatedAt: nowIso,
        requesterNodeId: requester.nodeId,
        requesterName: requester.name,
        requesterZone: requester.zone,
        brokenPartPhotoUrl,
        coinScaleUsed,
        voiceNoteText,
        analysis,
        status: zeroMatchesIn5Km ? "ESCALATED_TOURNIQUET" : "PINGING",
        demoSpeedAtCreation: demoSpeed,
        countdownSeconds,
        expiresAt,
        pingTargets,
        timeline,
      };

      draft.sosRequests.unshift(newSos);
      return { sos: newSos };
    }
  );

  if (result.error || !result.sos) {
    return NextResponse.json(
      { error: result.error ?? "Failed to create SOS" },
      { status: 404 }
    );
  }

  return NextResponse.json({ sos: result.sos }, { status: 201 });
}
