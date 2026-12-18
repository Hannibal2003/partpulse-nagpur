import type { ClusterSsePayload, DatabaseState } from "@/types/partpulse";

type SseListener = (payload: ClusterSsePayload) => void;

const globalForEvents = globalThis as unknown as {
  __partpulseSseListeners?: Set<SseListener>;
};

function getListeners(): Set<SseListener> {
  if (!globalForEvents.__partpulseSseListeners) {
    globalForEvents.__partpulseSseListeners = new Set<SseListener>();
  }
  return globalForEvents.__partpulseSseListeners;
}

export function subscribeClusterEvents(listener: SseListener): () => void {
  const listeners = getListeners();
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

export function broadcastStateSync(
  state: DatabaseState,
  lanUrl?: string,
  publicUrl?: string
): void {
  const payload: ClusterSsePayload = {
    type: "STATE_SYNC",
    version: state.version,
    timestamp: new Date().toISOString(),
    lanUrl,
    publicUrl,
    state,
  };
  for (const listener of getListeners()) {
    try {
      listener(payload);
    } catch {
      // Ignore closed SSE subscriber streams; cleanup runs in cancel handler
    }
  }
}
