import { NextRequest } from "next/server";
import { subscribeClusterEvents } from "@/lib/events";
import { getLanBaseUrl, getPublicUrlOverride } from "@/lib/network";
import { evaluateTourniquetEscalations } from "@/lib/tourniquet";
import type { ClusterSsePayload } from "@/types/partpulse";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const globalForSseTick = globalThis as unknown as {
  __partpulseLastTourniquetTickMs?: number;
};

function formatSseMessage(payload: ClusterSsePayload): string {
  return `data: ${JSON.stringify(payload)}\n\n`;
}

export async function GET(request: NextRequest) {
  const encoder = new TextEncoder();
  let cleanupFn: (() => void) | null = null;

  const stream = new ReadableStream<Uint8Array>({
    async start(controller) {
      let closed = false;
      let latestVersion = 1;

      const send = (payload: ClusterSsePayload) => {
        if (closed) return;
        try {
          controller.enqueue(encoder.encode(formatSseMessage(payload)));
        } catch {
          cleanup();
        }
      };

      const initialState = await evaluateTourniquetEscalations();
      latestVersion = initialState.version;
      send({
        type: "STATE_SYNC",
        version: initialState.version,
        timestamp: new Date().toISOString(),
        lanUrl: getLanBaseUrl(),
        publicUrl: getPublicUrlOverride(),
        state: initialState,
      });

      const unsubscribe = subscribeClusterEvents((payload) => {
        latestVersion = payload.version;
        send(payload);
      });

      // Evaluate Tourniquet deadlines once per ~900ms across all connected SSE tabs
      const tourniquetTick = setInterval(() => {
        const now = Date.now();
        const last = globalForSseTick.__partpulseLastTourniquetTickMs ?? 0;
        if (now - last < 900) return;
        globalForSseTick.__partpulseLastTourniquetTickMs = now;
        void evaluateTourniquetEscalations().catch(() => undefined);
      }, 1000);

      const heartbeat = setInterval(() => {
        send({
          type: "HEARTBEAT",
          version: latestVersion,
          timestamp: new Date().toISOString(),
        });
      }, 15_000);

      const cleanup = () => {
        if (closed) return;
        closed = true;
        clearInterval(tourniquetTick);
        clearInterval(heartbeat);
        unsubscribe();
        try {
          controller.close();
        } catch {
          // Stream already closed
        }
      };

      cleanupFn = cleanup;
      request.signal.addEventListener("abort", cleanup);
    },
    cancel() {
      cleanupFn?.();
    },
  });

  return new Response(stream, {
    headers: {
      "Content-Type": "text/event-stream; charset=utf-8",
      "Cache-Control": "no-cache, no-transform",
      Connection: "keep-alive",
      "X-Accel-Buffering": "no",
    },
  });
}
