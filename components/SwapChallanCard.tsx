"use client";

import React from "react";
import {
  BadgeIndianRupee,
  CheckCircle2,
  FileText,
  Printer,
  ShieldCheck,
  Wrench,
} from "lucide-react";
import { formatInr } from "@/lib/format";
import type { ReturnableSwapChallan } from "@/types/partpulse";

interface SwapChallanCardProps {
  challan: ReturnableSwapChallan;
  sosId: string;
}

export function SwapChallanCard({ challan, sosId }: SwapChallanCardProps) {
  return (
    <div className="print-surface rounded-xl border border-slate-700 bg-slate-900 p-4 space-y-4">
      <div className="flex flex-wrap items-start justify-between gap-3 border-b border-slate-800 pb-3">
        <div>
          <div className="flex items-center gap-2">
            <FileText className="h-4 w-4 text-amber-400" />
            <span className="font-mono text-xs font-bold uppercase tracking-wider text-amber-400">
              Digital Returnable Swap Challan
            </span>
          </div>
          <h3 className="mt-1 font-mono text-lg font-extrabold text-slate-50">
            {challan.challanNumber}
          </h3>
          <p className="text-[11px] text-slate-400">
            SOS Ref: {sosId} • Issued{" "}
            {new Date(challan.issuedAt).toLocaleString("en-IN")}
          </p>
        </div>

        <button
          type="button"
          onClick={() => window.print()}
          className="no-print inline-flex items-center gap-1.5 rounded-lg border border-slate-700 bg-slate-950 px-3 py-1.5 text-xs font-bold text-slate-200 transition hover:border-amber-400 hover:text-amber-300 cursor-pointer"
        >
          <Printer className="h-3.5 w-3.5" />
          <span>Print Challan</span>
        </button>
      </div>

      {/* GST-Free Non-Commercial Clause */}
      <div className="rounded-lg border border-slate-800 bg-slate-950 px-3 py-2 text-[11px] text-slate-300">
        <strong className="text-amber-300">
          NON-COMMERCIAL RETURNABLE INDUSTRIAL LOAN (CGST RULE 55):
        </strong>{" "}
        {challan.isTourniquetDonor
          ? "TEMP_DONOR_RETURN_48H — Bench-tested temporary donor assembly loaned for emergency machine recovery; borrower commits to return within 48 hours upon OEM repair."
          : "OEM_AUTO_RESTOCK_REPLACEMENT — Zero-sale spare-part mutual swap; PartPulse auto-ships brand-new OEM replacement directly to the lender's factory gate."}
      </div>

      <div className="grid gap-3 sm:grid-cols-2 text-xs">
        <div className="rounded-lg border border-slate-800 bg-slate-950 p-3">
          <p className="text-[10px] font-semibold uppercase tracking-wider text-slate-400">
            Borrower (SOS Gate)
          </p>
          <p className="mt-0.5 font-bold text-slate-100">
            {challan.borrowerName}
          </p>
          <p className="font-mono text-[11px] text-slate-400">
            {challan.borrowerNodeId}
          </p>
        </div>

        <div className="rounded-lg border border-slate-800 bg-slate-950 p-3">
          <p className="text-[10px] font-semibold uppercase tracking-wider text-slate-400">
            Lender (Responder Gate)
          </p>
          <p className="mt-0.5 font-bold text-emerald-300">
            {challan.lenderName}
          </p>
          <p className="font-mono text-[11px] text-slate-400">
            {challan.lenderNodeId}
          </p>
        </div>
      </div>

      <div className="grid gap-3 sm:grid-cols-12">
        <div className="sm:col-span-7 space-y-2 text-xs">
          <div className="flex items-center justify-between rounded-lg border border-slate-800 bg-slate-950 px-3 py-2">
            <span className="text-slate-400">Part &amp; Lent SKU</span>
            <span className="font-mono font-bold text-slate-100">
              {challan.lentSku} (Qty {challan.quantity})
            </span>
          </div>
          <div className="flex items-center justify-between rounded-lg border border-slate-800 bg-slate-950 px-3 py-2">
            <span className="text-slate-400">Assessed Part Value</span>
            <span className="font-mono font-semibold text-slate-200">
              {formatInr(challan.partValueInr)}
            </span>
          </div>
          <div className="flex items-center justify-between rounded-lg border border-amber-500/30 bg-amber-500/10 px-3 py-2">
            <span className="flex items-center gap-1.5 font-semibold text-amber-300">
              <BadgeIndianRupee className="h-3.5 w-3.5" />
              18% Rescue Bonus
            </span>
            <span className="font-mono font-bold text-amber-300">
              +{formatInr(challan.rescueBonusInr)}
            </span>
          </div>

          <div className="flex flex-wrap gap-2 pt-1">
            {challan.priorityShieldGranted && (
              <span className="inline-flex items-center gap-1 rounded border border-emerald-500/40 bg-emerald-500/15 px-2.5 py-1 font-mono text-[10px] font-bold text-emerald-300">
                <ShieldCheck className="h-3.5 w-3.5" />
                30-DAY PRIORITY SHIELD GRANTED
              </span>
            )}
            {challan.isTourniquetDonor && (
              <span className="inline-flex items-center gap-1 rounded border border-purple-400/50 bg-purple-500/15 px-2.5 py-1 font-mono text-[10px] font-bold text-purple-200">
                <Wrench className="h-3.5 w-3.5" />
                TEMP_DONOR_RETURN_48H
              </span>
            )}
          </div>
        </div>

        <div className="sm:col-span-5 flex flex-col justify-between rounded-lg border border-slate-800 bg-slate-950 p-2.5">
          <p className="mb-1.5 text-[10px] font-semibold uppercase tracking-wider text-slate-400">
            Shelf-Snap Proof
          </p>
          <img
            src={challan.shelfSnapPhotoUrl}
            alt="Shelf-Snap challan proof"
            className="h-28 w-full rounded object-contain bg-slate-900"
          />
          <div className="mt-2 flex items-center justify-between text-[11px]">
            <span className="text-slate-400">Gate OTP Status</span>
            {challan.otpVerifiedAt ? (
              <span className="inline-flex items-center gap-1 font-mono font-bold text-emerald-400">
                <CheckCircle2 className="h-3.5 w-3.5" />
                VERIFIED
              </span>
            ) : (
              <span className="font-mono font-bold text-amber-300">
                AWAITING HANDOFF
              </span>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
