"use client";

import React, { useEffect, useRef, useState } from "react";
import Link from "next/link";
import {
  AlertOctagon,
  Camera,
  CheckCircle2,
  Clock,
  Cpu,
  KeyRound,
  Radar,
  Siren,
  Truck,
  Wrench,
} from "lucide-react";
import { formatCountdown } from "@/lib/format";
import type { SosRequest, TimelineStage } from "@/types/partpulse";

interface RescueTimelineProps {
  sos: SosRequest;
  onCountdownExpired?: () => void;
}

const SIX_STAGES: Array<{
  key: string;
  label: string;
  stages: TimelineStage[];
  icon: React.ComponentType<{ className?: string }>;
}> = [
  { key: "sos", label: "SOS", stages: ["SOS_CREATED"], icon: Siren },
  { key: "ai", label: "AI Match", stages: ["AI_MATCHED"], icon: Cpu },
  {
    key: "ping",
    label: "Targeted Ping",
    stages: ["TARGETED_PING", "TOURNIQUET_ESCALATED"],
    icon: Radar,
  },
  {
    key: "lock",
    label: "Shelf-Snap Lock",
    stages: ["SHELF_SNAP_LOCKED"],
    icon: Camera,
  },
  {
    key: "dispatch",
    label: "Runner Dispatched",
    stages: ["RUNNER_DISPATCHED"],
    icon: Truck,
  },
  {
    key: "handoff",
    label: "Gate OTP Handoff",
    stages: ["GATE_OTP_HANDOFF"],
    icon: KeyRound,
  },
];

