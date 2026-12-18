"use client";

import React, { useMemo, useState } from "react";
import Link from "next/link";
import {
  Activity,
  ArrowRight,
  Building2,
  Clock,
  DatabaseZap,
  IndianRupee,
  MapPin,
  Radio,
  ShieldAlert,
  Siren,
} from "lucide-react";
import { ClusterRadarMap } from "@/components/ClusterRadarMap";
import { useClusterSync } from "@/components/ClusterProvider";
import { QrLaunchpad } from "@/components/QrLaunchpad";
import {
  computeDowntimeSavedInr,
  formatInr,
  getMatchSourceMeta,
} from "@/lib/format";
import { formatZoneLabel } from "@/lib/geo";

export default function ControlTowerPage() {
  const { state, lanUrl, publicUrl, loading } = useClusterSync();
  const [selectedNodeId, setSelectedNodeId] = useState<string>("fac-hingna-02");
  const [expandedSosId, setExpandedSosId] = useState<string | null>(null);

  const metrics = useMemo(() => {
    if (!state) {
      return {
        factories: 0,
        dealers: 0,
        repairShops: 0,
        activeSos: 0,
        rescuesCompleted: 0,
        shadowSkus: 0,
        totalSavedInr: 0,
      };
    }

    const factories = state.nodes.filter((n) => n.kind === "FACTORY").length;
    const dealers = state.nodes.filter((n) => n.kind === "DEALER").length;
    const repairShops = state.nodes.filter((n) => n.kind === "REPAIR_SHOP").length;
    const shadowSkus = state.nodes.reduce(
      (sum, n) => sum + n.shadowInventory.length,
      0
    );

    const activeSos = state.sosRequests.filter(
      (s) =>
        s.status === "PINGING" ||
        s.status === "ESCALATED_TOURNIQUET" ||
        s.status === "LOCKED" ||
        s.status === "RUNNER_DISPATCHED"
    ).length;

    const rescuesCompleted = state.sosRequests.filter(
      (s) => s.status === "HANDED_OVER"
    ).length;

    const totalSavedInr = state.sosRequests.reduce((sum, sos) => {
      if (sos.status !== "HANDED_OVER" && sos.status !== "LOCKED" && sos.status !== "RUNNER_DISPATCHED") {
        return sum;
      }
      const group = state.compatibilityGroups.find(
        (g) => g.groupId === sos.analysis.groupId
      );
      const calc = computeDowntimeSavedInr({
        createdAtIso: sos.createdAt,
        baselineOemWaitHours: group?.baselineOemWaitHours ?? 18,
        hourlyDowntimeInr: sos.analysis.estimatedHourlyDowntimeInr,
        handoverAtIso:
          sos.status === "HANDED_OVER"
            ? sos.challan?.otpVerifiedAt ?? sos.updatedAt
            : null,
      });
      return sum + calc.downtimeSavedInr;
    }, 0);

    return {
      factories,
      dealers,
      repairShops,
      activeSos,
      rescuesCompleted,
      shadowSkus,
      totalSavedInr,
    };
  }, [state]);

  if (loading || !state) {
    return (
      <div className="flex min-h-[60vh] items-center justify-center">
        <div className="flex items-center gap-3 rounded-xl border border-slate-800 bg-slate-900 px-5 py-4 text-sm text-slate-300">
          <Radio className="h-5 w-5 animate-spin text-amber-400" />
          <span>Bootstrapping Nagpur MIDC Control Tower...</span>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-5">
      {/* Top KPI Strip */}
      <section className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
        <div className="rounded-xl border border-slate-800 bg-slate-900/90 p-3.5">
          <div className="flex items-center justify-between text-xs text-slate-400">
            <span>Cluster Nodes</span>
            <Building2 className="h-4 w-4 text-emerald-400" />
          </div>
          <p className="mt-1.5 font-mono text-2xl font-bold text-slate-50">
            {state.nodes.length}
          </p>
          <p className="mt-0.5 text-[11px] text-slate-400">
            {metrics.factories} Factories · {metrics.dealers} Dealers ·{" "}
            {metrics.repairShops} Repair
          </p>
        </div>

        <div className="rounded-xl border border-slate-800 bg-slate-900/90 p-3.5">
          <div className="flex items-center justify-between text-xs text-slate-400">
            <span>Active SOS</span>
            <Siren className="h-4 w-4 text-amber-400" />
          </div>
          <p className="mt-1.5 font-mono text-2xl font-bold text-amber-400">
            {metrics.activeSos}
          </p>
          <p className="mt-0.5 text-[11px] text-slate-400">
            Tourniquet Timer:{" "}
            <span className="font-mono font-semibold text-slate-200">
              {state.demoConfig.demoSpeedMode ? "15s (STAGE)" : "7m (420s)"}
            </span>
          </p>
        </div>

        <div className="rounded-xl border border-slate-800 bg-slate-900/90 p-3.5">
          <div className="flex items-center justify-between text-xs text-slate-400">
            <span>Rescues Completed</span>
            <Activity className="h-4 w-4 text-emerald-400" />
          </div>
          <p className="mt-1.5 font-mono text-2xl font-bold text-emerald-400">
            {metrics.rescuesCompleted}
          </p>
          <p className="mt-0.5 text-[11px] text-slate-400">
            Returnable Swap Challans
          </p>
        </div>

        <div className="rounded-xl border border-slate-800 bg-slate-900/90 p-3.5">
          <div className="flex items-center justify-between text-xs text-slate-400">
            <span>Downtime Saved</span>
            <IndianRupee className="h-4 w-4 text-emerald-400" />
          </div>
          <p className="mt-1.5 font-mono text-2xl font-bold text-emerald-400">
            {formatInr(metrics.totalSavedInr)}
          </p>
          <p className="mt-0.5 text-[11px] text-slate-400">
            Avoided SME line-stoppage
          </p>
        </div>

        <div className="rounded-xl border border-slate-800 bg-slate-900/90 p-3.5">
          <div className="flex items-center justify-between text-xs text-slate-400">
            <span>Shadow Index</span>
            <DatabaseZap className="h-4 w-4 text-sky-400" />
          </div>
          <p className="mt-1.5 font-mono text-2xl font-bold text-sky-400">
            {metrics.shadowSkus}
          </p>
          <p className="mt-0.5 text-[11px] text-slate-400">
            AES-256 encrypted register SKUs
          </p>
        </div>
      </section>

      {/* Main Radar + Live SOS Queue */}
      <section className="grid gap-5 lg:grid-cols-12">
        <div className="min-w-0 lg:col-span-8">
          <ClusterRadarMap
            nodes={state.nodes}
            sosRequests={state.sosRequests}
            selectedNodeId={selectedNodeId}
            onSelectNode={setSelectedNodeId}
          />
        </div>

        <div className="min-w-0 lg:col-span-4 flex flex-col rounded-xl border border-slate-800 bg-slate-900/90 p-4">
          <div className="mb-3 flex items-center justify-between">
            <div>
              <h2 className="text-sm font-bold uppercase tracking-wider text-slate-100">
                Live SOS &amp; Rescue Feed
              </h2>
              <p className="text-xs text-slate-400">
                DB v{state.version} • Synchronized across devices
              </p>
            </div>
            <Link
              href="/sos"
              className="inline-flex items-center gap-1 rounded-lg bg-amber-500 px-2.5 py-1.5 text-xs font-bold text-slate-950 transition hover:bg-amber-400"
            >
              <Siren className="h-3.5 w-3.5" />
              New SOS
            </Link>
          </div>

          {state.sosRequests.length === 0 ? (
            <div className="flex flex-1 flex-col items-center justify-center rounded-lg border border-dashed border-slate-800 bg-slate-950/60 p-6 text-center">
              <ShieldAlert className="h-8 w-8 text-slate-600" />
              <p className="mt-2 text-sm font-semibold text-slate-300">
                All 17 MIDC Nodes Standing By
              </p>
              <p className="mt-1 text-xs text-slate-400">
                Launch a Technician SOS on{" "}
                <span className="font-mono text-amber-400">/sos</span> or scan a
                QR code below to trigger a live 5 km swap.
              </p>
              <div className="mt-4 flex flex-wrap justify-center gap-2 text-[11px] font-mono text-slate-400">
                <span className="rounded border border-slate-800 bg-slate-900 px-2 py-1">
                  {state.compatibilityGroups.length} Cross-Brand SKU Groups
                </span>
                <span className="rounded border border-slate-800 bg-slate-900 px-2 py-1">
                  Default: {state.demoConfig.demoSpeedMode ? "15s Speed" : "420s Std"}
                </span>
              </div>
            </div>
          ) : (
            <div className="max-h-[340px] space-y-2.5 overflow-y-auto pr-1">
              {state.sosRequests.map((sos, index) => {
                const isExpanded =
                  expandedSosId ? expandedSosId === sos.sosId : index === 0;
                return (
                  <div
                    key={sos.sosId}
                    onClick={() =>
                      setExpandedSosId(isExpanded ? null : sos.sosId)
                    }
                    className={`cursor-pointer rounded-lg border p-3 transition ${
                      isExpanded
                        ? "border-amber-500/60 bg-slate-950"
                        : "border-slate-800 bg-slate-950/70 hover:border-slate-600"
                    }`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <span className="font-mono text-[10px] font-semibold text-amber-400">
                          {sos.sosId} • {formatZoneLabel(sos.requesterZone)}
                        </span>
                        <p className="text-sm font-bold text-slate-100">
                          {sos.analysis.partName}
                        </p>
                        <p className="text-xs text-slate-400">
                          {sos.requesterName} •{" "}
                          <span className="font-mono text-slate-300">
                            {sos.analysis.likelySku}
                          </span>
                        </p>
                      </div>
                      <span
                        className={`rounded border px-2 py-0.5 font-mono text-[10px] font-bold ${
                          sos.status === "ESCALATED_TOURNIQUET"
                            ? "border-purple-400/50 bg-purple-500/15 text-purple-300"
                            : sos.status === "LOCKED" || sos.status === "HANDED_OVER"
                            ? "border-emerald-400/50 bg-emerald-500/15 text-emerald-300"
                            : "border-amber-500/40 bg-amber-500/15 text-amber-300"
                        }`}
                      >
                        {sos.status}
                      </span>
                    </div>

                    <div className="mt-2 flex items-center justify-between text-[11px] text-slate-400">
                      <span className="flex items-center gap-1">
                        <Clock className="h-3 w-3 text-amber-400" />
                        {sos.pingTargets.length} targeted node(s)
                      </span>
                      <span className="font-mono text-rose-300">
                        {formatInr(sos.analysis.estimatedHourlyDowntimeInr)}/hr
                      </span>
                    </div>

                    <div className="mt-2 flex items-center justify-between border-t border-slate-800/70 pt-2">
                      <Link
                        href={`/rescue/${sos.sosId}`}
                        onClick={(e) => e.stopPropagation()}
                        className="inline-flex items-center gap-1 rounded border border-amber-500/40 bg-amber-500/15 px-2.5 py-1 font-mono text-[10px] font-bold text-amber-300 transition hover:bg-amber-500/25"
                      >
                        <span>Open Rescue Command (/rescue/{sos.sosId})</span>
                        <ArrowRight className="h-3 w-3" />
                      </Link>
                    </div>

                    {isExpanded && sos.lockedByNodeId && (
                      <div className="mt-2.5 rounded-md border border-emerald-500/40 bg-emerald-500/10 p-2 text-[11px]">
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-bold text-emerald-300">
                            LOCKED BY {sos.lockedByNodeName}
                          </span>
                          <span className="font-mono text-[10px] text-emerald-200">
                            {sos.challan?.challanNumber}
                          </span>
                        </div>
                        <div className="mt-1 flex items-center justify-between text-[10px] text-emerald-200/80">
                          <span>
                            Bonus +{formatInr(sos.challan?.rescueBonusInr ?? 0)} •{" "}
                            {sos.autoRestock?.orderId}
                          </span>
                          <Link
                            href={`/node/${sos.lockedByNodeId}`}
                            onClick={(e) => e.stopPropagation()}
                            className="font-mono font-bold text-emerald-300 underline"
                          >
                            Responder View
                          </Link>
                        </div>
                      </div>
                    )}

                    {isExpanded && sos.pingTargets.length > 0 && (
                      <div className="mt-2.5 space-y-1.5 border-t border-slate-800 pt-2.5">
                        <p className="text-[10px] font-semibold uppercase tracking-wider text-slate-400">
                          Targeted Nodes (≤5 km Ring)
                        </p>
                        {sos.pingTargets.map((target) => {
                          const sourceMeta = getMatchSourceMeta(target.matchSource);
                          const badgeClass =
                            target.response === "ACCEPTED"
                              ? "bg-emerald-500/20 text-emerald-300"
                              : target.response === "DECLINED"
                              ? "bg-rose-500/20 text-rose-300"
                              : target.response === "EXPIRED"
                              ? "bg-slate-800 text-slate-400"
                              : "bg-amber-500/15 text-amber-300";
                          return (
                            <div
                              key={target.nodeId}
                              onClick={(e) => {
                                e.stopPropagation();
                                setSelectedNodeId(target.nodeId);
                              }}
                              className="flex items-center justify-between gap-2 rounded border border-slate-800/80 bg-slate-900/90 px-2 py-1.5 text-[11px] hover:border-amber-500/40"
                            >
                              <div className="min-w-0 flex-1 pr-1">
                                <p className="truncate font-medium text-slate-200">
                                  {target.nodeName}
                                </p>
                                <p className="mt-0.5 flex flex-wrap items-center gap-1.5 font-mono text-[10px] text-slate-400">
                                  <MapPin className="h-2.5 w-2.5 text-emerald-400" />
                                  <span>{target.distanceKm.toFixed(2)} km</span>
                                  <span>•</span>
                                  <span className="text-sky-300">
                                    {target.matchedSku}
                                  </span>
                                  <span
                                    className={`rounded border px-1 py-0.2 font-mono text-[8.5px] font-bold ${sourceMeta.badgeClass}`}
                                  >
                                    {sourceMeta.label}
                                  </span>
                                </p>
                              </div>
                              <span
                                className={`shrink-0 rounded px-1.5 py-0.5 font-mono text-[9px] font-bold ${badgeClass}`}
                              >
                                {target.response}
                              </span>
                            </div>
                          );
                        })}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </section>

      {/* QR Code Launchpad */}
      <section>
        <QrLaunchpad
          lanUrl={lanUrl}
          publicUrl={publicUrl}
          nodes={state.nodes}
          selectedNodeId={selectedNodeId}
          onSelectNode={setSelectedNodeId}
        />
      </section>

      {/* Cluster Directory */}
      <section className="rounded-xl border border-slate-800 bg-slate-900/90 p-4">
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-sm font-bold uppercase tracking-wider text-slate-100">
              MIDC Cluster Directory ({state.nodes.length} Nodes)
            </h2>
            <p className="text-xs text-slate-400">
              12 SME Factories · 3 Local Bearing/Hardware Dealers · 2 Tourniquet Repair Shops
            </p>
          </div>
          <span className="font-mono text-[11px] text-slate-400">
            Click any row to inspect on radar
          </span>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead>
              <tr className="border-b border-slate-800 text-[11px] uppercase tracking-wider text-slate-400">
                <th className="py-2 pr-3">Code</th>
                <th className="py-2 pr-3">Node</th>
                <th className="py-2 pr-3">Zone</th>
                <th className="py-2 pr-3">Type</th>
                <th className="py-2 pr-3">Machine-DNA</th>
                <th className="py-2 pr-3">Public SKUs</th>
                <th className="py-2 text-right">Mobile Link</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800/70">
              {state.nodes.map((node) => (
                <tr
                  key={node.nodeId}
                  onClick={() => setSelectedNodeId(node.nodeId)}
                  className={`cursor-pointer transition ${
                    selectedNodeId === node.nodeId
                      ? "bg-amber-500/10"
                      : "hover:bg-slate-800/40"
                  }`}
                >
                  <td className="py-2.5 pr-3 font-mono font-bold text-amber-400">
                    {node.shortCode}
                  </td>
                  <td className="py-2.5 pr-3 font-semibold text-slate-100">
                    {node.name}
                  </td>
                  <td className="py-2.5 pr-3 text-slate-300">
                    {formatZoneLabel(node.zone)}
                  </td>
                  <td className="py-2.5 pr-3">
                    <span
                      className={`rounded border px-1.5 py-0.5 font-mono text-[10px] font-semibold ${
                        node.kind === "FACTORY"
                          ? "border-emerald-500/40 bg-emerald-500/10 text-emerald-300"
                          : node.kind === "DEALER"
                          ? "border-sky-500/40 bg-sky-500/10 text-sky-300"
                          : "border-purple-500/40 bg-purple-500/10 text-purple-300"
                      }`}
                    >
                      {node.kind}
                    </span>
                  </td>
                  <td className="py-2.5 pr-3 text-slate-400">
                    {node.machineDna.join(" · ")}
                  </td>
                  <td className="py-2.5 pr-3 font-mono text-slate-200">
                    {node.publicInventory.map((p) => p.sku).join(", ")}
                  </td>
                  <td className="py-2.5 text-right">
                    <Link
                      href={`/node/${node.nodeId}`}
                      onClick={(e) => e.stopPropagation()}
                      className="rounded border border-slate-700 bg-slate-950 px-2 py-1 font-mono text-[10px] font-semibold text-amber-300 hover:border-amber-400"
                    >
                      /node/{node.shortCode}
                    </Link>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
