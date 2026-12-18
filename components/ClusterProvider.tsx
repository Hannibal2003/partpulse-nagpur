"use client";

import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
} from "react";
import type { ClusterSsePayload, DatabaseState } from "@/types/partpulse";

interface ClusterContextValue {
  state: DatabaseState | null;
  lanUrl: string;
  publicUrl: string;
  syncStatus: "CONNECTING" | "SSE_LIVE" | "POLL_FALLBACK";
  loading: boolean;
  togglingSpeed: boolean;
  resettingDemo: boolean;
  refreshState: () => Promise<void>;
  toggleDemoSpeedMode: () => Promise<void>;
  resetDemoState: () => Promise<void>;
}

const ClusterContext = createContext<ClusterContextValue | null>(null);

export function ClusterProvider({ children }: { children: React.ReactNode }) {
  const [state, setState] = useState<DatabaseState | null>(null);
  const [lanUrl, setLanUrl] = useState<string>("");
  const [publicUrl, setPublicUrl] = useState<string>("");
  const [syncStatus, setSyncStatus] = useState<
    "CONNECTING" | "SSE_LIVE" | "POLL_FALLBACK"
  >("CONNECTING");
  const [loading, setLoading] = useState<boolean>(true);
  const [togglingSpeed, setTogglingSpeed] = useState<boolean>(false);
  const [resettingDemo, setResettingDemo] = useState<boolean>(false);
  const lastVersionRef = useRef<number>(0);

  const refreshState = useCallback(async () => {
    try {
      const res = await fetch("/api/state", { cache: "no-store" });
      if (!res.ok) return;
      const data = (await res.json()) as {
        state: DatabaseState;
        lanUrl: string;
        publicUrl?: string;
      };
      if (data.state) {
        lastVersionRef.current = data.state.version;
        setState(data.state);
      }
      if (data.lanUrl) {
        setLanUrl(data.lanUrl);
      }
      if (typeof data.publicUrl === "string") {
        setPublicUrl(data.publicUrl);
      }
      setLoading(false);
    } catch {
      // Keep existing state during transient network hiccups
    }
  }, []);

  useEffect(() => {
    void refreshState();

    let eventSource: EventSource | null = null;
    let pollTimer: ReturnType<typeof setInterval> | null = null;

    const startPollingFallback = () => {
      if (pollTimer) return;
      setSyncStatus("POLL_FALLBACK");
      pollTimer = setInterval(() => {
        void refreshState();
      }, 1500);
    };

    const stopPollingFallback = () => {
      if (pollTimer) {
        clearInterval(pollTimer);
        pollTimer = null;
      }
    };

    if (typeof EventSource !== "undefined") {
      eventSource = new EventSource("/api/events");
      eventSource.onopen = () => {
        setSyncStatus("SSE_LIVE");
        stopPollingFallback();
      };
      eventSource.onmessage = (event) => {
        try {
          const payload = JSON.parse(event.data) as ClusterSsePayload;
          if (payload.lanUrl) {
            setLanUrl(payload.lanUrl);
          }
          if (typeof payload.publicUrl === "string") {
            setPublicUrl(payload.publicUrl);
          }
          if (payload.type === "STATE_SYNC" && payload.state) {
            lastVersionRef.current = payload.state.version;
            setState(payload.state);
            setLoading(false);
          }
        } catch {
          // Ignore malformed SSE frames
        }
      };
      eventSource.onerror = () => {
        startPollingFallback();
      };
    } else {
      startPollingFallback();
    }

    // Also run lightweight 1.5s poll when tab regains visibility on mobile
    const handleVisibility = () => {
      if (document.visibilityState === "visible") {
        void refreshState();
      }
    };
    document.addEventListener("visibilitychange", handleVisibility);

    return () => {
      eventSource?.close();
      stopPollingFallback();
      document.removeEventListener("visibilitychange", handleVisibility);
    };
  }, [refreshState]);

  const toggleDemoSpeedMode = useCallback(async () => {
    if (!state || togglingSpeed) return;
    setTogglingSpeed(true);
    try {
      const next = !state.demoConfig.demoSpeedMode;
      const res = await fetch("/api/demo/config", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ demoSpeedMode: next }),
      });
      if (res.ok) {
        await refreshState();
      }
    } finally {
      setTogglingSpeed(false);
    }
  }, [state, togglingSpeed, refreshState]);

  const resetDemoState = useCallback(async () => {
    if (resettingDemo) return;
    setResettingDemo(true);
    try {
      const res = await fetch("/api/demo/reset", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ preserveDemoSpeed: true }),
      });
      if (res.ok) {
        await refreshState();
      }
    } finally {
      setResettingDemo(false);
    }
  }, [resettingDemo, refreshState]);

  return (
    <ClusterContext.Provider
      value={{
        state,
        lanUrl,
        publicUrl,
        syncStatus,
        loading,
        togglingSpeed,
        resettingDemo,
        refreshState,
        toggleDemoSpeedMode,
        resetDemoState,
      }}
    >
      {children}
    </ClusterContext.Provider>
  );
}

export function useClusterSync(): ClusterContextValue {
  const ctx = useContext(ClusterContext);
  if (!ctx) {
    throw new Error("useClusterSync must be used inside ClusterProvider");
  }
  return ctx;
}