export function RescueTimeline({
  sos,
  onCountdownExpired,
}: RescueTimelineProps) {
  const [remainingSecs, setRemainingSecs] = useState<number>(() =>
    Math.max(0, Math.ceil((Date.parse(sos.expiresAt) - Date.now()) / 1000))
  );
  const firedExpiryRef = useRef<string | null>(null);

  useEffect(() => {
    if (sos.status !== "PINGING") {
      setRemainingSecs(0);
      return;
    }

    const tick = () => {
      const diff = Math.max(
        0,
        Math.ceil((Date.parse(sos.expiresAt) - Date.now()) / 1000)
      );
      setRemainingSecs(diff);
      if (diff === 0 && firedExpiryRef.current !== sos.sosId) {
        firedExpiryRef.current = sos.sosId;
        onCountdownExpired?.();
      }
    };

    tick();
    const timer = setInterval(tick, 300);
    return () => clearInterval(timer);
  }, [sos.sosId, sos.status, sos.expiresAt, onCountdownExpired]);

  const completedStages = new Set(sos.timeline.map((t) => t.stage));
  const isTourniquetActive = sos.status === "ESCALATED_TOURNIQUET";
  const wasTourniquetUsed =
    isTourniquetActive ||
    completedStages.has("TOURNIQUET_ESCALATED") ||
    Boolean(sos.challan?.isTourniquetDonor);

  return (
    <div className="rounded-xl border border-slate-800 bg-slate-900 p-4 space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h2 className="text-sm font-bold uppercase tracking-wider text-slate-100">
            Live Rescue Timeline
          </h2>
          <p className="text-xs text-slate-400">
            6-step industrial swap audit trail ({sos.sosId})
          </p>
        </div>

        {sos.status === "PINGING" && (
          <div
            className={`flex items-center gap-2 rounded-lg border px-3 py-1.5 font-mono text-xs font-bold ${
              remainingSecs <= 10
                ? "border-rose-400 bg-rose-500/20 text-rose-200 animate-pulse"
                : "border-amber-500/50 bg-amber-500/15 text-amber-300"
            }`}
          >
            <Clock className="h-3.5 w-3.5" />
            <span>Tourniquet in {formatCountdown(remainingSecs)}</span>
          </div>
        )}
      </div>

      {/* High-Contrast Tourniquet Escalation Banner */}
      {isTourniquetActive && (
        <div className="rounded-xl border-2 border-purple-400 bg-gradient-to-r from-purple-500/25 via-rose-500/20 to-purple-500/25 p-3.5">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div className="flex items-start gap-2.5">
              <AlertOctagon className="mt-0.5 h-5 w-5 shrink-0 text-purple-300 animate-pulse" />
              <div>
                <p className="font-mono text-xs font-extrabold uppercase tracking-wider text-purple-200">
                  TOURNIQUET ESCALATION ACTIVE — REPAIR SHOPS PINGED
                </p>
                <p className="mt-0.5 text-xs text-slate-100">
                  No factory/dealer locked within the countdown window. Escalated automatically to local MIDC repair workshops for a bench-tested temporary donor part.
                </p>
              </div>
            </div>
            <div className="flex flex-wrap gap-2">
              {sos.pingTargets
                .filter((t) => t.isTourniquetTarget)
                .map((shop) => (
                  <Link
                    key={shop.nodeId}
                    href={`/node/${shop.nodeId}`}
                    className="inline-flex items-center gap-1 rounded-md border border-purple-300/60 bg-slate-950/90 px-2.5 py-1 font-mono text-[11px] font-bold text-purple-200 hover:border-purple-200"
                  >
                    <Wrench className="h-3 w-3" />
                    {shop.nodeName}
                  </Link>
                ))}
            </div>
          </div>
        </div>
      )}

      {/* 6-Stage Horizontal / Responsive Stepper */}
      <div className="grid gap-2 sm:grid-cols-3 lg:grid-cols-6">
        {SIX_STAGES.map((step, index) => {
          const Icon = step.icon;
          const isDone = step.stages.some((st) => completedStages.has(st));
          const isCurrent =
            (step.key === "ping" &&
              (sos.status === "PINGING" ||
                sos.status === "ESCALATED_TOURNIQUET")) ||
            (step.key === "lock" && sos.status === "LOCKED") ||
            (step.key === "dispatch" && sos.status === "RUNNER_DISPATCHED") ||
            (step.key === "handoff" && sos.status === "HANDED_OVER");

          const cardTone =
            step.key === "ping" && wasTourniquetUsed && isDone
              ? "border-purple-500/60 bg-purple-500/15 text-purple-200"
              : isDone
              ? "border-emerald-500/50 bg-emerald-500/10 text-emerald-200"
              : isCurrent
              ? "border-amber-400 bg-amber-500/15 text-amber-200"
              : "border-slate-800 bg-slate-950 text-slate-500";

          return (
            <div
              key={step.key}
              className={`flex flex-col justify-between rounded-lg border p-2.5 transition ${cardTone}`}
            >
              <div className="flex items-center justify-between">
                <span className="font-mono text-[10px] font-bold">
                  0{index + 1}
                </span>
                {isDone ? (
                  <CheckCircle2 className="h-4 w-4 text-emerald-400" />
                ) : (
                  <Icon className="h-4 w-4" />
                )}
              </div>
              <p className="mt-2 text-xs font-bold leading-tight">
                {step.key === "ping" && wasTourniquetUsed
                  ? "Tourniquet Ping"
                  : step.label}
              </p>
            </div>
          );
        })}
      </div>

      {/* Chronological Event Log */}
      <div className="space-y-1.5 border-t border-slate-800 pt-3">
        <p className="text-[10px] font-semibold uppercase tracking-wider text-slate-400">
          Verified Event Log
        </p>
        <div className="max-h-40 space-y-1.5 overflow-y-auto pr-1">
          {sos.timeline.map((evt) => (
            <div
              key={evt.eventId}
              className="flex items-start justify-between gap-3 rounded border border-slate-800/80 bg-slate-950 px-2.5 py-1.5 text-[11px]"
            >
              <span className="text-slate-200">{evt.summary}</span>
              <span className="shrink-0 font-mono text-[10px] text-slate-500">
                {new Date(evt.timestamp).toLocaleTimeString("en-IN", {
                  hour12: false,
                })}
              </span>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
