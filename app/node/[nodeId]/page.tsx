"use client";

import React, { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import {
  AlertTriangle,
  ArrowRight,
  Camera,
  CheckCircle2,
  Factory,
  KeyRound,
  Loader2,
  MapPin,
  PackageCheck,
  Radio,
  ShieldCheck,
  Sparkles,
  Store,
  Truck,
  Wrench,
  XCircle,
} from "lucide-react";
import { useClusterSync } from "@/components/ClusterProvider";
import { NodeAlertBanner } from "@/components/NodeAlertBanner";
import { computeRescueBonusInr, formatInr } from "@/lib/format";
import { formatZoneLabel } from "@/lib/geo";
import type { ClusterNode, SosRequest } from "@/types/partpulse";

interface NodePollResponse {
  node: ClusterNode;
  targetedSos: SosRequest[];
  activeRescues: SosRequest[];
  lanUrl: string;
}

const SAMPLE_SHELF_SNAP_URL = "/samples/shelf-snap-bearing.png";

async function downscaleShelfFile(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error("Failed to read image"));
    reader.onload = () => {
      const img = new Image();
      img.onerror = () => reject(new Error("Failed to decode image"));
      img.onload = () => {
        const maxDim = 1024;
        let { width, height } = img;
        if (width > maxDim || height > maxDim) {
          const ratio = Math.min(maxDim / width, maxDim / height);
          width = Math.round(width * ratio);
          height = Math.round(height * ratio);
        }
        const canvas = document.createElement("canvas");
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext("2d");
        if (!ctx) {
          resolve(String(reader.result));
          return;
        }
        ctx.drawImage(img, 0, 0, width, height);
        resolve(canvas.toDataURL("image/jpeg", 0.85));
      };
      img.src = String(reader.result);
    };
    reader.readAsDataURL(file);
  });
}

