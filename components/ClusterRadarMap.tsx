"use client";

import React from "react";
import Link from "next/link";
import { Factory, MapPin, ShieldCheck, Store, Wrench } from "lucide-react";
import { formatZoneLabel } from "@/lib/geo";
import type { ClusterNode, SosRequest } from "@/types/partpulse";

interface ClusterRadarMapProps {
  nodes: ClusterNode[];
  sosRequests: SosRequest[];
  selectedNodeId: string;
  onSelectNode: (nodeId: string) => void;
}

const ZONE_CLUSTERS = [
  {
    zone: "HINGNA_MIDC" as const,
    label: "Hingna MIDC",
    subtitle: "5 km Rapid Swap Ring • 5 Factories · 1 Dealer · 1 Repair Shop",
    cx: 175,
    cy: 138,
    latCenter: 21.1195,
    lngCenter: 78.981,
  },
  {
    zone: "MIHAN" as const,
    label: "MIHAN SEZ",
    subtitle: "Aero & Cold-Chain Corridor • 3 Factories · 1 Dealer",
    cx: 495,
    cy: 140,
    latCenter: 21.053,
    lngCenter: 79.044,
  },
  {
    zone: "BUTIBORI_MIDC" as const,
    label: "Butibori MIDC",
    subtitle: "5-Star Industrial Hub • 4 Factories · 1 Dealer · 1 Repair Shop",
    cx: 335,
    cy: 298,
    latCenter: 20.935,
    lngCenter: 78.952,
  },
];

// Explicit collision-free coordinates per node inside each 5 km ring for 1080p projector legibility
const NODE_RADAR_POSITIONS: Record<string, { x: number; y: number }> = {
  "fac-hingna-04": { x: 114, y: 92 },
  "rep-hingna-01": { x: 226, y: 82 },
  "fac-hingna-02": { x: 178, y: 120 },
  "fac-hingna-01": { x: 118, y: 154 },
  "dlr-hingna-01": { x: 242, y: 144 },
  "fac-hingna-05": { x: 148, y: 198 },
  "fac-hingna-03": { x: 224, y: 194 },

  "fac-mihan-01": { x: 460, y: 106 },
  "fac-mihan-03": { x: 536, y: 104 },
  "dlr-mihan-01": { x: 542, y: 168 },
  "fac-mihan-02": { x: 458, y: 174 },

  "fac-butibori-04": { x: 274, y: 264 },
  "fac-butibori-02": { x: 342, y: 246 },
  "rep-butibori-01": { x: 400, y: 270 },
  "fac-butibori-01": { x: 282, y: 326 },
  "dlr-butibori-01": { x: 396, y: 328 },
  "fac-butibori-03": { x: 340, y: 350 },
};

function projectNodePosition(node: ClusterNode): { x: number; y: number } {
  const fixed = NODE_RADAR_POSITIONS[node.nodeId];
  if (fixed) return fixed;
  const cluster = ZONE_CLUSTERS.find((z) => z.zone === node.zone)!;
  const dx = (node.lng - cluster.lngCenter) * 4200;
  const dy = (cluster.latCenter - node.lat) * 4200;
  return {
    x: Math.max(40, Math.min(620, cluster.cx + dx)),
    y: Math.max(40, Math.min(365, cluster.cy + dy)),
  };
}

