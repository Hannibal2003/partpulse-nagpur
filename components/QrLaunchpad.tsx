"use client";

import React, { useEffect, useState } from "react";
import QRCode from "qrcode";
import { Check, Copy, QrCode, Smartphone } from "lucide-react";
import type { ClusterNode } from "@/types/partpulse";

interface QrLaunchpadProps {
  lanUrl: string;
  publicUrl?: string;
  nodes: ClusterNode[];
  selectedNodeId: string;
  onSelectNode: (nodeId: string) => void;
}

function isLoopbackHost(hostname: string): boolean {
  return (
    hostname === "localhost" ||
    hostname === "127.0.0.1" ||
    hostname === "::1" ||
    hostname === "[::1]"
  );
}

function isPrivateLanHost(hostname: string): boolean {
  return (
    hostname.startsWith("192.168.") ||
    hostname.startsWith("10.") ||
    /^172\.(1[6-9]|2\d|3[0-1])\./.test(hostname)
  );
}

function resolveQrBaseUrl(lanUrl: string, publicUrl?: string): string {
  const override = publicUrl?.trim();
  if (override) {
    return override.replace(/\/+$/, "");
  }

  if (typeof window !== "undefined") {
    const { origin, hostname, protocol } = window.location;
    // Public HTTPS or non-private web domain -> always use window.location.origin
    if (
      protocol === "https:" ||
      (!isLoopbackHost(hostname) && !isPrivateLanHost(hostname))
    ) {
      return origin;
    }
    // Accessed on localhost -> prefer detected Wi-Fi LAN IPv4 so phones can scan
    if (isLoopbackHost(hostname) && lanUrl && !lanUrl.includes("localhost") && !lanUrl.includes("127.0.0.1")) {
      return lanUrl.replace(/\/+$/, "");
    }
    return origin;
  }

  return lanUrl || "http://localhost:3000";
}

interface FeaturedQrCard {
  key: string;
  title: string;
  subtitle: string;
  badge: string;
  badgeClass: string;
  path: string;
}