export default function NodeMobilePage() {
  const params = useParams<{ nodeId: string }>();
  const nodeId = params.nodeId;
  const { state: clusterState, refreshState } = useClusterSync();

  const [data, setData] = useState<NodePollResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [notFound, setNotFound] = useState(false);

  const [shelfPhotos, setShelfPhotos] = useState<Record<string, string>>({});
  const [uploadingSosId, setUploadingSosId] = useState<string | null>(null);
  const [submittingSosId, setSubmittingSosId] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const fileInputsRef = useRef<Record<string, HTMLInputElement | null>>({});

  const fetchNodeData = useCallback(async () => {
    if (!nodeId) return;
    try {
      const res = await fetch(`/api/nodes/${encodeURIComponent(nodeId)}`, {
        cache: "no-store",
      });
      if (res.status === 404) {
        setNotFound(true);
        setLoading(false);
        return;
      }
      if (!res.ok) return;
      const json = (await res.json()) as NodePollResponse;
      setData(json);
      setNotFound(false);
      setLoading(false);
    } catch {
      // Keep prior state during transient network loss
    }
  }, [nodeId]);

  // 1.5s polling + immediate refetch whenever global SSE version ticks
  useEffect(() => {
    void fetchNodeData();
    const timer = setInterval(() => {
      void fetchNodeData();
    }, 1500);
    return () => clearInterval(timer);
  }, [fetchNodeData]);

  useEffect(() => {
    if (clusterState?.version) {
      void fetchNodeData();
    }
  }, [clusterState?.version, fetchNodeData]);

  const handleShelfFile = async (sosId: string, file?: File) => {
    if (!file) return;
    setActionError(null);
    setUploadingSosId(sosId);
    try {
      const dataUrl = await downscaleShelfFile(file);
      const res = await fetch("/api/uploads", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ dataUrl, prefix: "shelf" }),
      });
      if (!res.ok) {
        const err = (await res.json()) as { error?: string };
        throw new Error(err.error || "Shelf photo upload failed");
      }
      const uploaded = (await res.json()) as { url: string };
      setShelfPhotos((prev) => ({ ...prev, [sosId]: uploaded.url }));
    } catch (err) {
      setActionError(
        err instanceof Error ? err.message : "Could not upload shelf photo"
      );
    } finally {
      setUploadingSosId(null);
      const inp = fileInputsRef.current[sosId];
      if (inp) inp.value = "";
    }
  };

  const handleLockSwap = async (sosId: string) => {
    const shelfSnapPhotoUrl = shelfPhotos[sosId];
    if (!shelfSnapPhotoUrl) {
      setActionError(
        "Snap a shelf photo (or tap 'Use Sample Photo') before locking the swap."
      );
      return;
    }

    setActionError(null);
    setSubmittingSosId(sosId);
    try {
      const res = await fetch(`/api/sos/${encodeURIComponent(sosId)}/lock`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ nodeId, shelfSnapPhotoUrl }),
      });
      const json = (await res.json()) as { error?: string };
      if (!res.ok) {
        throw new Error(json.error || `Failed to lock swap (${res.status})`);
      }
      await Promise.all([fetchNodeData(), refreshState()]);
    } catch (err) {
      setActionError(
        err instanceof Error ? err.message : "Could not lock swap"
      );
      await fetchNodeData();
    } finally {
      setSubmittingSosId(null);
    }
  };

  const handleDecline = async (sosId: string) => {
    setActionError(null);
    setSubmittingSosId(sosId);
    try {
      const res = await fetch(`/api/sos/${encodeURIComponent(sosId)}/decline`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ nodeId }),
      });
      if (!res.ok) {
        const json = (await res.json()) as { error?: string };
        throw new Error(json.error || "Could not decline SOS");
      }
      await Promise.all([fetchNodeData(), refreshState()]);
    } catch (err) {
      setActionError(err instanceof Error ? err.message : "Decline failed");
    } finally {
      setSubmittingSosId(null);
    }
  };

  const handleDispatchRunner = async (sosId: string) => {
    setActionError(null);
    setSubmittingSosId(sosId);
    try {
      const res = await fetch(
        `/api/sos/${encodeURIComponent(sosId)}/dispatch`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ nodeId }),
        }
      );
      if (!res.ok) {
        const json = (await res.json()) as { error?: string };
        throw new Error(json.error || "Could not dispatch runner");
      }
      await Promise.all([fetchNodeData(), refreshState()]);
    } catch (err) {
      setActionError(
        err instanceof Error ? err.message : "Runner dispatch failed"
      );
    } finally {
      setSubmittingSosId(null);
    }
  };

  if (loading) {
    return (
      <div className="flex min-h-[55vh] items-center justify-center">
        <div className="flex items-center gap-3 rounded-xl border border-slate-800 bg-slate-900 px-5 py-4 text-sm text-slate-300">
          <Radio className="h-5 w-5 animate-spin text-amber-400" />
          <span>Connecting to Nagpur MIDC Node...</span>
        </div>
      </div>
    );
  }

  if (notFound || !data) {
    return (
      <div className="mx-auto max-w-lg rounded-xl border border-rose-500/40 bg-slate-900 p-6 text-center">
        <AlertTriangle className="mx-auto h-8 w-8 text-rose-400" />
        <h1 className="mt-2 text-base font-bold text-slate-100">
          Node Not Found ({nodeId})
        </h1>
        <p className="mt-1 text-xs text-slate-400">
          Return to the Control Tower to scan a valid factory, dealer, or repair shop QR code.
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

  const { node, targetedSos, activeRescues } = data;
  const hasShield =
    Boolean(node.priorityShieldUntil) &&
    new Date(node.priorityShieldUntil as string).getTime() > Date.now();

  return (
    <div className="mx-auto max-w-2xl space-y-4 pb-12">
      {/* Node Identity Card */}
      <section className="rounded-xl border border-slate-800 bg-slate-900 p-4">
        <div className="flex items-start justify-between gap-3">
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <span className="rounded border border-amber-500/40 bg-amber-500/15 px-2 py-0.5 font-mono text-[11px] font-bold text-amber-300">
                {node.shortCode} • {node.kind}
              </span>
              <span className="text-xs text-slate-400">
                {formatZoneLabel(node.zone)}
              </span>
              {hasShield && (
                <span className="inline-flex items-center gap-1 rounded border border-emerald-500/40 bg-emerald-500/15 px-2 py-0.5 font-mono text-[10px] font-bold text-emerald-300">
                  <ShieldCheck className="h-3 w-3" />
                  PRIORITY SHIELD
                </span>
              )}
            </div>
            <h1 className="mt-1.5 text-lg font-bold text-slate-50">
              {node.name}
            </h1>
            <p className="mt-0.5 flex items-center gap-1 text-xs text-slate-400">
              <MapPin className="h-3.5 w-3.5 shrink-0 text-slate-500" />
              <span>
                {node.plotAddress} • Contact: {node.contactPerson}
              </span>
            </p>
          </div>

          <div className="rounded-lg border border-slate-800 bg-slate-950 p-2.5">
            {node.kind === "FACTORY" ? (
              <Factory className="h-5 w-5 text-emerald-400" />
            ) : node.kind === "DEALER" ? (
              <Store className="h-5 w-5 text-sky-400" />
            ) : (
              <Wrench className="h-5 w-5 text-purple-400" />
            )}
          </div>
        </div>
      </section>

      {/* Audible Chime & Perks Banner */}
      <NodeAlertBanner
        nodeKind={node.kind}
        targetedSos={targetedSos}
        priorityShieldUntil={node.priorityShieldUntil}
      />

      {actionError && (
        <div
          className="flex items-center gap-2 rounded-xl border border-rose-500/50 bg-rose-500/15 p-3 text-xs font-medium text-rose-200"
          role="alert"
        >
          <AlertTriangle className="h-4 w-4 shrink-0 text-rose-400" />
          <span>{actionError}</span>
        </div>
      )}

      {/* Targeted Incoming SOS Cards */}
      {targetedSos.map((sos) => {
        const myPing = sos.pingTargets.find((t) => t.nodeId === node.nodeId);
        const shelfPhoto = shelfPhotos[sos.sosId];
        const rescueBonus = computeRescueBonusInr(
          sos.analysis.estimatedUnitPriceInr
        );
        const isUploading = uploadingSosId === sos.sosId;
        const isSubmitting = submittingSosId === sos.sosId;

        return (
          <section
            key={sos.sosId}
            className="space-y-4 rounded-xl border-2 border-amber-500/70 bg-slate-900 p-4 shadow-lg shadow-amber-500/10"
          >
            <div className="flex flex-wrap items-start justify-between gap-2">
              <div>
                <span className="font-mono text-[11px] font-bold text-amber-400">
                  {sos.sosId} • {myPing ? `${myPing.distanceKm.toFixed(2)} km away` : "Nearby"}
                </span>
                <h2 className="text-base font-bold text-slate-50">
                  {sos.analysis.partName}
                </h2>
                <p className="text-xs text-slate-300">
                  Requester: <strong>{sos.requesterName}</strong>
                </p>
              </div>
              <div className="rounded-lg border border-rose-500/40 bg-rose-500/10 px-2.5 py-1.5 text-right">
                <p className="text-[10px] font-semibold uppercase text-rose-300">
                  Line Stopped
                </p>
                <p className="font-mono text-sm font-bold text-rose-300">
                  {formatInr(sos.analysis.estimatedHourlyDowntimeInr)}/hr
                </p>
              </div>
            </div>

            <div className="grid gap-3 sm:grid-cols-12">
              <div className="min-w-0 sm:col-span-5 overflow-hidden rounded-lg border border-slate-800 bg-slate-950">
                {sos.brokenPartPhotoUrl ? (
                  <img
                    src={sos.brokenPartPhotoUrl}
                    alt={`Broken ${sos.analysis.partName}`}
                    className="h-36 w-full object-contain"
                  />
                ) : (
                  <div className="flex h-36 flex-col items-center justify-center px-3 text-center text-[11px] text-slate-400">
                    <span className="font-mono font-bold text-amber-300">
                      {sos.analysis.likelySku}
                    </span>
                    <span className="mt-1">Voice / Text SOS (no photo)</span>
                  </div>
                )}
              </div>

              <div className="min-w-0 sm:col-span-7 space-y-2 text-xs">
                <div className="rounded-lg border border-slate-800 bg-slate-950 p-2.5">
                  <div className="flex flex-wrap items-center justify-between gap-1">
                    <p className="text-[10px] uppercase tracking-wider text-slate-400">
                      Your Matched Stock SKU
                    </p>
                    {myPing?.matchSource === "SHADOW_INDEX" && (
                      <span className="rounded border border-cyan-400/60 bg-cyan-500/15 px-1.5 py-0.5 font-mono text-[9px] font-bold text-cyan-300">
                        SHADOW INDEX
                      </span>
                    )}
                  </div>
                  <p className="mt-0.5 font-mono text-sm font-bold text-emerald-300">
                    {myPing?.matchedSku ?? sos.analysis.likelySku}
                  </p>
                  <p className="mt-0.5 text-[11px] text-slate-400">
                    Requested: {sos.analysis.likelySku} • {sos.analysis.dimensions}
                  </p>
                </div>

                {sos.voiceNoteText && (
                  <div className="rounded-lg border border-slate-800 bg-slate-950 p-2.5">
                    <p className="text-[10px] uppercase tracking-wider text-slate-400">
                      Technician Note
                    </p>
                    <p className="mt-0.5 italic text-slate-200">
                      &ldquo;{sos.voiceNoteText}&rdquo;
                    </p>
                  </div>
                )}

                <div className="flex items-center justify-between rounded-lg border border-amber-500/30 bg-amber-500/10 px-2.5 py-1.5">
                  <span className="font-semibold text-amber-300">
                    Your Rescue Bonus (18%)
                  </span>
                  <span className="font-mono text-sm font-bold text-amber-300">
                    +{formatInr(rescueBonus)}
                  </span>
                </div>
              </div>
            </div>

            {/* Shelf-Snap Capture Block */}
            <div className="rounded-lg border border-slate-800 bg-slate-950 p-3">
              <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
                <span className="text-xs font-bold text-slate-200">
                  Shelf-Snap Verification Photo
                </span>
                <button
                  type="button"
                  onClick={() => {
                    setActionError(null);
                    setShelfPhotos((prev) => ({
                      ...prev,
                      [sos.sosId]: SAMPLE_SHELF_SNAP_URL,
                    }));
                  }}
                  className="inline-flex items-center gap-1 rounded border border-slate-700 bg-slate-900 px-2 py-1 text-[11px] font-semibold text-amber-300 hover:border-amber-400 cursor-pointer"
                >
                  <Sparkles className="h-3 w-3" />
                  Use Sample Photo
                </button>
              </div>

              {shelfPhoto ? (
                <div className="relative mb-2.5 overflow-hidden rounded-lg border border-emerald-500/40 bg-slate-900">
                  <img
                    src={shelfPhoto}
                    alt="Shelf-Snap verification"
                    className="h-36 w-full object-contain"
                  />
                  <span className="absolute left-2 top-2 inline-flex items-center gap-1 rounded bg-slate-950/90 px-2 py-0.5 font-mono text-[10px] font-bold text-emerald-300">
                    <CheckCircle2 className="h-3 w-3" />
                    SHELF-SNAP READY
                  </span>
                </div>
              ) : (
                <p className="mb-2.5 text-[11px] text-slate-400">
                  Snap a quick photo of the part on your shelf (or tap &ldquo;Use Sample Photo&rdquo;) to lock the Returnable Swap Challan.
                </p>
              )}

              <input
                ref={(el) => {
                  fileInputsRef.current[sos.sosId] = el;
                }}
                type="file"
                accept="image/*"
                capture="environment"
                onChange={(e) =>
                  void handleShelfFile(sos.sosId, e.target.files?.[0])
                }
                className="hidden"
              />

              <button
                type="button"
                disabled={isUploading}
                onClick={() => fileInputsRef.current[sos.sosId]?.click()}
                className="inline-flex w-full items-center justify-center gap-2 rounded-lg border border-slate-700 bg-slate-900 px-3 py-2 text-xs font-semibold text-slate-100 hover:border-amber-400 cursor-pointer disabled:opacity-50"
              >
                <Camera className="h-4 w-4 text-amber-400" />
                <span>
                  {isUploading
                    ? "Uploading Shelf-Snap..."
                    : shelfPhoto
                    ? "Retake Shelf Photo"
                    : "Snap / Upload Shelf Photo"}
                </span>
              </button>
            </div>

            {/* Lock & Pass Actions */}
            <div className="grid gap-2.5 sm:grid-cols-3">
              <button
                type="button"
                disabled={isSubmitting || isUploading}
                onClick={() => void handleLockSwap(sos.sosId)}
                className="sm:col-span-2 flex items-center justify-center gap-2 rounded-lg bg-emerald-500 px-4 py-3 text-sm font-extrabold text-slate-950 shadow-lg shadow-emerald-500/20 transition hover:bg-emerald-400 cursor-pointer disabled:opacity-60"
              >
                {isSubmitting ? (
                  <>
                    <Loader2 className="h-4 w-4 animate-spin" />
                    <span>Locking Swap...</span>
                  </>
                ) : (
                  <>
                    <CheckCircle2 className="h-5 w-5" />
                    <span>YES, I HAVE IT — LOCK SWAP</span>
                  </>
                )}
              </button>

              <button
                type="button"
                disabled={isSubmitting}
                onClick={() => void handleDecline(sos.sosId)}
                className="flex items-center justify-center gap-1.5 rounded-lg border border-slate-700 bg-slate-950 px-3 py-3 text-xs font-bold text-slate-300 transition hover:border-rose-400 hover:text-rose-300 cursor-pointer disabled:opacity-50"
              >
                <XCircle className="h-4 w-4" />
                <span>PASS / NOT IN STOCK</span>
              </button>
            </div>
          </section>
        );
      })}

      {/* Confirmed / Locked Swap Cards */}
      {activeRescues.map((sos) => (
        <section
          key={`locked-${sos.sosId}`}
          className="space-y-3 rounded-xl border-2 border-emerald-500/60 bg-slate-900 p-4"
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <span className="inline-flex items-center gap-1 rounded border border-emerald-500/40 bg-emerald-500/15 px-2 py-0.5 font-mono text-[10px] font-bold text-emerald-300">
                <CheckCircle2 className="h-3 w-3" />
                SWAP LOCKED • {sos.status}
              </span>
              <h2 className="mt-1 text-base font-bold text-slate-50">
                Challan {sos.challan?.challanNumber}
              </h2>
              <p className="text-xs text-slate-400">
                For {sos.requesterName} • {sos.challan?.lentSku}
              </p>
            </div>

            {sos.challan?.gateOtp && (
              <div className="rounded-lg border border-amber-400/60 bg-amber-500/15 px-3.5 py-2 text-center">
                <p className="flex items-center justify-center gap-1 text-[10px] font-bold uppercase tracking-wider text-amber-300">
                  <KeyRound className="h-3 w-3" />
                  Gate OTP
                </p>
                <p className="font-mono text-2xl font-extrabold tracking-widest text-amber-300">
                  {sos.challan.gateOtp}
                </p>
              </div>
            )}
          </div>

          <div className="grid gap-2.5 sm:grid-cols-3 text-xs">
            <div className="rounded-lg border border-slate-800 bg-slate-950 p-2.5">
              <p className="text-[10px] uppercase text-slate-400">Rescue Bonus</p>
              <p className="mt-0.5 font-mono text-sm font-bold text-emerald-400">
                +{formatInr(sos.challan?.rescueBonusInr ?? 0)} (18%)
              </p>
            </div>
            <div className="rounded-lg border border-slate-800 bg-slate-950 p-2.5">
              <p className="text-[10px] uppercase text-slate-400">Priority Shield</p>
              <p className="mt-0.5 font-semibold text-emerald-300">
                Granted (30 Days)
              </p>
            </div>
            <div className="rounded-lg border border-slate-800 bg-slate-950 p-2.5">
              <p className="text-[10px] uppercase text-slate-400">Auto-Restock</p>
              <p className="mt-0.5 font-mono font-semibold text-sky-300">
                {sos.autoRestock?.orderId ?? "PENDING"}
              </p>
            </div>
          </div>

          {sos.autoRestock && (
            <div className="flex items-center gap-2 rounded-lg border border-sky-500/30 bg-sky-500/10 px-3 py-2 text-xs text-sky-200">
              <PackageCheck className="h-4 w-4 shrink-0 text-sky-400" />
              <span>{sos.autoRestock.etaLabel}</span>
            </div>
          )}

          <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
            {sos.status === "LOCKED" ? (
              <button
                type="button"
                disabled={submittingSosId === sos.sosId}
                onClick={() => void handleDispatchRunner(sos.sosId)}
                className="inline-flex items-center gap-2 rounded-lg bg-amber-500 px-4 py-2 text-xs font-bold text-slate-950 transition hover:bg-amber-400 cursor-pointer disabled:opacity-60"
              >
                {submittingSosId === sos.sosId ? (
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
            ) : (
              <span className="inline-flex items-center gap-1.5 rounded-md border border-emerald-500/40 bg-emerald-500/15 px-3 py-1.5 font-mono text-[11px] font-bold text-emerald-300">
                <Truck className="h-3.5 w-3.5" />
                {sos.status === "HANDED_OVER"
                  ? "HANDED OVER • LINE RESTORED"
                  : "RUNNER EN ROUTE TO GATE"}
              </span>
            )}

            <Link
              href={`/rescue/${sos.sosId}`}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-xs font-bold text-amber-300 transition hover:border-amber-400"
            >
              <span>Open Rescue Command</span>
              <ArrowRight className="h-3.5 w-3.5" />
            </Link>
          </div>
        </section>
      ))}

      {/* Idle State + Local Stock Snapshot */}
      {targetedSos.length === 0 && activeRescues.length === 0 && (
        <section className="rounded-xl border border-slate-800 bg-slate-900/90 p-5 text-center">
          <Radio className="mx-auto h-7 w-7 text-emerald-400" />
          <h2 className="mt-2 text-sm font-bold text-slate-100">
            Standing By — Polling Nagpur MIDC Ring (1.5s)
          </h2>
          <p className="mt-1 text-xs text-slate-400">
            No active SOS currently targets {node.shortCode}. Keep alerts armed above; you will chime instantly when a nearby SME within 5 km needs your spares.
          </p>

          <div className="mt-4 text-left">
            <p className="mb-1.5 text-[11px] font-semibold uppercase tracking-wider text-slate-400">
              Registered Shelf Stock ({node.publicInventory.length} items)
            </p>
            <div className="grid gap-1.5 sm:grid-cols-2">
              {node.publicInventory.map((item) => (
                <div
                  key={`${item.sku}-${item.binLocation}`}
                  className="flex items-center justify-between rounded border border-slate-800 bg-slate-950 px-2.5 py-1.5 text-xs"
                >
                  <span className="font-mono font-semibold text-slate-200">
                    {item.sku}
                  </span>
                  <span className="font-mono text-emerald-400">
                    Qty {item.qty}
                  </span>
                </div>
              ))}
            </div>
          </div>
        </section>
      )}
    </div>
  );
}