export function ClusterRadarMap({
  nodes,
  sosRequests,
  selectedNodeId,
  onSelectNode,
}: ClusterRadarMapProps) {
  const activeSos = sosRequests.find(
    (s) =>
      s.status === "PINGING" ||
      s.status === "ESCALATED_TOURNIQUET" ||
      s.status === "LOCKED" ||
      s.status === "RUNNER_DISPATCHED"
  );

  const selectedNode =
    nodes.find((n) => n.nodeId === selectedNodeId) ?? nodes[0] ?? null;

  const getNodeVisualState = (node: ClusterNode) => {
    if (activeSos?.requesterNodeId === node.nodeId) {
      return {
        ringColor: "#ef4444",
        fillColor: "#ef4444",
        badge: "SOS SOURCE",
      };
    }
    if (activeSos?.lockedByNodeId === node.nodeId) {
      return {
        ringColor: "#10b981",
        fillColor: "#10b981",
        badge: "LOCKED SUPPLIER",
      };
    }
    const target = activeSos?.pingTargets.find((t) => t.nodeId === node.nodeId);
    if (target?.response === "PENDING") {
      return {
        ringColor: target.isTourniquetTarget ? "#c084fc" : "#f59e0b",
        fillColor: target.isTourniquetTarget ? "#a855f7" : "#f59e0b",
        badge: target.isTourniquetTarget ? "TOURNIQUET PING" : "TARGETED PING",
      };
    }
    if (node.kind === "DEALER") {
      return { ringColor: "#38bdf8", fillColor: "#0ea5e9", badge: "DEALER" };
    }
    if (node.kind === "REPAIR_SHOP") {
      return {
        ringColor: "#a855f7",
        fillColor: "#9333ea",
        badge: "REPAIR SHOP",
      };
    }
    return { ringColor: "#10b981", fillColor: "#10b981", badge: "ONLINE" };
  };

  return (
    <div className="rounded-xl border border-slate-800 bg-slate-900/90 p-4">
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <div>
          <h2 className="text-sm font-bold uppercase tracking-wider text-slate-100">
            Nagpur MIDC Cluster Topology
          </h2>
          <p className="text-xs text-slate-400">
            Strict 5 km targeted dispatch rings across Hingna, MIHAN &amp; Butibori
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-3 text-[11px] text-slate-300">
          <span className="flex items-center gap-1.5">
            <span className="h-2.5 w-2.5 rounded-full bg-emerald-400" /> Factory
          </span>
          <span className="flex items-center gap-1.5">
            <span className="h-2.5 w-2.5 rounded-full bg-sky-400" /> Dealer
          </span>
          <span className="flex items-center gap-1.5">
            <span className="h-2.5 w-2.5 rounded-full bg-purple-400" /> Repair Shop
          </span>
          <span className="flex items-center gap-1.5">
            <span className="h-2.5 w-2.5 rounded-full bg-amber-400" /> Targeted Ping
          </span>
          <span className="flex items-center gap-1.5">
            <span className="h-2.5 w-2.5 rounded-full bg-emerald-300 ring-2 ring-emerald-400/50" /> Locked Supplier
          </span>
        </div>
      </div>

      <div className="grid gap-4 lg:grid-cols-12">
        <div className="lg:col-span-8 rounded-lg border border-slate-800 bg-slate-950 p-2">
          <svg
            viewBox="0 0 660 408"
            className="h-full w-full select-none"
            role="img"
            aria-label="Nagpur industrial cluster map"
          >
            <defs>
              <pattern
                id="grid"
                width="30"
                height="30"
                patternUnits="userSpaceOnUse"
              >
                <path
                  d="M 30 0 L 0 0 0 30"
                  fill="none"
                  stroke="#0f172a"
                  strokeWidth="1"
                />
              </pattern>
            </defs>
            <rect width="660" height="408" fill="url(#grid)" rx="8" />

            {/* Corridor links */}
            <line
              x1="175"
              y1="138"
              x2="495"
              y2="140"
              stroke="#1e293b"
              strokeWidth="2"
              strokeDasharray="6 5"
            />
            <line
              x1="175"
              y1="138"
              x2="335"
              y2="298"
              stroke="#1e293b"
              strokeWidth="2"
              strokeDasharray="6 5"
            />
            <line
              x1="495"
              y1="140"
              x2="335"
              y2="298"
              stroke="#1e293b"
              strokeWidth="2"
              strokeDasharray="6 5"
            />
            <text x="305" y="124" fill="#475569" fontSize="10" fontFamily="monospace">
              ~11 km corridor
            </text>
            <text x="182" y="242" fill="#475569" fontSize="10" fontFamily="monospace">
              ~20 km corridor
            </text>

            {/* Zone 5km rings */}
            {ZONE_CLUSTERS.map((z) => (
              <g key={z.zone}>
                <circle
                  cx={z.cx}
                  cy={z.cy}
                  r={92}
                  fill="rgba(15, 23, 42, 0.45)"
                  stroke="#334155"
                  strokeWidth="1.2"
                  strokeDasharray="4 4"
                />
                <circle
                  cx={z.cx}
                  cy={z.cy}
                  r={48}
                  fill="none"
                  stroke="#1e293b"
                  strokeWidth="1"
                />
                <text
                  x={z.cx}
                  y={z.cy - 102}
                  textAnchor="middle"
                  fill="#f59e0b"
                  fontSize="11"
                  fontWeight="700"
                  letterSpacing="0.08em"
                >
                  {z.label.toUpperCase()} (5 KM RING)
                </text>
              </g>
            ))}

            {/* Active SOS Targeted Ping / Lock Rays */}
            {activeSos && (() => {
              const reqNode = nodes.find((n) => n.nodeId === activeSos.requesterNodeId);
              if (!reqNode) return null;
              const reqPos = projectNodePosition(reqNode);
              return activeSos.pingTargets.map((target) => {
                const tNode = nodes.find((n) => n.nodeId === target.nodeId);
                if (!tNode) return null;
                const tPos = projectNodePosition(tNode);
                const isWinner =
                  activeSos.lockedByNodeId === target.nodeId ||
                  target.response === "ACCEPTED";
                const stroke = isWinner
                  ? "#10b981"
                  : target.isTourniquetTarget
                  ? "#c084fc"
                  : "#f59e0b";
                return (
                  <g key={`ray-${target.nodeId}`}>
                    <line
                      x1={reqPos.x}
                      y1={reqPos.y}
                      x2={tPos.x}
                      y2={tPos.y}
                      stroke={stroke}
                      strokeWidth={isWinner ? "3" : "1.8"}
                      strokeDasharray={isWinner ? undefined : "5 4"}
                      opacity={
                        target.response === "DECLINED" || target.response === "EXPIRED"
                          ? 0.2
                          : 0.9
                      }
                    />
                  </g>
                );
              });
            })()}

            {/* Nodes */}
            {nodes.map((node) => {
              const pos = projectNodePosition(node);
              const vis = getNodeVisualState(node);
              const isSelected = node.nodeId === selectedNode?.nodeId;
              const isLockedWinner = activeSos?.lockedByNodeId === node.nodeId;
              const isPulsing =
                isLockedWinner ||
                activeSos?.requesterNodeId === node.nodeId ||
                activeSos?.pingTargets.some(
                  (t) => t.nodeId === node.nodeId && t.response === "PENDING"
                );

              return (
                <g
                  key={node.nodeId}
                  onClick={() => onSelectNode(node.nodeId)}
                  className="cursor-pointer"
                >
                  {isPulsing && (
                    <circle
                      cx={pos.x}
                      cy={pos.y}
                      r={14}
                      fill="none"
                      stroke={vis.ringColor}
                      strokeWidth="2"
                      className="pulse-ring"
                    />
                  )}
                  {isLockedWinner && (
                    <g>
                      <rect
                        x={pos.x - 24}
                        y={pos.y - 29}
                        width="48"
                        height="14"
                        rx="3"
                        fill="#065f46"
                        stroke="#10b981"
                        strokeWidth="1"
                      />
                      <text
                        x={pos.x}
                        y={pos.y - 19}
                        textAnchor="middle"
                        fill="#6ee7b7"
                        fontSize="8.5"
                        fontFamily="monospace"
                        fontWeight="700"
                      >
                        LOCKED
                      </text>
                    </g>
                  )}
                  {isSelected && (
                    <circle
                      cx={pos.x}
                      cy={pos.y}
                      r={15}
                      fill="none"
                      stroke="#f8fafc"
                      strokeWidth="1.5"
                    />
                  )}
                  <circle
                    cx={pos.x}
                    cy={pos.y}
                    r={9}
                    fill="#020617"
                    stroke={vis.ringColor}
                    strokeWidth="2.5"
                  />
                  <circle cx={pos.x} cy={pos.y} r={4} fill={vis.fillColor} />
                  <text
                    x={pos.x}
                    y={pos.y + 20}
                    textAnchor="middle"
                    fill={isSelected ? "#ffffff" : "#cbd5e1"}
                    fontSize="9.5"
                    fontFamily="monospace"
                    fontWeight={isSelected ? "700" : "500"}
                  >
                    {node.shortCode}
                  </text>
                </g>
              );
            })}
          </svg>
        </div>

        {/* Selected Node Inspector */}
        <div className="lg:col-span-4 flex flex-col justify-between rounded-lg border border-slate-800 bg-slate-950/90 p-3.5">
          {selectedNode ? (
            <div className="space-y-3">
              <div className="flex items-start justify-between gap-2">
                <div>
                  <span className="inline-flex items-center gap-1 rounded border border-slate-700 bg-slate-900 px-2 py-0.5 font-mono text-[10px] font-semibold text-amber-400">
                    {selectedNode.shortCode} • {formatZoneLabel(selectedNode.zone)}
                  </span>
                  <h3 className="mt-1.5 text-sm font-bold text-slate-50">
                    {selectedNode.name}
                  </h3>
                  <p className="mt-0.5 flex items-center gap-1 text-xs text-slate-400">
                    <MapPin className="h-3 w-3 shrink-0 text-slate-500" />
                    <span>{selectedNode.plotAddress}</span>
                  </p>
                </div>
                <div className="rounded-lg border border-slate-800 bg-slate-900 p-2 text-slate-300">
                  {selectedNode.kind === "FACTORY" ? (
                    <Factory className="h-4 w-4 text-emerald-400" />
                  ) : selectedNode.kind === "DEALER" ? (
                    <Store className="h-4 w-4 text-sky-400" />
                  ) : (
                    <Wrench className="h-4 w-4 text-purple-400" />
                  )}
                </div>
              </div>

              <div>
                <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                  Machine-DNA Tags
                </p>
                <div className="mt-1.5 flex flex-wrap gap-1.5">
                  {selectedNode.machineDna.map((tag) => (
                    <span
                      key={tag}
                      className="rounded border border-slate-700 bg-slate-900 px-2 py-0.5 text-[11px] text-slate-200"
                    >
                      {tag}
                    </span>
                  ))}
                </div>
              </div>

              <div>
                <div className="flex items-center justify-between">
                  <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                    Public Spares ({selectedNode.publicInventory.length})
                  </p>
                  <span className="font-mono text-[10px] text-slate-400">
                    Shadow SKUs: {selectedNode.shadowInventory.length}
                  </span>
                </div>
                <div className="mt-1.5 max-h-36 space-y-1.5 overflow-y-auto pr-1">
                  {selectedNode.publicInventory.map((item) => (
                    <div
                      key={`${item.sku}-${item.binLocation}`}
                      className="flex items-center justify-between rounded border border-slate-800 bg-slate-900/80 px-2.5 py-1.5 text-xs"
                    >
                      <div>
                        <p className="font-mono font-semibold text-slate-100">
                          {item.sku}
                        </p>
                        <p className="text-[10px] text-slate-400">
                          {item.binLocation}
                        </p>
                      </div>
                      <span className="rounded bg-emerald-500/15 px-1.5 py-0.5 font-mono text-[11px] font-semibold text-emerald-400">
                        Qty {item.qty}
                      </span>
                    </div>
                  ))}
                </div>
              </div>

              {selectedNode.priorityShieldUntil && (
                <div className="flex items-center gap-2 rounded-md border border-emerald-500/40 bg-emerald-500/10 px-2.5 py-1.5 text-xs text-emerald-300">
                  <ShieldCheck className="h-4 w-4 shrink-0" />
                  <span>Priority Shield Active</span>
                </div>
              )}

              <div className="pt-1">
                <Link
                  href={`/node/${selectedNode.nodeId}`}
                  className="flex w-full items-center justify-center rounded-lg border border-amber-500/50 bg-amber-500/15 px-3 py-2 text-xs font-bold text-amber-300 transition hover:bg-amber-500/25"
                >
                  Open Node Mobile View (/node/{selectedNode.nodeId})
                </Link>
              </div>
            </div>
          ) : (
            <p className="text-xs text-slate-400">Loading cluster node...</p>
          )}
        </div>
      </div>
    </div>
  );
}
