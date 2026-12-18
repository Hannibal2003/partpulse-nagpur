"use client";

import React, { useMemo, useState } from "react";
import Link from "next/link";
import {
  AlertTriangle,
  ArrowRight,
  CheckCircle2,
  Cpu,
  Factory,
  IndianRupee,
  Loader2,
  MapPin,
  Radar,
  Siren,
  Sparkles,
} from "lucide-react";
import { useClusterSync } from "@/components/ClusterProvider";
import { CoinScaleCamera } from "@/components/CoinScaleCamera";
import { VoiceNoteInput } from "@/components/VoiceNoteInput";
import { formatInr } from "@/lib/format";
import { formatZoneLabel } from "@/lib/geo";
import type { PartAnalysisResult, SosRequest } from "@/types/partpulse";

export default function TechnicianSosPage() {
  const { state, refreshState } = useClusterSync();

  const factoryNodes = useMemo(
    () => state?.nodes.filter((n) => n.kind === "FACTORY") ?? [],
    [state]
  );

  const [requesterNodeId, setRequesterNodeId] = useState<string>("fac-hingna-01");
  const [machineTag, setMachineTag] = useState<string>("CNC Lathe");
  const [photoUrl, setPhotoUrl] = useState<string>("");
  const [imageDataUrl, setImageDataUrl] = useState<string | undefined>(undefined);
  const [sampleHint, setSampleHint] = useState<string | undefined>(undefined);
  const [coinScaleUsed, setCoinScaleUsed] = useState<boolean>(true);
  const [voiceNoteText, setVoiceNoteText] = useState<string>(
    "CNC spindle bearing 6205 tutla aahe, machine band aahe"
  );

  const [analyzing, setAnalyzing] = useState(false);
  const [analysis, setAnalysis] = useState<PartAnalysisResult | null>(null);
  const [broadcasting, setBroadcasting] = useState(false);
  const [createdSos, setCreatedSos] = useState<SosRequest | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const selectedFactory =
    factoryNodes.find((n) => n.nodeId === requesterNodeId) ?? factoryNodes[0];

  const handleAnalyzePart = async () => {
    setErrorMsg(null);
    setAnalysis(null);
    setCreatedSos(null);
    setAnalyzing(true);
    try {
      const res = await fetch("/api/analyze-part", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          imageDataUrl: imageDataUrl || undefined,
          imageUrl: photoUrl || undefined,
          voiceNote: voiceNoteText,
          coinScaleUsed,
          machineTag,
          sampleHint,
        }),
      });
      if (!res.ok) {
        const err = (await res.json()) as { error?: string };
        throw new Error(err.error || "Part analysis failed");
      }
      const result = (await res.json()) as PartAnalysisResult;
      setAnalysis(result);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Could not analyze part");
    } finally {
      setAnalyzing(false);
    }
  };

  const handleBroadcastSos = async () => {
    if (!analysis) return;
    setErrorMsg(null);
    setBroadcasting(true);
    try {
      const res = await fetch("/api/sos", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          requesterNodeId,
          brokenPartPhotoUrl: photoUrl || "",
          coinScaleUsed,
          voiceNoteText,
          analysis,
        }),
      });
      if (!res.ok) {
        const err = (await res.json()) as { error?: string };
        throw new Error(err.error || "SOS broadcast failed");
      }
      const data = (await res.json()) as { sos: SosRequest };
      setCreatedSos(data.sos);
      await refreshState();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Broadcast failed");
    } finally {
      setBroadcasting(false);
    }
  };

  return (
    <div className="mx-auto max-w-4xl space-y-5 pb-12">
      {/* Page Hero */}
      <section className="rounded-xl border border-amber-500/30 bg-gradient-to-br from-slate-900 via-slate-900 to-amber-950/20 p-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="flex h-11 w-11 items-center justify-center rounded-xl border border-amber-500/50 bg-amber-500/15 text-amber-400">
              <Siren className="h-6 w-6" />
            </div>
            <div>
              <h1 className="text-lg font-bold text-slate-50">
                Technician SOS — Line-Stopper Dispatch
              </h1>
              <p className="text-xs text-slate-400">
                Snap broken part + voice note → AI match → Targeted Ping to Top 5 nodes within 5 km
              </p>
            </div>
          </div>

          <span className="rounded-md border border-slate-700 bg-slate-950 px-2.5 py-1 font-mono text-[11px] text-amber-300">
            Timer: {state?.demoConfig.demoSpeedMode ? "15s DEMO SPEED" : "7m (420s)"}
          </span>
        </div>

        {/* Requester Factory & Machine Selection */}
        <div className="mt-4 grid gap-3 sm:grid-cols-2">
          <div className="min-w-0">
            <label
              htmlFor="requester-factory"
              className="mb-1 flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-slate-400"
            >
              <Factory className="h-3.5 w-3.5 text-emerald-400" />
              Requesting Factory
            </label>
            <select
              id="requester-factory"
              value={requesterNodeId}
              onChange={(e) => {
                const nextId = e.target.value;
                setRequesterNodeId(nextId);
                setAnalysis(null);
                setCreatedSos(null);
                setErrorMsg(null);
                const found = factoryNodes.find((n) => n.nodeId === nextId);
                if (found?.machineDna[0]) {
                  setMachineTag(found.machineDna[0]);
                }
              }}
              className="w-full max-w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-xs font-medium text-slate-100 focus:border-amber-400 focus:outline-none"
            >
              {factoryNodes.map((n) => (
                <option key={n.nodeId} value={n.nodeId}>
                  {n.shortCode} — {n.name} ({formatZoneLabel(n.zone)})
                </option>
              ))}
            </select>
          </div>

          <div className="min-w-0">
            <label
              htmlFor="machine-tag"
              className="mb-1 flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-slate-400"
            >
              <Cpu className="h-3.5 w-3.5 text-amber-400" />
              Machine Down
            </label>
            <select
              id="machine-tag"
              value={machineTag}
              onChange={(e) => {
                setMachineTag(e.target.value);
                setAnalysis(null);
                setCreatedSos(null);
                setErrorMsg(null);
              }}
              className="w-full max-w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-xs font-medium text-slate-100 focus:border-amber-400 focus:outline-none"
            >
              {Array.from(
                new Set([
                  ...(selectedFactory?.machineDna ?? []),
                  "CNC Lathe",
                  "Hydraulic Press",
                  "50HP Compressor",
                  "Injection Molder",
                ])
              ).map((tag) => (
                <option key={tag} value={tag}>
                  {tag}
                </option>
              ))}
            </select>
          </div>
        </div>
      </section>

      {/* Inputs Grid */}
      <div className="grid gap-4 lg:grid-cols-2">
        <div className="min-w-0">
          <CoinScaleCamera
            photoUrl={photoUrl}
            coinScaleUsed={coinScaleUsed}
            onToggleCoinScale={setCoinScaleUsed}
            onPhotoReady={({ photoUrl: url, imageDataUrl: dUrl, sampleHint: hint }) => {
              setPhotoUrl(url);
              setImageDataUrl(dUrl);
              setSampleHint(hint);
              setAnalysis(null);
              setCreatedSos(null);
              setErrorMsg(null);
            }}
            onClearPhoto={() => {
              setPhotoUrl("");
              setImageDataUrl(undefined);
              setSampleHint(undefined);
              setAnalysis(null);
              setCreatedSos(null);
              setErrorMsg(null);
            }}
          />
        </div>

        <div className="min-w-0">
          <VoiceNoteInput
            value={voiceNoteText}
            onChange={(nextValue) => {
              setVoiceNoteText(nextValue);
              setAnalysis(null);
              setCreatedSos(null);
              setErrorMsg(null);
            }}
            onSelectPreset={({ text, isBearing }) => {
              setVoiceNoteText(text);
              setAnalysis(null);
              setCreatedSos(null);
              setErrorMsg(null);
              if (!isBearing && photoUrl.includes("broken-bearing-6205")) {
                setPhotoUrl("");
                setImageDataUrl(undefined);
                setSampleHint(undefined);
              }
            }}
          />
        </div>
      </div>

      {/* Analyze Action */}
      <section className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-800 bg-slate-900/90 p-4">
        <div className="text-xs text-slate-300">
          <span className="font-semibold text-slate-100">Ready to identify?</span>{" "}
          Gemini matches dimensions, cross-brand equivalents &amp; hourly line loss.
        </div>

        <button
          type="button"
          disabled={analyzing}
          onClick={() => void handleAnalyzePart()}
          className="inline-flex w-full items-center justify-center gap-2 rounded-lg bg-amber-500 px-5 py-2.5 text-sm font-bold text-slate-950 shadow-md shadow-amber-500/20 transition hover:bg-amber-400 cursor-pointer disabled:opacity-60 sm:w-auto"
        >
          {analyzing ? (
            <>
              <Loader2 className="h-4 w-4 animate-spin" />
              <span>Analyzing Part &amp; Scale...</span>
            </>
          ) : (
            <>
              <Sparkles className="h-4 w-4" />
              <span>Analyze Broken Part</span>
            </>
          )}
        </button>
      </section>

      {errorMsg && (
        <div
          className="flex items-center gap-2 rounded-xl border border-rose-500/40 bg-rose-500/10 p-3 text-xs text-rose-300"
          role="alert"
        >
          <AlertTriangle className="h-4 w-4 shrink-0" />
          <span>{errorMsg}</span>
        </div>
      )}

      {/* AI Analysis Result & Broadcast Trigger */}
      {analysis && (
        <section className="space-y-4 rounded-xl border border-emerald-500/40 bg-slate-900 p-4">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <div className="flex items-center gap-2">
                <span className="rounded border border-emerald-500/40 bg-emerald-500/15 px-2 py-0.5 font-mono text-[10px] font-bold text-emerald-300">
                  {analysis.category} • {Math.round(analysis.confidence * 100)}% CONFIDENCE
                </span>
                <span className="rounded border border-slate-700 bg-slate-950 px-2 py-0.5 font-mono text-[10px] text-slate-300">
                  LANG: {analysis.detectedLanguage.toUpperCase()}
                </span>
              </div>
              <h2 className="mt-1.5 text-base font-bold text-slate-50">
                {analysis.partName}
              </h2>
              <p className="mt-0.5 text-xs text-slate-400">
                {analysis.reasoningSummary}
              </p>
            </div>

            <div className="rounded-lg border border-rose-500/40 bg-rose-500/10 px-3 py-2 text-right">
              <p className="text-[10px] font-semibold uppercase tracking-wider text-rose-300">
                Est. Downtime Loss
              </p>
              <p className="flex items-center justify-end gap-0.5 font-mono text-lg font-bold text-rose-300">
                <IndianRupee className="h-4 w-4" />
                {analysis.estimatedHourlyDowntimeInr.toLocaleString("en-IN")}/hr
              </p>
            </div>
          </div>

          <div className="grid gap-3 sm:grid-cols-3">
            <div className="rounded-lg border border-slate-800 bg-slate-950 p-3">
              <p className="text-[10px] font-semibold uppercase tracking-wider text-slate-400">
                Primary SKU
              </p>
              <input
                type="text"
                value={analysis.likelySku}
                onChange={(e) =>
                  setAnalysis({ ...analysis, likelySku: e.target.value })
                }
                className="mt-1 w-full rounded border border-slate-800 bg-slate-900 px-2 py-1 font-mono text-xs font-bold text-amber-300 focus:border-amber-400 focus:outline-none"
              />
            </div>

            <div className="rounded-lg border border-slate-800 bg-slate-950 p-3">
              <p className="text-[10px] font-semibold uppercase tracking-wider text-slate-400">
                Dimensions
              </p>
              <p className="mt-1.5 font-mono text-xs font-semibold text-slate-200">
                {analysis.dimensions}
              </p>
            </div>

            <div className="rounded-lg border border-slate-800 bg-slate-950 p-3">
              <p className="text-[10px] font-semibold uppercase tracking-wider text-slate-400">
                Hourly Downtime (₹/hr)
              </p>
              <input
                type="number"
                min={500}
                step={500}
                value={analysis.estimatedHourlyDowntimeInr}
                onChange={(e) =>
                  setAnalysis({
                    ...analysis,
                    estimatedHourlyDowntimeInr: Number(e.target.value) || 15000,
                  })
                }
                className="mt-1 w-full rounded border border-slate-800 bg-slate-900 px-2 py-1 font-mono text-xs font-bold text-slate-100 focus:border-amber-400 focus:outline-none"
              />
            </div>
          </div>

          <div>
            <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
              Cross-Brand Equivalents Auto-Searched
            </p>
            <div className="mt-1.5 flex flex-wrap gap-1.5">
              {analysis.equivalentSkus.map((sku) => (
                <span
                  key={sku}
                  className="rounded border border-slate-700 bg-slate-950 px-2.5 py-1 font-mono text-xs font-semibold text-emerald-300"
                >
                  {sku}
                </span>
              ))}
            </div>
          </div>

          {!createdSos && (
            <button
              type="button"
              disabled={broadcasting}
              onClick={() => void handleBroadcastSos()}
              className="flex w-full items-center justify-center gap-2 rounded-lg bg-emerald-500 px-5 py-3 text-sm font-bold text-slate-950 shadow-lg shadow-emerald-500/20 transition hover:bg-emerald-400 cursor-pointer disabled:opacity-60"
            >
              {broadcasting ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" />
                  <span>Running 5 km Matchmaker &amp; Pinging Top 5 Nodes...</span>
                </>
              ) : (
                <>
                  <Radar className="h-4 w-4" />
                  <span>BROADCAST SOS TO TOP 5 NODES (≤5 KM)</span>
                </>
              )}
            </button>
          )}
        </section>
      )}

      {/* Inline Broadcast Confirmation Summary (Sprint 2 checkpoint) */}
      {createdSos && (
        <section className="space-y-4 rounded-xl border border-amber-400/60 bg-slate-900 p-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <CheckCircle2 className="h-5 w-5 text-emerald-400" />
              <div>
                <h3 className="text-sm font-bold text-slate-50">
                  SOS Broadcast Dispatched ({createdSos.sosId})
                </h3>
                <p className="text-xs text-slate-400">
                  {createdSos.status === "ESCALATED_TOURNIQUET"
                    ? "0 factory/dealer matches within 5 km — immediately escalated to 2 repair shops."
                    : `Targeted Ping sent to ${createdSos.pingTargets.length} matching node(s) within 5 km (${createdSos.countdownSeconds}s timer active).`}
                </p>
              </div>
            </div>
            <span
              className={`rounded border px-2.5 py-1 font-mono text-xs font-bold ${
                createdSos.status === "ESCALATED_TOURNIQUET"
                  ? "border-purple-400/50 bg-purple-500/15 text-purple-300"
                  : "border-amber-400/50 bg-amber-500/15 text-amber-300"
              }`}
            >
              {createdSos.status}
            </span>
          </div>

          <div className="space-y-2">
            {createdSos.pingTargets.map((target, idx) => (
              <div
                key={target.nodeId}
                className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-slate-800 bg-slate-950 px-3 py-2.5 text-xs"
              >
                <div className="flex items-center gap-2.5">
                  <span className="flex h-6 w-6 items-center justify-center rounded-full border border-amber-500/40 bg-amber-500/15 font-mono text-[11px] font-bold text-amber-300">
                    {idx + 1}
                  </span>
                  <div>
                    <p className="font-semibold text-slate-100">
                      {target.nodeName}
                    </p>
                    <p className="flex items-center gap-2 text-[11px] text-slate-400">
                      <span className="inline-flex items-center gap-1">
                        <MapPin className="h-3 w-3 text-emerald-400" />
                        {target.distanceKm.toFixed(2)} km
                      </span>
                      <span>•</span>
                      <span>{target.nodeKind}</span>
                      <span>•</span>
                      <span className="font-mono text-sky-300">
                        {target.matchSource}
                      </span>
                    </p>
                  </div>
                </div>

                <div className="text-right">
                  <p className="font-mono text-xs font-bold text-emerald-300">
                    {target.matchedSku}
                  </p>
                  <p className="font-mono text-[10px] text-amber-400">
                    {target.response}
                  </p>
                </div>
              </div>
            ))}
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
            <span className="text-[11px] text-slate-400">
              Requester downtime benchmark:{" "}
              <strong className="text-slate-200">
                {formatInr(createdSos.analysis.estimatedHourlyDowntimeInr)}/hr
              </strong>
            </span>
            <div className="flex flex-wrap items-center gap-2">
              <Link
                href="/"
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-700 bg-slate-950 px-3.5 py-2 text-xs font-bold text-slate-200 transition hover:border-amber-400"
              >
                <span>Control Tower</span>
              </Link>
              <Link
                href={`/rescue/${createdSos.sosId}`}
                className="inline-flex items-center gap-1.5 rounded-lg bg-amber-500 px-4 py-2 text-xs font-bold text-slate-950 transition hover:bg-amber-400"
              >
                <span>Open Rescue Command (/rescue/{createdSos.sosId})</span>
                <ArrowRight className="h-3.5 w-3.5" />
              </Link>
            </div>
          </div>
        </section>
      )}
    </div>
  );
}
