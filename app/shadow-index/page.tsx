"use client";

import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import {
  AlertTriangle,
  ArrowRight,
  Camera,
  CheckCircle2,
  DatabaseZap,
  Factory,
  FileSpreadsheet,
  Loader2,
  Lock,
  Plus,
  Sparkles,
  Trash2,
} from "lucide-react";
import type {
  MaskedClusterShadowItem,
  OwnerPlaintextShadowItem,
} from "@/app/api/shadow-index/route";
import { useClusterSync } from "@/components/ClusterProvider";
import { ShadowRegisterTable } from "@/components/ShadowRegisterTable";
import { formatZoneLabel } from "@/lib/geo";
import type { CandidateShadowItem, PartCategory } from "@/types/partpulse";

const SAMPLE_REGISTER_URL = "/samples/handwritten-register.png";

const CATEGORIES: PartCategory[] = [
  "BEARING",
  "BELT",
  "SENSOR",
  "VALVE",
  "SEAL",
  "ELECTRICAL",
  "CUSTOM_DONOR",
];

async function downscaleRegisterFile(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error("Failed to read file"));
    reader.onload = () => {
      const img = new Image();
      img.onerror = () => reject(new Error("Failed to decode image"));
      img.onload = () => {
        const maxDim = 1200;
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
        resolve(canvas.toDataURL("image/jpeg", 0.88));
      };
      img.src = String(reader.result);
    };
    reader.readAsDataURL(file);
  });
}

