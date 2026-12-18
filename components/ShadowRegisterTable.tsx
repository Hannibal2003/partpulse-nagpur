"use client";

import React, { useState } from "react";
import { Eye, EyeOff, Lock, ShieldCheck, Unlock } from "lucide-react";
import { formatZoneLabel } from "@/lib/geo";
import type {
  MaskedClusterShadowItem,
  OwnerPlaintextShadowItem,
} from "@/app/api/shadow-index/route";

interface ShadowRegisterTableProps {
  ownerNodeName: string;
  ownerNodeShortCode: string;
  ownerEntries: OwnerPlaintextShadowItem[];
  clusterEntries: MaskedClusterShadowItem[];
}

export function ShadowRegisterTable({
  ownerNodeName,
  ownerNodeShortCode,
  ownerEntries,
  clusterEntries,
}: ShadowRegisterTableProps) {
  const [viewMode, setViewMode] = useState<"OWNER" | "COMPETITOR">("OWNER");

  return (
    <div className="rounded-xl border border-slate-800 bg-slate-900/95 p-4 space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-sm font-bold uppercase tracking-wider text-slate-100">
            Encrypted Shadow Index Vault
          </h2>
          <p className="text-xs text-slate-400">
            Unlisted spares remain hidden from rival factories while remaining privately searchable by the SOS matchmaker.
          </p>
        </div>

        <div className="inline-flex rounded-lg border border-slate-800 bg-slate-950 p-1">
          <button
            type="button"
            onClick={() => setViewMode("OWNER")}
            className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-bold transition cursor-pointer ${
              viewMode === "OWNER"
                ? "bg-emerald-500 text-slate-950"
                : "text-slate-300 hover:text-white"
            }`}
          >
            <Eye className="h-3.5 w-3.5" />
            <span>Owner Plaintext ({ownerNodeShortCode})</span>
          </button>
          <button
            type="button"
            onClick={() => setViewMode("COMPETITOR")}
            className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-bold transition cursor-pointer ${
              viewMode === "COMPETITOR"
                ? "bg-amber-500 text-slate-950"
                : "text-slate-300 hover:text-white"
            }`}
          >
            <EyeOff className="h-3.5 w-3.5" />
            <span>What Competitors See ({clusterEntries.length})</span>
          </button>
        </div>
      </div>

      {viewMode === "OWNER" ? (
        <div className="space-y-2.5">
          <div className="flex items-center gap-2 rounded-lg border border-emerald-500/30 bg-emerald-500/10 px-3 py-2 text-xs text-emerald-200">
            <Unlock className="h-4 w-4 shrink-0 text-emerald-400" />
            <span>
              Decrypted locally for <strong>{ownerNodeName}</strong> ({ownerNodeShortCode}) only.
            </span>
          </div>

          {ownerEntries.length === 0 ? (
            <div className="rounded-lg border border-dashed border-slate-800 bg-slate-950/60 p-6 text-center text-xs text-slate-400">
              No Shadow Index spares committed yet for {ownerNodeShortCode}. Upload or select the sample handwritten register above to ingest hidden stock.
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="border-b border-slate-800 text-[11px] uppercase tracking-wider text-slate-400">
                    <th className="py-2 pr-3">Hash Token</th>
                    <th className="py-2 pr-3">Decrypted SKU</th>
                    <th className="py-2 pr-3">Part Name</th>
                    <th className="py-2 pr-3">Qty</th>
                    <th className="py-2 pr-3">Compat Group</th>
                    <th className="py-2">Matchmaker</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-800/70">
                  {ownerEntries.map((item) => (
                    <tr key={item.entryId} className="hover:bg-slate-800/40">
                      <td className="py-2.5 pr-3 font-mono text-[11px] text-amber-300">
                        {item.maskedHash}
                      </td>
                      <td className="py-2.5 pr-3 font-mono font-bold text-slate-50">
                        {item.sku}
                      </td>
                      <td className="py-2.5 pr-3 text-slate-200">
                        {item.partName}
                      </td>
                      <td className="py-2.5 pr-3 font-mono font-bold text-emerald-400">
                        {item.qty}
                      </td>
                      <td className="py-2.5 pr-3 font-mono text-[11px] text-sky-300">
                        {item.groupId ?? "CUSTOM"}
                      </td>
                      <td className="py-2.5">
                        <span className="inline-flex items-center gap-1 rounded border border-emerald-500/40 bg-emerald-500/15 px-2 py-0.5 font-mono text-[10px] font-bold text-emerald-300">
                          <ShieldCheck className="h-3 w-3" />
                          ARMED
                        </span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      ) : (
        <div className="space-y-2.5">
          <div className="flex items-center gap-2 rounded-lg border border-amber-500/30 bg-amber-500/10 px-3 py-2 text-xs text-amber-200">
            <Lock className="h-4 w-4 shrink-0 text-amber-400" />
            <span>
              Zero-Leakage Cluster Broadcast: rival factories and public APIs see only HMAC-SHA256 hashes &amp; AES-256-GCM locked labels—never SKUs or quantities.
            </span>
          </div>

          {clusterEntries.length === 0 ? (
            <div className="rounded-lg border border-dashed border-slate-800 bg-slate-950/60 p-6 text-center text-xs text-slate-400">
              Cluster Shadow Index is currently empty.
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="border-b border-slate-800 text-[11px] uppercase tracking-wider text-slate-400">
                    <th className="py-2 pr-3">Factory</th>
                    <th className="py-2 pr-3">Zone</th>
                    <th className="py-2 pr-3">HMAC Hash</th>
                    <th className="py-2 pr-3">Masked Payload</th>
                    <th className="py-2">Ingested</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-800/70">
                  {clusterEntries.map((item) => (
                    <tr key={item.entryId} className="hover:bg-slate-800/40">
                      <td className="py-2.5 pr-3 font-mono font-bold text-slate-200">
                        {item.nodeShortCode}
                      </td>
                      <td className="py-2.5 pr-3 text-slate-400">
                        {formatZoneLabel(item.zone)}
                      </td>
                      <td className="py-2.5 pr-3 font-mono font-bold text-amber-300">
                        {item.maskedHash}
                      </td>
                      <td className="py-2.5 pr-3 font-mono text-[11px] text-slate-300">
                        {item.maskedLabel}
                      </td>
                      <td className="py-2.5 font-mono text-[11px] text-slate-400">
                        {new Date(item.ingestedAt).toLocaleTimeString("en-IN", {
                          hour12: false,
                        })}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
