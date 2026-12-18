"use client";

import React, { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import {
  AlertTriangle,
  ArrowLeft,
  CheckCircle2,
  ExternalLink,
  KeyRound,
  Loader2,
  MapPin,
  Radio,
  Truck,
} from "lucide-react";
import { AutoRestockCard } from "@/components/AutoRestockCard";
import { useClusterSync } from "@/components/ClusterProvider";
import { DowntimeCounter } from "@/components/DowntimeCounter";
import { RescueTimeline } from "@/components/RescueTimeline";
import { SwapChallanCard } from "@/components/SwapChallanCard";
import { formatZoneLabel } from "@/lib/geo";
import { getMatchSourceMeta } from "@/lib/format";
import type { SosRequest } from "@/types/partpulse";

interface SosDetailResponse {
  sos: SosRequest;
  downtimeMetrics: {
    baselineOemWaitHours: number;
    hourlyDowntimeInr: number;
    frozen: boolean;
    elapsedHours: number;
    downtimeExposedInr: number;
    downtimeSavedInr: number;
  };
}

export default function RescueCommandPage() {
  const params = useParams<{ sosId: string }>();
  const sosId = params.sosId;
  const { state: clusterState, refreshState } = useClusterSync();

  const [detail, setDetail] = useState<SosDetailResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [notFound, setNotFound] = useState(false);

  const [otpInput, setOtpInput] = useState("");
  const [actionBusy, setActionBusy] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);

  const fetchDetail = useCallback(async () => {
    if (!sosId) return;
    try {
      const res = await fetch(`/api/sos/${encodeURIComponent(sosId)}`, {
        cache: "no-store",
      });
      if (res.status === 404) {
        setNotFound(true);
        setLoading(false);
        return;
      }
      if (!res.ok) return;
      const json = (await res.json()) as SosDetailResponse;
      setDetail(json);
      setNotFound(false);
      setLoading(false);
    } catch {
      // Preserve last rendered state during brief network losses
    }
  }, [sosId]);

  useEffect(() => {
    void fetchDetail();
    const timer = setInterval(() => {
      void fetchDetail();
    }, 1500);
    return () => clearInterval(timer);
  }, [fetchDetail]);

  useEffect(() => {
    if (clusterState?.version) {
      void fetchDetail();
    }
  }, [clusterState?.version, fetchDetail]);

  const handleDispatchRunner = async () => {
    if (!detail) return;
    setActionError(null);
    setActionBusy(true);
    try {
      const res = await fetch(
        `/api/sos/${encodeURIComponent(detail.sos.sosId)}/dispatch`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({}),
        }
      );
      const json = (await res.json()) as { error?: string };
      if (!res.ok) {
        throw new Error(json.error || "Failed to dispatch runner");
      }
      await Promise.all([fetchDetail(), refreshState()]);
    } catch (err) {
      setActionError(
        err instanceof Error ? err.message : "Could not dispatch runner"
      );
    } finally {
      setActionBusy(false);
    }
  };

  const handleVerifyOtp = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!detail) return;
    setActionError(null);
    setActionBusy(true);
    try {
      const res = await fetch(
        `/api/sos/${encodeURIComponent(detail.sos.sosId)}/handoff`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ gateOtp: otpInput.trim() }),
        }
      );
      const json = (await res.json()) as { error?: string };
      if (!res.ok) {
        throw new Error(json.error || "OTP verification failed");
      }
      setOtpInput("");
      await Promise.all([fetchDetail(), refreshState()]);
    } catch (err) {
      setActionError(
        err instanceof Error ? err.message : "Gate OTP verification failed"
      );
    } finally {
      setActionBusy(false);
    }
  };

  if (loading) {
    return (
      <div className="flex min-h-[55vh] items-center justify-center">
        <div className="flex items-center gap-3 rounded-xl border border-slate-800 bg-slate-900 px-5 py-4 text-sm text-slate-300">
          <Radio className="h-5 w-5 animate-spin text-amber-400" />
          <span>Loading Rescue Command ({sosId})...</span>
        </div>
      </div>
    );
  }

  if (notFound || !detail) {
    return (
      <div className="mx-auto max-w-lg rounded-xl border border-rose-500/40 bg-slate-900 p-6 text-center">
        <AlertTriangle className="mx-auto h-8 w-8 text-rose-400" />
        <h1 className="mt-2 text-base font-bold text-slate-100">
          Rescue Record Not Found ({sosId})
        </h1>
        <p className="mt-1 text-xs text-slate-400">
          This SOS may have been cleared after a demo reset.
        </p>
        <Link
          href="/"
          className="mt-4 inline-block rounded-lg bg-amber-500 px-4 py-2 text-xs font-bold text-slate-950"
        >
          Back to Control Tower
        </Link>
      </div>
    );
  }

  const { sos, downtimeMetrics } = detail;

  return (
    <div className="space-y-5 pb-12">
      {/* Top Rescue Header */}
      <section className="no-print rounded-xl border border-slate-800 bg-slate-900 p-4">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <Link
              href="/"
              className="inline-flex items-center gap-1 text-xs font-semibold text-slate-400 hover:text-amber-300"
            >
              <ArrowLeft className="h-3.5 w-3.5" />
              <span>Control Tower</span>
            </Link>
            <div className="mt-2 flex flex-wrap items-center gap-2">
              <span className="rounded border border-amber-500/40 bg-amber-500/15 px-2 py-0.5 font-mono text-xs font-bold text-amber-300">
                {sos.sosId}
              </span>
              <span className="text-xs text-slate-400">
                {formatZoneLabel(sos.requesterZone)}
              </span>
              <span
                className={`rounded border px-2 py-0.5 font-mono text-[11px] font-bold ${
                  sos.status === "HANDED_OVER"
                    ? "border-emerald-400/60 bg-emerald-500/20 text-emerald-300"
                    : sos.status === "ESCALATED_TOURNIQUET"
                    ? "border-purple-400/60 bg-purple-500/20 text-purple-200"
                    : sos.status === "LOCKED" ||
                      sos.status === "RUNNER_DISPATCHED"
                    ? "border-sky-400/60 bg-sky-500/20 text-sky-200"
                    : "border-amber-400/60 bg-amber-500/20 text-amber-200"
                }`}
              >
                {sos.status}
              </span>
            </div>
            <h1 className="mt-1.5 text-lg font-bold text-slate-50">
              {sos.analysis.partName}{" "}
              <span className="font-mono text-sm font-semibold text-amber-300">
                ({sos.analysis.likelySku})
              </span>
            </h1>
            <p className="text-xs text-slate-400">
              Requested by <strong className="text-slate-200">{sos.requesterName}</strong>
              {sos.lockedByNodeName && (
                <>
                  {" "}
                  • Supplied by{" "}
                  <strong className="text-emerald-300">
                    {sos.lockedByNodeName}
                  </strong>
                </>
              )}
            </p>
          </div>

          {sos.brokenPartPhotoUrl ? (
            <img
              src={sos.brokenPartPhotoUrl}
              alt={sos.analysis.partName}
              className="h-20 w-28 rounded-lg border border-slate-800 bg-slate-950 object-contain"
            />
          ) : (
            <div className="flex h-20 w-28 items-center justify-center rounded-lg border border-slate-800 bg-slate-950 px-2 text-center font-mono text-[10px] text-slate-400">
              TEXT / VOICE SOS
            </div>
          )}
        </div>
      </section>

      {/* Timeline + Live Downtime Counter */}
      <section className="no-print grid gap-5 lg:grid-cols-12">
        <div className="lg:col-span-8">
          <RescueTimeline
            sos={sos}
            onCountdownExpired={() => {
              void fetchDetail();
            }}
          />
        </div>
        <div className="lg:col-span-4">
          <DowntimeCounter
            sos={sos}
            baselineOemWaitHours={downtimeMetrics.baselineOemWaitHours}
          />
        </div>
      </section>

      {actionError && (
        <div
          className="no-print flex items-center gap-2 rounded-xl border border-rose-500/50 bg-rose-500/15 p-3 text-xs font-medium text-rose-200"
          role="alert"
        >
          <AlertTriangle className="h-4 w-4 shrink-0 text-rose-400" />
          <span>{actionError}</span>
        </div>
      )}

      {/* Stage Action Panel */}
      <section className="no-print rounded-xl border border-slate-800 bg-slate-900 p-4">
        {(sos.status === "PINGING" || sos.status === "ESCALATED_TOURNIQUET") && (
          <div className="space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="text-sm font-bold uppercase tracking-wider text-slate-100">
                {sos.status === "ESCALATED_TOURNIQUET"
                  ? "Tourniquet Repair Shop Targets"
                  : "Awaiting Shelf-Snap Lock from Targeted Nodes"}
              </h2>
              <span className="font-mono text-xs text-slate-400">
                Click any node below to open its responder phone view
              </span>
            </div>

            <div className="grid gap-2.5 sm:grid-cols-2 lg:grid-cols-3">
              {sos.pingTargets.map((target) => {
                const sourceMeta = getMatchSourceMeta(target.matchSource);
                return (
                  <Link
                    key={target.nodeId}
                    href={`/node/${target.nodeId}`}
                    className="flex min-w-0 items-center justify-between gap-2 rounded-lg border border-slate-800 bg-slate-950 p-3 transition hover:border-amber-400"
                  >
                    <div className="min-w-0 flex-1 pr-2">
                      <p className="truncate text-xs font-bold text-slate-100">
                        {target.nodeName}
                      </p>
                      <p className="mt-0.5 flex flex-wrap items-center gap-1.5 font-mono text-[10px] text-slate-400">
                        <MapPin className="h-3 w-3 shrink-0 text-emerald-400" />
                        <span>{target.distanceKm.toFixed(2)} km</span>
                        <span>•</span>
                        <span className="text-sky-300">{target.matchedSku}</span>
                      </p>
                      <span
                        className={`mt-1.5 inline-block rounded border px-1.5 py-0.5 font-mono text-[9px] font-bold tracking-wide ${sourceMeta.badgeClass}`}
                      >
                        {sourceMeta.label}
                      </span>
                    </div>
                    <div className="flex shrink-0 items-center gap-1.5">
                      <span
                        className={`rounded px-1.5 py-0.5 font-mono text-[10px] font-bold ${
                          target.response === "DECLINED"
                            ? "bg-rose-500/20 text-rose-300"
                            : target.response === "EXPIRED"
                            ? "bg-slate-800 text-slate-400"
                            : target.isTourniquetTarget
                            ? "bg-purple-500/20 text-purple-200"
                            : "bg-amber-500/20 text-amber-300"
                        }`}
                      >
                        {target.response}
                      </span>
                      <ExternalLink className="h-3.5 w-3.5 text-slate-500" />
                    </div>
                  </Link>
                );
              })}
            </div>
          </div>
        )}

        {sos.status === "LOCKED" && (
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div>
              <h2 className="text-sm font-bold text-emerald-300">
                Swap Locked by {sos.lockedByNodeName} — Ready for Runner Dispatch
              </h2>
              <p className="mt-0.5 text-xs text-slate-400">
                Once the part leaves {sos.lockedByNodeName}&apos;s storeroom, dispatch the runner. Gate OTP is visible on{" "}
                <Link
                  href={`/node/${sos.lockedByNodeId}`}
                  className="font-mono text-amber-300 underline"
                >
                  /node/{sos.lockedByNodeId}
                </Link>
                .
              </p>
            </div>

            <button
              type="button"
              disabled={actionBusy}
              onClick={() => void handleDispatchRunner()}
              className="inline-flex items-center gap-2 rounded-lg bg-amber-500 px-5 py-2.5 text-sm font-bold text-slate-950 shadow-md shadow-amber-500/20 transition hover:bg-amber-400 cursor-pointer disabled:opacity-60"
            >
              {actionBusy ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" />
                  <span>Dispatching...</span>
                </>
              ) : (
                <>
                  <Truck className="h-4 w-4" />
                  <span>Dispatch Runner</span>
                </>
              )}
            </button>
          </div>
        )}

        {sos.status === "RUNNER_DISPATCHED" && (
          <form
            onSubmit={(e) => void handleVerifyOtp(e)}
            className="flex flex-wrap items-center justify-between gap-4"
          >
            <div>
              <h2 className="flex items-center gap-2 text-sm font-bold text-amber-300">
                <Truck className="h-4 w-4" />
                Runner En Route to {sos.requesterName} Gate
              </h2>
              <p className="mt-0.5 text-xs text-slate-400">
                Enter the 4-digit Gate OTP shown on{" "}
                <Link
                  href={`/node/${sos.lockedByNodeId}`}
                  className="font-mono text-amber-300 underline"
                >
                  {sos.lockedByNodeName}&apos;s mobile pass
                </Link>{" "}
                upon physical handoff to restore the line &amp; freeze downtime.
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <input
                type="text"
                inputMode="numeric"
                maxLength={4}
                value={otpInput}
                onChange={(e) =>
                  setOtpInput(e.target.value.replace(/\D/g, "").slice(0, 4))
                }
                placeholder="4-digit OTP"
                className="w-32 rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-center font-mono text-base font-bold tracking-widest text-amber-300 focus:border-amber-400 focus:outline-none"
              />
              <button
                type="submit"
                disabled={actionBusy || otpInput.length !== 4}
                className="inline-flex items-center gap-2 rounded-lg bg-emerald-500 px-4 py-2.5 text-xs font-extrabold text-slate-950 transition hover:bg-emerald-400 cursor-pointer disabled:opacity-50"
              >
                {actionBusy ? (
                  <>
                    <Loader2 className="h-4 w-4 animate-spin" />
                    <span>Verifying...</span>
                  </>
                ) : (
                  <>
                    <KeyRound className="h-4 w-4" />
                    <span>Verify 4-Digit Gate OTP</span>
                  </>
                )}
              </button>
            </div>
          </form>
        )}

        {sos.status === "HANDED_OVER" && (
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2.5">
              <CheckCircle2 className="h-6 w-6 text-emerald-400" />
              <div>
                <h2 className="text-sm font-bold text-emerald-300">
                  Gate OTP Verified — Machine Line Restored!
                </h2>
                <p className="text-xs text-slate-300">
                  Returnable Swap Challan {sos.challan?.challanNumber} completed at{" "}
                  {sos.challan?.otpVerifiedAt
                    ? new Date(sos.challan.otpVerifiedAt).toLocaleTimeString(
                        "en-IN"
                      )
                    : "gate"}
                  .
                </p>
              </div>
            </div>
            <span className="rounded border border-emerald-500/40 bg-emerald-500/15 px-3 py-1 font-mono text-xs font-bold text-emerald-300">
              DOWNTIME SAVED FROZEN
            </span>
          </div>
        )}
      </section>

      {/* Printable Swap Challan + OEM Auto-Restock */}
      {(sos.challan || sos.autoRestock) && (
        <section className="grid gap-5 lg:grid-cols-12 print:block">
          {sos.challan && (
            <div className="lg:col-span-7 print:w-full">
              <SwapChallanCard challan={sos.challan} sosId={sos.sosId} />
            </div>
          )}
          {sos.autoRestock && (
            <div className="lg:col-span-5 no-print">
              <AutoRestockCard order={sos.autoRestock} />
            </div>
          )}
        </section>
      )}
    </div>
  );
}