export function QrLaunchpad({
  lanUrl,
  publicUrl,
  nodes,
  selectedNodeId,
  onSelectNode,
}: QrLaunchpadProps) {
  const [qrDataUrls, setQrDataUrls] = useState<Record<string, string>>({});
  const [copiedKey, setCopiedKey] = useState<string | null>(null);

  const baseUrl = resolveQrBaseUrl(lanUrl, publicUrl);

  const repairNode =
    nodes.find((n) => n.nodeId === "rep-hingna-01") ??
    nodes.find((n) => n.kind === "REPAIR_SHOP");

  const factoryBNode =
    nodes.find((n) => n.nodeId === "fac-hingna-02") ?? nodes[1];

  const featuredCards: FeaturedQrCard[] = [
    {
      key: "sos",
      title: "Technician SOS",
      subtitle: "Capture broken part + voice note",
      badge: "/sos",
      badgeClass: "border-amber-500/40 bg-amber-500/15 text-amber-300",
      path: "/sos",
    },
    ...(factoryBNode
      ? [
          {
            key: "factory-b",
            title: `Factory B (${factoryBNode.shortCode})`,
            subtitle: factoryBNode.name,
            badge: "RESPONDER",
            badgeClass: "border-emerald-500/40 bg-emerald-500/15 text-emerald-300",
            path: `/node/${factoryBNode.nodeId}`,
          },
        ]
      : []),
    ...(repairNode
      ? [
          {
            key: "repair-shop",
            title: `Repair Shop (${repairNode.shortCode})`,
            subtitle: repairNode.name,
            badge: "TOURNIQUET",
            badgeClass: "border-purple-500/40 bg-purple-500/15 text-purple-300",
            path: `/node/${repairNode.nodeId}`,
          },
        ]
      : []),
  ];

  const customNode = nodes.find((n) => n.nodeId === selectedNodeId);

  useEffect(() => {
    let active = true;
    async function generateAll() {
      const entries: Array<[string, string]> = featuredCards.map((c) => [
        c.key,
        `${baseUrl}${c.path}`,
      ]);
      if (customNode) {
        entries.push(["custom", `${baseUrl}/node/${customNode.nodeId}`]);
      }

      const nextMap: Record<string, string> = {};
      for (const [k, url] of entries) {
        try {
          nextMap[k] = await QRCode.toDataURL(url, {
            width: 176,
            margin: 1,
            color: { dark: "#0f172a", light: "#ffffff" },
          });
        } catch {
          // Ignore QR generation error
        }
      }
      if (active) {
        setQrDataUrls(nextMap);
      }
    }
    void generateAll();
    return () => {
      active = false;
    };
  }, [baseUrl, selectedNodeId, nodes.length]);

  const handleCopy = async (key: string, fullUrl: string) => {
    try {
      await navigator.clipboard.writeText(fullUrl);
      setCopiedKey(key);
      setTimeout(() => setCopiedKey(null), 1500);
    } catch {
      // Clipboard may require HTTPS; ignore silently
    }
  };

  return (
    <div className="rounded-xl border border-slate-800 bg-slate-900/90 p-4">
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <QrCode className="h-4 w-4 text-amber-400" />
          <div>
            <h2 className="text-sm font-bold uppercase tracking-wider text-slate-100">
              Judge &amp; Stage Phone QR Launchpad
            </h2>
            <p className="text-xs text-slate-400 break-all">
              Mobile target URL:{" "}
              <span className="font-mono text-amber-300">{baseUrl}</span>
            </p>
          </div>
        </div>
        <span className="inline-flex items-center gap-1 rounded border border-slate-700 bg-slate-950 px-2.5 py-1 font-mono text-[11px] text-slate-300">
          <Smartphone className="h-3.5 w-3.5 text-emerald-400" />
          100% Offline QR
        </span>
      </div>

      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        {featuredCards.map((card) => {
          const fullUrl = `${baseUrl}${card.path}`;
          return (
            <div
              key={card.key}
              className="flex flex-col justify-between rounded-lg border border-slate-800 bg-slate-950 p-3"
            >
              <div>
                <div className="flex items-center justify-between gap-1">
                  <span className="text-xs font-bold text-slate-100">
                    {card.title}
                  </span>
                  <span
                    className={`rounded border px-1.5 py-0.5 font-mono text-[9px] font-bold ${card.badgeClass}`}
                  >
                    {card.badge}
                  </span>
                </div>
                <p className="mt-0.5 truncate text-[11px] text-slate-400">
                  {card.subtitle}
                </p>
              </div>

              <div className="my-3 flex justify-center">
                {qrDataUrls[card.key] ? (
                  <img
                    src={qrDataUrls[card.key]}
                    alt={`QR for ${card.title}`}
                    className="h-32 w-32 rounded-md bg-white p-1.5"
                  />
                ) : (
                  <div className="h-32 w-32 animate-pulse rounded-md bg-slate-800" />
                )}
              </div>

              <button
                type="button"
                onClick={() => void handleCopy(card.key, fullUrl)}
                className="flex items-center justify-between gap-1 rounded border border-slate-800 bg-slate-900 px-2 py-1 font-mono text-[10px] text-slate-300 hover:border-slate-600 cursor-pointer"
              >
                <span className="truncate">{card.path}</span>
                {copiedKey === card.key ? (
                  <Check className="h-3 w-3 shrink-0 text-emerald-400" />
                ) : (
                  <Copy className="h-3 w-3 shrink-0 text-slate-400" />
                )}
              </button>
            </div>
          );
        })}

        {/* Any Cluster Node Switcher QR */}
        <div className="flex flex-col justify-between rounded-lg border border-slate-800 bg-slate-950 p-3">
          <div>
            <div className="flex items-center justify-between gap-1">
              <span className="text-xs font-bold text-slate-100">
                Any Cluster Node
              </span>
              <span className="rounded border border-slate-700 bg-slate-900 px-1.5 py-0.5 font-mono text-[9px] text-slate-300">
                17 NODES
              </span>
            </div>
            <select
              aria-label="Select cluster node for QR code"
              value={selectedNodeId}
              onChange={(e) => onSelectNode(e.target.value)}
              className="mt-1.5 w-full rounded border border-slate-700 bg-slate-900 px-2 py-1 text-[11px] text-slate-200 focus:border-amber-400 focus:outline-none"
            >
              {nodes.map((n) => (
                <option key={n.nodeId} value={n.nodeId}>
                  {n.shortCode} — {n.name}
                </option>
              ))}
            </select>
          </div>

          <div className="my-3 flex justify-center">
            {qrDataUrls["custom"] ? (
              <img
                src={qrDataUrls["custom"]}
                alt="QR for selected cluster node"
                className="h-32 w-32 rounded-md bg-white p-1.5"
              />
            ) : (
              <div className="h-32 w-32 animate-pulse rounded-md bg-slate-800" />
            )}
          </div>

          {customNode && (
            <button
              type="button"
              onClick={() =>
                void handleCopy("custom", `${baseUrl}/node/${customNode.nodeId}`)
              }
              className="flex items-center justify-between gap-1 rounded border border-slate-800 bg-slate-900 px-2 py-1 font-mono text-[10px] text-slate-300 hover:border-slate-600 cursor-pointer"
            >
              <span className="truncate">/node/{customNode.nodeId}</span>
              {copiedKey === "custom" ? (
                <Check className="h-3 w-3 shrink-0 text-emerald-400" />
              ) : (
                <Copy className="h-3 w-3 shrink-0 text-slate-400" />
              )}
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
