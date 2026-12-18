"use client";

import React, { useEffect, useState } from "react";
import { CheckCircle2, IndianRupee, TrendingUp } from "lucide-react";
import {
  computeDowntimeSavedInr,
  formatCountdown,
  formatInr,
} from "@/lib/format";
import type { SosRequest } from "@/types/partpulse";

interface DowntimeCounterProps {
  sos: SosRequest;
  baselineOemWaitHours: number;
}

export function DowntimeCounter({
  sos,
  baselineOemWaitHours,
}: DowntimeCounterProps) {
  const [nowMs, setNowMs] = useState<number>(() => Date.now());
  const isFrozen = sos.status === "HANDED_OVER";

  useEffect(() => {
    if (isFrozen) return;
    const timer = setInterval(() => {
      setNowMs(Date.now());
    }, 1000);
    return () => clearInterval(timer);
  }, [isFrozen]);

  const calc = computeDowntimeSavedInr({
    createdAtIso: sos.createdAt,
    baselineOemWaitHours,
    hourlyDowntimeInr: sos.analysis.estimatedHourlyDowntimeInr,
    handoverAtIso: isFrozen
      ? sos.challan?.otpVerifiedAt ?? sos.updatedAt
      : null,
    nowMs,
  });

  const elapsedSeconds = Math.max(
    0,
    Math.round(calc.elapsedHours * 3600)
  );
  const oemBaselineTotal =
    baselineOemWaitHours * sos.analysis.estimatedHourlyDowntimeInr;

  return (
    <div
      className={`rounded-xl border p-4 space-y-3 ${
        isFrozen
          ? "border-emerald-500/60 bg-gradient-to-br from-slate-900 to-emerald-950/30"
          : "border-amber-500/40 bg-gradient-to-br from-slate-900 to-amber-950/20"
      }`}
    >
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <TrendingUp
            className={`h-4 w-4 ${
              isFrozen ? "text-emerald-400" : "text-amber-400"
            }`}
          />
          <span className="text-xs font-bold uppercase tracking-wider text-slate-200">
            Downtime Loss Prevented
          </span>
        </div>

        {isFrozen ? (
          <span className="inline-flex items-center gap-1 rounded border border-emerald-500/40 bg-emerald-500/15 px-2 py-0.5 font-mono text-[10px] font-bold text-emerald-300">
            <CheckCircle2 className="h-3 w-3" />
            FROZEN • LINE RESTORED
          </span>
        ) : (
          <span className="rounded border border-amber-500/40 bg-amber-500/15 px-2 py-0.5 font-mono text-[10px] font-bold text-amber-300 animate-pulse">
            LIVE COUNTER
          </span>
        )}
      </div>

      <div className="flex items-baseline gap-1 font-mono text-3xl font-extrabold text-emerald-400">
        <IndianRupee className="h-6 w-6 self-center" />
        <span>
          {Math.round(calc.downtimeSavedInr).toLocaleString("en-IN")}
        </span>
      </div>

      <p className="text-[11px] text-slate-400">
        vs. standard {baselineOemWaitHours}h OEM dispatch loss of{" "}
        <strong className="text-slate-200">{formatInr(oemBaselineTotal)}</strong>{" "}
        at{" "}
        <strong className="text-rose-300">
          {formatInr(sos.analysis.estimatedHourlyDowntimeInr)}/hr
        </strong>
      </p>

      <div className="grid grid-cols-2 gap-2 text-xs">
        <div className="rounded-lg border border-slate-800 bg-slate-950 p-2.5">
          <p className="text-[10px] uppercase text-slate-400">
            Rescue Elapsed
          </p>
          <p className="mt-0.5 font-mono font-bold text-slate-100">
            {formatCountdown(elapsedSeconds)}
          </p>
        </div>
        <div className="rounded-lg border border-slate-800 bg-slate-950 p-2.5">
          <p className="text-[10px] uppercase text-slate-400">
            Downtime Accrued
          </p>
          <p className="mt-0.5 font-mono font-bold text-rose-300">
            {formatInr(calc.downtimeExposedInr)}
          </p>
        </div>
      </div>
    </div>
  );
}
