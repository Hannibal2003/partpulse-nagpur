"use client";

import React from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  Activity,
  DatabaseZap,
  Gauge,
  Radio,
  RotateCcw,
  Siren,
} from "lucide-react";
import { useClusterSync } from "@/components/ClusterProvider";

export function HeaderBar() {
  const pathname = usePathname();
  const {
    state,
    syncStatus,
    togglingSpeed,
    resettingDemo,
    toggleDemoSpeedMode,
    resetDemoState,
  } = useClusterSync();

  const demoSpeed = state?.demoConfig.demoSpeedMode ?? false;

  const navLinks = [
    { href: "/", label: "Control Tower", icon: Activity, prefetch: true },
    { href: "/sos", label: "Technician SOS", icon: Siren, prefetch: true },
    {
      href: "/shadow-index",
      label: "Shadow Index",
      icon: DatabaseZap,
      prefetch: true,
    },
  ];

  return (
    <header className="no-print sticky top-0 z-40 border-b border-slate-800 bg-slate-950/95 backdrop-blur-md">
      <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-3 px-4 py-3">
        <div className="flex items-center gap-3">
          <Link href="/" className="flex items-center gap-2.5 group">
            <div className="flex h-9 w-9 items-center justify-center rounded-lg border border-amber-500/40 bg-amber-500/15 text-amber-400 shadow-sm shadow-amber-500/10">
              <Radio className="h-5 w-5" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <span className="text-base font-bold tracking-tight text-slate-50">
                  PartPulse
                </span>
                <span className="rounded border border-amber-500/40 bg-amber-500/10 px-1.5 py-0.5 font-mono text-[10px] font-semibold uppercase tracking-wider text-amber-400">
                  Nagpur MIDC
                </span>
              </div>
              <p className="text-[11px] text-slate-400">
                Zero-Inventory Industrial Spare-Part Blood Bank
              </p>
            </div>
          </Link>
        </div>

        <nav className="flex max-w-full flex-wrap items-center gap-1 rounded-lg border border-slate-800 bg-slate-900/90 p-1">
          {navLinks.map((item) => {
            const Icon = item.icon;
            const active =
              item.href === "/"
                ? pathname === "/"
                : pathname.startsWith(item.href);
            return (
              <Link
                key={item.href}
                href={item.href}
                prefetch={item.prefetch}
                className={`flex items-center gap-1.5 rounded-md px-2.5 py-1.5 text-[11px] sm:px-3 sm:text-xs font-semibold transition ${
                  active
                    ? "bg-amber-500 text-slate-950 shadow-sm"
                    : "text-slate-300 hover:bg-slate-800 hover:text-white"
                }`}
              >
                <Icon className="h-3.5 w-3.5" />
                <span>{item.label}</span>
              </Link>
            );
          })}
        </nav>

        <div className="flex flex-wrap items-center gap-2">
          <div
            className="flex items-center gap-1.5 rounded-md border border-slate-800 bg-slate-900 px-2.5 py-1.5 font-mono text-[11px]"
            title="Realtime cluster synchronization status"
          >
            <span
              className={`h-2 w-2 rounded-full ${
                syncStatus === "SSE_LIVE"
                  ? "bg-emerald-400 animate-pulse"
                  : syncStatus === "POLL_FALLBACK"
                  ? "bg-amber-400 animate-pulse"
                  : "bg-slate-500"
              }`}
            />
            <span className="text-slate-300">
              {syncStatus === "SSE_LIVE"
                ? "LIVE SYNC"
                : syncStatus === "POLL_FALLBACK"
                ? "1.5s POLL"
                : "SYNCING"}
            </span>
          </div>

          <button
            type="button"
            onClick={() => void toggleDemoSpeedMode()}
            disabled={togglingSpeed || !state}
            aria-pressed={demoSpeed}
            className={`flex max-w-full items-center gap-1.5 rounded-md border px-2.5 py-1.5 text-left text-[11px] sm:gap-2 sm:px-3 sm:text-xs font-semibold transition cursor-pointer ${
              demoSpeed
                ? "border-amber-400 bg-amber-500/20 text-amber-300 shadow-sm shadow-amber-500/20"
                : "border-slate-700 bg-slate-900 text-slate-300 hover:border-slate-500"
            }`}
            title="Toggle between 7-minute production timer and 15-second live stage judging timer"
          >
            <Gauge className="h-3.5 w-3.5 shrink-0 text-amber-400" />
            <span className="leading-tight">Demo Speed Mode (15s Tourniquet Timer)</span>
            <span
              className={`shrink-0 rounded px-1.5 py-0.5 font-mono text-[10px] font-bold ${
                demoSpeed
                  ? "bg-amber-400 text-slate-950"
                  : "bg-slate-800 text-slate-400"
              }`}
            >
              {demoSpeed ? "ON" : "OFF"}
            </span>
          </button>

          <button
            type="button"
            onClick={() => void resetDemoState()}
            disabled={resettingDemo}
            className="flex items-center gap-1.5 rounded-md border border-slate-700 bg-slate-900 px-2.5 py-1.5 text-xs font-medium text-slate-300 transition hover:border-slate-500 hover:text-white cursor-pointer disabled:opacity-50"
            title="Reset runtime store back to clean Nagpur MIDC cluster seed"
          >
            <RotateCcw
              className={`h-3.5 w-3.5 ${resettingDemo ? "animate-spin" : ""}`}
            />
            <span className="hidden sm:inline">Reset Demo</span>
          </button>
        </div>
      </div>
    </header>
  );
}
