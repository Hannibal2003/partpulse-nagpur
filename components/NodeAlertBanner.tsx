"use client";

import React, { useCallback, useEffect, useRef, useState } from "react";
import {
  BadgeIndianRupee,
  BellRing,
  PackageCheck,
  ShieldCheck,
  Volume2,
  VolumeX,
} from "lucide-react";
import { computeRescueBonusInr, formatInr } from "@/lib/format";
import type { NodeKind, SosRequest } from "@/types/partpulse";

interface NodeAlertBannerProps {
  nodeKind: NodeKind;
  targetedSos: SosRequest[];
  priorityShieldUntil: string | null;
}

function playIndustrialChime(ctx: AudioContext, tones: number[]) {
  const start = ctx.currentTime;
  tones.forEach((freq, idx) => {
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = "triangle";
    osc.frequency.setValueAtTime(freq, start + idx * 0.16);

    gain.gain.setValueAtTime(0.001, start + idx * 0.16);
    gain.gain.exponentialRampToValueAtTime(0.24, start + idx * 0.16 + 0.02);
    gain.gain.exponentialRampToValueAtTime(0.001, start + idx * 0.16 + 0.14);

    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(start + idx * 0.16);
    osc.stop(start + idx * 0.16 + 0.15);
  });
}

export function NodeAlertBanner({
  nodeKind,
  targetedSos,
  priorityShieldUntil,
}: NodeAlertBannerProps) {
  const [armed, setArmed] = useState(false);
  const audioCtxRef = useRef<AudioContext | null>(null);
  const seenSosIdsRef = useRef<Set<string>>(new Set());

  const ensureAudioContext = useCallback(async () => {
    const AudioCtor =
      window.AudioContext ??
      (window as unknown as { webkitAudioContext?: typeof AudioContext })
        .webkitAudioContext;
    if (!AudioCtor) return null;
    if (!audioCtxRef.current) {
      audioCtxRef.current = new AudioCtor();
    }
    if (audioCtxRef.current.state === "suspended") {
      await audioCtxRef.current.resume();
    }
    return audioCtxRef.current;
  }, []);

  const triggerChime = useCallback(
    async (pattern: number[] = [880, 1175, 880, 1175]) => {
      try {
        const ctx = await ensureAudioContext();
        if (ctx) {
          playIndustrialChime(ctx, pattern);
        }
        if (typeof navigator !== "undefined" && "vibrate" in navigator) {
          navigator.vibrate([220, 100, 220, 100, 300]);
        }
      } catch {
        // Ignore audio restrictions if browser blocked playback
      }
    },
    [ensureAudioContext]
  );

  const handleArmAlerts = async () => {
    await triggerChime([587, 880]);
    setArmed(true);
    for (const sos of targetedSos) {
      seenSosIdsRef.current.add(sos.sosId);
    }
  };

  useEffect(() => {
    if (!armed) return;
    let hasNewAlert = false;
    for (const sos of targetedSos) {
      if (!seenSosIdsRef.current.has(sos.sosId)) {
        seenSosIdsRef.current.add(sos.sosId);
        hasNewAlert = true;
      }
    }
    if (hasNewAlert) {
      void triggerChime([880, 1175, 880, 1175]);
    }
  }, [armed, targetedSos, triggerChime]);

  const activeShield =
    Boolean(priorityShieldUntil) &&
    new Date(priorityShieldUntil as string).getTime() > Date.now();

  const firstBonus = targetedSos[0]
    ? computeRescueBonusInr(targetedSos[0].analysis.estimatedUnitPriceInr)
    : null;

  return (
    <div className="space-y-3">
      {/* On-Duty Audio Arm Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-800 bg-slate-900 p-3.5">
        <div className="flex items-center gap-2.5">
          {armed ? (
            <Volume2 className="h-5 w-5 text-emerald-400" />
          ) : (
            <VolumeX className="h-5 w-5 text-amber-400" />
          )}
          <div>
            <p className="text-xs font-bold text-slate-100">
              {armed
                ? "On-Duty • Audible SOS Chime Armed"
                : "Mobile Audio Alerts Locked by Browser"}
            </p>
            <p className="text-[11px] text-slate-400">
              {armed
                ? "Chime & vibration fire automatically on incoming targeted pings"
                : "Tap once to unlock chime & haptic vibration on this device"}
            </p>
          </div>
        </div>

        {!armed ? (
          <button
            type="button"
            onClick={() => void handleArmAlerts()}
            className="w-full rounded-lg bg-amber-500 px-4 py-2 text-xs font-bold text-slate-950 shadow-md shadow-amber-500/20 transition hover:bg-amber-400 cursor-pointer sm:w-auto"
          >
            Tap to Go On-Duty &amp; Arm Audio Chime
          </button>
        ) : (
          <button
            type="button"
            onClick={() => void triggerChime([880, 1175])}
            className="rounded-lg border border-emerald-500/40 bg-emerald-500/15 px-3 py-1.5 font-mono text-[11px] font-bold text-emerald-300 hover:bg-emerald-500/25 cursor-pointer"
          >
            TEST CHIME
          </button>
        )}
      </div>

      {/* High-Contrast Strobe Banner when targeted */}
      {targetedSos.length > 0 && (
        <div className="rounded-xl border-2 border-amber-400 bg-gradient-to-r from-amber-500/25 via-rose-500/20 to-amber-500/25 p-3.5 shadow-lg shadow-amber-500/15">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2.5">
              <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-amber-400 text-slate-950 animate-pulse">
                <BellRing className="h-5 w-5" />
              </div>
              <div>
                <p className="font-mono text-xs font-extrabold uppercase tracking-wider text-amber-300">
                  INCOMING TARGETED SOS ({targetedSos.length})
                </p>
                <p className="text-xs text-slate-100">
                  {nodeKind === "REPAIR_SHOP"
                    ? "Tourniquet Escalation — Tested Temporary Donor Requested!"
                    : "Nearby factory line stopped within 5 km — Respond immediately!"}
                </p>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Incentive Perks Strip */}
      <div className="grid gap-2 sm:grid-cols-3">
        <div className="flex items-center gap-2 rounded-lg border border-amber-500/40 bg-amber-500/10 px-3 py-2">
          <BadgeIndianRupee className="h-4 w-4 shrink-0 text-amber-400" />
          <div className="text-xs">
            <p className="font-bold text-amber-300">
              18% Rescue Bonus
              {firstBonus !== null ? ` (+${formatInr(firstBonus)})` : ""}
            </p>
            <p className="text-[10px] text-amber-200/80">
              Credited on Returnable Swap
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2 rounded-lg border border-emerald-500/40 bg-emerald-500/10 px-3 py-2">
          <ShieldCheck className="h-4 w-4 shrink-0 text-emerald-400" />
          <div className="text-xs">
            <p className="font-bold text-emerald-300">
              {activeShield ? "30-Day Priority Shield ACTIVE" : "30-Day Priority Shield"}
            </p>
            <p className="text-[10px] text-emerald-200/80">
              2x SOS priority &amp; 0% surcharge
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2 rounded-lg border border-sky-500/40 bg-sky-500/10 px-3 py-2">
          <PackageCheck className="h-4 w-4 shrink-0 text-sky-400" />
          <div className="text-xs">
            <p className="font-bold text-sky-300">
              {nodeKind === "REPAIR_SHOP"
                ? "48h Donor Return Protected"
                : "Auto-Restock Guaranteed"}
            </p>
            <p className="text-[10px] text-sky-200/80">
              {nodeKind === "REPAIR_SHOP"
                ? "Backed by Returnable Challan"
                : "OEM part shipped to your gate"}
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}
