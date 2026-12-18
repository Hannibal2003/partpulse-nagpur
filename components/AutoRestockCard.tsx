"use client";

import React from "react";
import { CheckCircle2, Clock, PackageCheck, Truck } from "lucide-react";
import type { OemAutoRestockOrder } from "@/types/partpulse";

interface AutoRestockCardProps {
  order: OemAutoRestockOrder;
}

const STEPS: Array<{
  status: OemAutoRestockOrder["status"];
  label: string;
}> = [
  { status: "ORDERED", label: "OEM Order Placed" },
  { status: "DISPATCHED_FROM_HUB", label: "Dispatched from Hub" },
  { status: "DELIVERED_TO_LENDER_GATE", label: "Delivered to Lender Gate" },
];

export function AutoRestockCard({ order }: AutoRestockCardProps) {
  const activeIdx = STEPS.findIndex((s) => s.status === order.status);

  return (
    <div className="rounded-xl border border-sky-500/40 bg-slate-900 p-4 space-y-3">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div>
          <div className="flex items-center gap-2">
            <PackageCheck className="h-4 w-4 text-sky-400" />
            <span className="font-mono text-xs font-bold uppercase tracking-wider text-sky-300">
              OEM Auto-Restock Order Confirmation
            </span>
          </div>
          <h3 className="mt-1 font-mono text-base font-extrabold text-slate-50">
            {order.orderId}
          </h3>
          <p className="text-xs text-slate-400">{order.supplierName}</p>
        </div>

        <span className="rounded border border-sky-500/40 bg-sky-500/15 px-2.5 py-1 font-mono text-[10px] font-bold text-sky-300">
          {order.status}
        </span>
      </div>

      <div className="grid gap-2.5 sm:grid-cols-2 text-xs">
        <div className="rounded-lg border border-slate-800 bg-slate-950 p-2.5">
          <p className="text-[10px] uppercase text-slate-400">
            Replacement Ship-To Gate
          </p>
          <p className="mt-0.5 font-semibold text-slate-100">
            {order.targetLenderName}
          </p>
        </div>
        <div className="rounded-lg border border-slate-800 bg-slate-950 p-2.5">
          <p className="text-[10px] uppercase text-slate-400">
            Replenishment SKU
          </p>
          <p className="mt-0.5 font-mono font-bold text-emerald-300">
            {order.sku} (Qty {order.quantity})
          </p>
        </div>
      </div>

      <div className="grid gap-2 sm:grid-cols-3">
        {STEPS.map((step, idx) => {
          const done = idx <= activeIdx;
          return (
            <div
              key={step.status}
              className={`flex items-center gap-2 rounded-lg border px-2.5 py-2 text-xs ${
                done
                  ? "border-emerald-500/40 bg-emerald-500/10 text-emerald-200"
                  : "border-slate-800 bg-slate-950 text-slate-500"
              }`}
            >
              {done ? (
                <CheckCircle2 className="h-3.5 w-3.5 shrink-0 text-emerald-400" />
              ) : idx === 1 ? (
                <Truck className="h-3.5 w-3.5 shrink-0" />
              ) : (
                <Clock className="h-3.5 w-3.5 shrink-0" />
              )}
              <span className="font-semibold">{step.label}</span>
            </div>
          );
        })}
      </div>

      <p className="rounded-lg border border-slate-800 bg-slate-950 px-3 py-2 text-xs text-sky-200">
        ETA: <strong>{order.etaLabel}</strong>
      </p>
    </div>
  );
}