export default function ShadowIndexPage() {
  const { state, refreshState } = useClusterSync();

  const factoryNodes = useMemo(
    () =>
      state?.nodes.filter(
        (n) => n.kind === "FACTORY" || n.kind === "DEALER"
      ) ?? [],
    [state]
  );

  // Default to Satpura Pressings (fac-hingna-04), which does NOT publicly stock Omron/Autonics or 6205-2RS
  const [selectedNodeId, setSelectedNodeId] = useState<string>("fac-hingna-04");
  const [photoUrl, setPhotoUrl] = useState<string>("");
  const [imageDataUrl, setImageDataUrl] = useState<string | undefined>(undefined);
  const [rawText, setRawText] = useState<string>("");
  const [uploading, setUploading] = useState(false);

  const [extracting, setExtracting] = useState(false);
  const [candidates, setCandidates] = useState<CandidateShadowItem[]>([]);
  const [committing, setCommitting] = useState(false);
  const [commitSuccessMsg, setCommitSuccessMsg] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const [clusterEntries, setClusterEntries] = useState<
    MaskedClusterShadowItem[]
  >([]);
  const [ownerEntries, setOwnerEntries] = useState<OwnerPlaintextShadowItem[]>(
    []
  );

  const fileRef = useRef<HTMLInputElement | null>(null);

  const selectedNode =
    factoryNodes.find((n) => n.nodeId === selectedNodeId) ?? factoryNodes[0];

  const fetchShadowVault = useCallback(async () => {
    try {
      const res = await fetch(
        `/api/shadow-index?ownerNodeId=${encodeURIComponent(selectedNodeId)}`,
        { cache: "no-store" }
      );
      if (!res.ok) return;
      const json = (await res.json()) as {
        entries: MaskedClusterShadowItem[];
        ownerEntries: OwnerPlaintextShadowItem[];
      };
      setClusterEntries(json.entries);
      setOwnerEntries(json.ownerEntries);
    } catch {
      // Ignore transient network errors
    }
  }, [selectedNodeId]);

  useEffect(() => {
    void fetchShadowVault();
  }, [fetchShadowVault, state?.version]);

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setErrorMsg(null);
    setCommitSuccessMsg(null);
    setUploading(true);
    try {
      const dataUrl = await downscaleRegisterFile(file);
      const res = await fetch("/api/uploads", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ dataUrl, prefix: "register" }),
      });
      if (!res.ok) {
        const err = (await res.json()) as { error?: string };
        throw new Error(err.error || "Upload failed");
      }
      const uploaded = (await res.json()) as { url: string };
      setPhotoUrl(uploaded.url);
      setImageDataUrl(dataUrl);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Upload failed");
    } finally {
      setUploading(false);
      if (fileRef.current) fileRef.current.value = "";
    }
  };

  const handleUseSamplePhoto = () => {
    setErrorMsg(null);
    setCommitSuccessMsg(null);
    setPhotoUrl(SAMPLE_REGISTER_URL);
    setImageDataUrl(undefined);
  };

  const handleExtract = async () => {
    setErrorMsg(null);
    setCommitSuccessMsg(null);
    setExtracting(true);
    try {
      const res = await fetch("/api/shadow-index/ingest", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          nodeId: selectedNodeId,
          imageDataUrl,
          imageUrl: photoUrl || SAMPLE_REGISTER_URL,
          rawText,
        }),
      });
      const json = (await res.json()) as {
        extractedItems?: CandidateShadowItem[];
        error?: string;
      };
      if (!res.ok || !json.extractedItems) {
        throw new Error(json.error || "Failed to extract register rows");
      }
      setCandidates(json.extractedItems);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Extraction failed");
    } finally {
      setExtracting(false);
    }
  };

  const handleCommit = async () => {
    if (candidates.length === 0) return;
    setErrorMsg(null);
    setCommitSuccessMsg(null);
    setCommitting(true);
    try {
      const res = await fetch("/api/shadow-index/commit", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          nodeId: selectedNodeId,
          items: candidates,
          sourcePhotoUrl: photoUrl || SAMPLE_REGISTER_URL,
        }),
      });
      const json = (await res.json()) as {
        addedCount?: number;
        error?: string;
      };
      if (!res.ok) {
        throw new Error(json.error || "Commit failed");
      }
      setCommitSuccessMsg(
        `Encrypted & committed ${json.addedCount ?? candidates.length} SKU(s) to ${
          selectedNode?.shortCode ?? selectedNodeId
        }'s AES-256 Shadow Index.`
      );
      setCandidates([]);
      await Promise.all([fetchShadowVault(), refreshState()]);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Commit failed");
    } finally {
      setCommitting(false);
    }
  };

  const updateCandidate = (
    idx: number,
    patch: Partial<CandidateShadowItem>
  ) => {
    setCandidates((prev) =>
      prev.map((row, i) => (i === idx ? { ...row, ...patch } : row))
    );
  };

  return (
    <div className="mx-auto max-w-6xl space-y-5 pb-12">
      {/* Header Banner */}
      <section className="rounded-xl border border-sky-500/30 bg-gradient-to-br from-slate-900 via-slate-900 to-sky-950/20 p-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="flex h-11 w-11 items-center justify-center rounded-xl border border-sky-500/40 bg-sky-500/15 text-sky-300">
              <DatabaseZap className="h-6 w-6" />
            </div>
            <div>
              <h1 className="text-lg font-bold text-slate-50">
                Encrypted Shadow Index Ingestion
              </h1>
              <p className="text-xs text-slate-300">
                Snap messy handwritten stock registers or paste spreadsheet lines → Gemini Vision extracts → AES-256-GCM encrypted &amp; privately searchable
              </p>
            </div>
          </div>

          <div className="w-full sm:w-80">
            <label
              htmlFor="shadow-factory"
              className="mb-1 flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-slate-400"
            >
              <Factory className="h-3.5 w-3.5 text-emerald-400" />
              Storekeeper Node
            </label>
            <select
              id="shadow-factory"
              value={selectedNodeId}
              onChange={(e) => {
                setSelectedNodeId(e.target.value);
                setCommitSuccessMsg(null);
              }}
              className="w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-xs font-medium text-slate-100 focus:border-amber-400 focus:outline-none"
            >
              {factoryNodes.map((n) => (
                <option key={n.nodeId} value={n.nodeId}>
                  {n.shortCode} — {n.name} ({formatZoneLabel(n.zone)})
                </option>
              ))}
            </select>
          </div>
        </div>
      </section>

      {/* Step 1: Upload Photo / Paste Register */}
      <section className="grid gap-4 lg:grid-cols-12">
        <div className="lg:col-span-6 rounded-xl border border-slate-800 bg-slate-900/90 p-4 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="text-sm font-bold uppercase tracking-wider text-slate-100">
                1. Handwritten Register / Sheet Photo
              </h2>
              <p className="text-xs text-slate-400">
                Works offline with sample ledger or live smartphone camera
              </p>
            </div>
            <button
              type="button"
              onClick={handleUseSamplePhoto}
              className="inline-flex items-center gap-1.5 rounded-md border border-slate-700 bg-slate-950 px-2.5 py-1.5 text-[11px] font-semibold text-amber-300 transition hover:border-amber-400 cursor-pointer"
            >
              <Sparkles className="h-3.5 w-3.5" />
              Use Sample Photo
            </button>
          </div>

          <div className="overflow-hidden rounded-lg border border-slate-800 bg-slate-950">
            {photoUrl ? (
              <img
                src={photoUrl}
                alt="Handwritten spare stock register"
                className="h-52 w-full object-contain"
              />
            ) : (
              <div className="flex h-52 flex-col items-center justify-center gap-2 px-4 text-center">
                <FileSpreadsheet className="h-10 w-10 text-slate-600" />
                <p className="text-xs text-slate-300">
                  Capture a messy handwritten register page or tap{" "}
                  <strong className="text-amber-300">Use Sample Photo</strong>
                </p>
              </div>
            )}
          </div>

          <input
            ref={fileRef}
            type="file"
            accept="image/*"
            capture="environment"
            onChange={(e) => void handleFileChange(e)}
            className="hidden"
          />

          <button
            type="button"
            disabled={uploading}
            onClick={() => fileRef.current?.click()}
            className="inline-flex w-full items-center justify-center gap-2 rounded-lg border border-slate-700 bg-slate-950 px-4 py-2 text-xs font-bold text-slate-100 transition hover:border-amber-400 cursor-pointer disabled:opacity-50"
          >
            <Camera className="h-4 w-4 text-amber-400" />
            <span>
              {uploading
                ? "Uploading Register Photo..."
                : "Capture / Upload Register Photo"}
            </span>
          </button>
        </div>

        <div className="lg:col-span-6 flex flex-col justify-between rounded-xl border border-slate-800 bg-slate-900/90 p-4 space-y-3">
          <div>
            <h2 className="text-sm font-bold uppercase tracking-wider text-slate-100">
              2. Optional Spreadsheet / Chalkboard Lines
            </h2>
            <p className="text-xs text-slate-400">
              Paste messy register lines or leave blank to extract directly from the photo
            </p>
            <textarea
              rows={7}
              value={rawText}
              onChange={(e) => setRawText(e.target.value)}
              placeholder={"Optional text lines, e.g.\nAutonics PR12-4DN sensor - 3 pcs\nNBC 6205-2RS bearing x 4\nFenner B52 belt - 2 nos"}
              className="mt-3 w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 font-mono text-xs text-slate-100 placeholder:text-slate-500 focus:border-amber-400 focus:outline-none"
            />
          </div>

          <button
            type="button"
            disabled={extracting}
            onClick={() => void handleExtract()}
            className="flex w-full items-center justify-center gap-2 rounded-lg bg-amber-500 px-5 py-3 text-sm font-bold text-slate-950 shadow-md shadow-amber-500/20 transition hover:bg-amber-400 cursor-pointer disabled:opacity-60"
          >
            {extracting ? (
              <>
                <Loader2 className="h-4 w-4 animate-spin" />
                <span>Extracting SKUs with Gemini Vision...</span>
              </>
            ) : (
              <>
                <Sparkles className="h-4 w-4" />
                <span>Extract Spares into Review Table</span>
              </>
            )}
          </button>
        </div>
      </section>

      {errorMsg && (
        <div
          className="flex items-center gap-2 rounded-xl border border-rose-500/50 bg-rose-500/15 p-3 text-xs text-rose-200"
          role="alert"
        >
          <AlertTriangle className="h-4 w-4 shrink-0 text-rose-400" />
          <span>{errorMsg}</span>
        </div>
      )}

      {commitSuccessMsg && (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-emerald-500/50 bg-emerald-500/15 p-3.5 text-xs text-emerald-200">
          <div className="flex items-center gap-2">
            <CheckCircle2 className="h-5 w-5 shrink-0 text-emerald-400" />
            <span>{commitSuccessMsg}</span>
          </div>
          <Link
            href="/sos"
            className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-500 px-3 py-1.5 font-bold text-slate-950 hover:bg-emerald-400"
          >
            <span>Test Match on /sos (e.g. Omron E2E-X5ME1)</span>
            <ArrowRight className="h-3.5 w-3.5" />
          </Link>
        </div>
      )}

      {/* Editable Extracted Rows */}
      {candidates.length > 0 && (
        <section className="rounded-xl border border-amber-500/50 bg-slate-900 p-4 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="text-sm font-bold uppercase tracking-wider text-amber-300">
                3. Review &amp; Edit Extracted Parts ({candidates.length})
              </h2>
              <p className="text-xs text-slate-400">
                Confirm SKUs &amp; quantities before AES-256-GCM encryption
              </p>
            </div>
            <button
              type="button"
              onClick={() =>
                setCandidates((prev) => [
                  ...prev,
                  {
                    sku: "Omron E2E-X5ME1",
                    partName: "M12 Inductive Proximity Sensor",
                    category: "SENSOR",
                    qty: 1,
                    groupId: "GRP-PROX-M12",
                    confidence: 1,
                    rawLine: "Manual entry",
                  },
                ])
              }
              className="inline-flex items-center gap-1 rounded border border-slate-700 bg-slate-950 px-2.5 py-1 text-xs font-semibold text-slate-200 hover:border-amber-400 cursor-pointer"
            >
              <Plus className="h-3.5 w-3.5" />
              Add Row
            </button>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-slate-800 text-[11px] uppercase tracking-wider text-slate-400">
                  <th className="py-2 pr-2">SKU</th>
                  <th className="py-2 pr-2">Part Name</th>
                  <th className="py-2 pr-2">Category</th>
                  <th className="py-2 pr-2">Qty</th>
                  <th className="py-2 pr-2">Compat Group</th>
                  <th className="py-2 text-right">Remove</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-800/70">
                {candidates.map((row, idx) => (
                  <tr key={`${row.sku}-${idx}`}>
                    <td className="py-2 pr-2">
                      <input
                        type="text"
                        value={row.sku}
                        onChange={(e) =>
                          updateCandidate(idx, { sku: e.target.value })
                        }
                        className="w-40 rounded border border-slate-700 bg-slate-950 px-2 py-1 font-mono font-bold text-amber-300"
                      />
                    </td>
                    <td className="py-2 pr-2">
                      <input
                        type="text"
                        value={row.partName}
                        onChange={(e) =>
                          updateCandidate(idx, { partName: e.target.value })
                        }
                        className="w-56 rounded border border-slate-700 bg-slate-950 px-2 py-1 text-slate-100"
                      />
                    </td>
                    <td className="py-2 pr-2">
                      <select
                        value={row.category}
                        onChange={(e) =>
                          updateCandidate(idx, {
                            category: e.target.value as PartCategory,
                          })
                        }
                        className="rounded border border-slate-700 bg-slate-950 px-2 py-1 font-mono text-[11px] text-slate-200"
                      >
                        {CATEGORIES.map((cat) => (
                          <option key={cat} value={cat}>
                            {cat}
                          </option>
                        ))}
                      </select>
                    </td>
                    <td className="py-2 pr-2">
                      <input
                        type="number"
                        min={1}
                        value={row.qty}
                        onChange={(e) =>
                          updateCandidate(idx, {
                            qty: Math.max(1, Number(e.target.value) || 1),
                          })
                        }
                        className="w-16 rounded border border-slate-700 bg-slate-950 px-2 py-1 font-mono font-bold text-emerald-400"
                      />
                    </td>
                    <td className="py-2 pr-2 font-mono text-[11px] text-sky-300">
                      {row.groupId ?? "AUTO"}
                    </td>
                    <td className="py-2 text-right">
                      <button
                        type="button"
                        onClick={() =>
                          setCandidates((prev) =>
                            prev.filter((_, i) => i !== idx)
                          )
                        }
                        className="rounded p-1 text-slate-400 hover:bg-rose-500/20 hover:text-rose-300 cursor-pointer"
                        aria-label="Remove extracted item"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <button
            type="button"
            disabled={committing}
            onClick={() => void handleCommit()}
            className="flex w-full items-center justify-center gap-2 rounded-lg bg-emerald-500 px-5 py-3 text-sm font-extrabold text-slate-950 shadow-lg shadow-emerald-500/20 transition hover:bg-emerald-400 cursor-pointer disabled:opacity-60"
          >
            {committing ? (
              <>
                <Loader2 className="h-4 w-4 animate-spin" />
                <span>Encrypting &amp; Committing...</span>
              </>
            ) : (
              <>
                <Lock className="h-4 w-4" />
                <span>
                  Encrypt &amp; Commit to Shadow Index ({selectedNode?.shortCode})
                </span>
              </>
            )}
          </button>
        </section>
      )}

      {/* Owner Plaintext vs Competitor Masked Cluster View */}
      <ShadowRegisterTable
        ownerNodeName={selectedNode?.name ?? selectedNodeId}
        ownerNodeShortCode={selectedNode?.shortCode ?? selectedNodeId}
        ownerEntries={ownerEntries}
        clusterEntries={clusterEntries}
      />
    </div>
  );
}
