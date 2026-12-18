import { NextRequest, NextResponse } from "next/server";
import { decryptShadowPayload, encryptShadowPayload } from "@/lib/crypto";
import { StoreHttpError } from "@/lib/errors";
import {
  computeRescueBonusInr,
  formatInr,
  generateChallanNumber,
  generateGateOtp,
} from "@/lib/format";
import { mutateDb } from "@/lib/store";
import type {
  OemAutoRestockOrder,
  ReturnableSwapChallan,
  SosRequest,
} from "@/types/partpulse";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(
  request: NextRequest,
  context: { params: Promise<{ sosId: string }> }
) {
  const { sosId } = await context.params;

  let body: { nodeId?: unknown; shelfSnapPhotoUrl?: unknown };
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON body" }, { status: 400 });
  }

  const nodeId = typeof body.nodeId === "string" ? body.nodeId.trim() : "";
  const shelfSnapPhotoUrl =
    typeof body.shelfSnapPhotoUrl === "string"
      ? body.shelfSnapPhotoUrl.trim()
      : "";

  if (!nodeId) {
    return NextResponse.json({ error: "nodeId is required" }, { status: 400 });
  }
  if (!shelfSnapPhotoUrl) {
    return NextResponse.json(
      { error: "Shelf-Snap photo is required to lock swap" },
      { status: 400 }
    );
  }

  try {
    const { result } = await mutateDb<{
      sos: SosRequest;
      challan: ReturnableSwapChallan;
      autoRestock: OemAutoRestockOrder;
    }>((draft) => {
      const sos = draft.sosRequests.find((s) => s.sosId === sosId);
      if (!sos) {
        throw new StoreHttpError(404, `SOS not found: ${sosId}`);
      }

      if (
        sos.status === "LOCKED" ||
        sos.status === "RUNNER_DISPATCHED" ||
        sos.status === "HANDED_OVER" ||
        sos.status === "CANCELLED"
      ) {
        throw new StoreHttpError(
          409,
          `Swap already locked by ${sos.lockedByNodeName || "another responder"}`
        );
      }

      const lenderNode = draft.nodes.find((n) => n.nodeId === nodeId);
      if (!lenderNode) {
        throw new StoreHttpError(404, `Responder node not found: ${nodeId}`);
      }

      const target = sos.pingTargets.find((t) => t.nodeId === nodeId);
      if (!target) {
        throw new StoreHttpError(
          403,
          `Node ${nodeId} was not targeted on SOS ${sosId}`
        );
      }

      if (target.response === "DECLINED") {
        throw new StoreHttpError(
          409,
          `Node ${nodeId} previously declined SOS ${sosId}`
        );
      }

      const nowMs = Date.now();
      const nowIso = new Date(nowMs).toISOString();

      const compatGroup = draft.compatibilityGroups.find(
        (g) => g.groupId === sos.analysis.groupId
      );
      const partValueInr =
        sos.analysis.estimatedUnitPriceInr > 0
          ? sos.analysis.estimatedUnitPriceInr
          : compatGroup?.unitPriceInr ?? 850;
      const rescueBonusInr = computeRescueBonusInr(partValueInr);

      // Grant 30-day Priority Shield on the lender node
      const shieldExpiry = new Date(
        nowMs + 30 * 24 * 60 * 60 * 1000
      ).toISOString();
      lenderNode.priorityShieldUntil = shieldExpiry;

      // Decrement public stock or re-encrypt decremented Shadow Index stock
      const stockItem = lenderNode.publicInventory.find(
        (item) => item.sku === target.matchedSku && item.qty > 0
      );
      if (stockItem) {
        stockItem.qty -= 1;
      } else if (target.matchSource === "SHADOW_INDEX") {
        for (const shadow of lenderNode.shadowInventory) {
          const payload = decryptShadowPayload(shadow.encryptedPayload);
          if (payload && payload.sku === target.matchedSku && payload.qty > 0) {
            shadow.encryptedPayload = encryptShadowPayload({
              ...payload,
              qty: payload.qty - 1,
            });
            break;
          }
        }
      }

      const isTourniquetDonor =
        lenderNode.kind === "REPAIR_SHOP" || target.isTourniquetTarget;

      const existingChallans = draft.sosRequests.filter((s) =>
        Boolean(s.challan)
      ).length;
      const challanNumber = generateChallanNumber(existingChallans + 1);
      const gateOtp = generateGateOtp();

      const challan: ReturnableSwapChallan = {
        challanNumber,
        issuedAt: nowIso,
        borrowerNodeId: sos.requesterNodeId,
        borrowerName: sos.requesterName,
        lenderNodeId: lenderNode.nodeId,
        lenderName: lenderNode.name,
        partName: sos.analysis.partName,
        lentSku: target.matchedSku,
        quantity: 1,
        partValueInr,
        rescueBonusInr,
        priorityShieldGranted: true,
        isTourniquetDonor,
        shelfSnapPhotoUrl,
        gateOtp,
        returnCondition: isTourniquetDonor
          ? "TEMP_DONOR_RETURN_48H"
          : "OEM_AUTO_RESTOCK_REPLACEMENT",
      };

      const autoRestock: OemAutoRestockOrder = {
        orderId: `OEM-NGP-${9001 + existingChallans}`,
        createdAt: nowIso,
        supplierName: isTourniquetDonor
          ? "Nagpur OEM Express Replenishment (Borrower Backup)"
          : "Nagpur Authorized Industrial Bearing & Spares Depot",
        targetLenderNodeId: lenderNode.nodeId,
        targetLenderName: lenderNode.name,
        sku: target.matchedSku,
        partName: sos.analysis.partName,
        quantity: 1,
        status: "ORDERED",
        etaLabel: isTourniquetDonor
          ? "48h Donor Return + OEM Replacement Ordered"
          : "Tomorrow 10:30 AM (Auto-Restock Guaranteed)",
      };

      sos.status = "LOCKED";
      sos.updatedAt = nowIso;
      sos.lockedByNodeId = lenderNode.nodeId;
      sos.lockedByNodeName = lenderNode.name;
      sos.lockedAt = nowIso;
      sos.challan = challan;
      sos.autoRestock = autoRestock;

      for (const ping of sos.pingTargets) {
        if (ping.nodeId === nodeId) {
          ping.response = "ACCEPTED";
          ping.respondedAt = nowIso;
        } else if (ping.response === "PENDING") {
          ping.response = "EXPIRED";
        }
      }

      sos.timeline.push({
        eventId: `evt-${nowMs}-${Math.random().toString(36).slice(2, 6)}`,
        stage: "SHELF_SNAP_LOCKED",
        timestamp: nowIso,
        actorNodeId: lenderNode.nodeId,
        summary: `${lenderNode.name} (${lenderNode.shortCode}) locked swap via Shelf-Snap (${target.matchedSku}). Challan ${challanNumber} issued • Rescue Bonus ${formatInr(
          rescueBonusInr
        )}.`,
      });

      return { sos, challan, autoRestock };
    });

    return NextResponse.json(result);
  } catch (err) {
    if (err instanceof StoreHttpError) {
      return NextResponse.json({ error: err.message }, { status: err.status });
    }
    throw err;
  }
}
