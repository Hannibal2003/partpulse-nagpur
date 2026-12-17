import { NextRequest } from "next/server";
import { subscribeClusterEvents } from "@/lib/events";
import { getLanBaseUrl } from "@/lib/network";
import { readDb, sanitizeStateForBroadcast } from "@/lib/store";
import type { ClusterSsePayload } from "@/types/partpulse";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

function formatSseMessage(payload: ClusterSsePayload): string {
  return `data: ${JSON.stringify(payload)}\n\n`;
}

export async function GET(request: NextRequest) {
  const encoder = new TextEncoder();
  let cleanupFn: (() => void) | null = null;

  const stream = new ReadableStream<Uint8Array>({
    async start(controller) {
      let closed = false;

      const send = (payload: ClusterSsePayload) => {
        if (closed) return;
        try {
          controller.enqueue(encoder.encode(formatSseMessage(payload)));
        } catch {
          cleanup();
        }
      };

      const initialState = sanitizeStateForBroadcast(await readDb());
      send({
        type: "STATE_SYNC",
        version: initialState.version,
        timestamp: new Date().toISOString(),
        lanUrl: getLanBaseUrl(),
        state: initialState,
      });

      const unsubscribe = subscribeClusterEvents((payload) => {
        send(payload);
      });

      const heartbeat = setInterval(() => {
        send({
          type: "HEARTBEAT",
          version: initialState.version,
          timestamp: new Date().toISOString(),
        });
      }, 15_000);

      const cleanup = () => {
        if (closed) return;
        closed = true;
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
