import { NextRequest, NextResponse } from "next/server";
import { decryptShadowPayload } from "@/lib/crypto";
import { readDb } from "@/lib/store";
import type { IndustrialZone, PartCategory } from "@/types/partpulse";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export interface MaskedClusterShadowItem {
  entryId: string;
  nodeId: string;
  nodeShortCode: string;
  nodeName: string;
  zone: IndustrialZone;
  maskedHash: string;
  maskedLabel: string;
  category: PartCategory;
  confidence: number;
  ingestedAt: string;
}

export interface OwnerPlaintextShadowItem {
  entryId: string;
  nodeId: string;
  maskedHash: string;
  sku: string;
  partName: string;
  qty: number;
  groupId: string | null;
  category: PartCategory;
  rawLine: string;
  confidence: number;
  ingestedAt: string;
}

export async function GET(request: NextRequest) {
  const ownerNodeId = request.nextUrl.searchParams.get("ownerNodeId")?.trim() || "";
  const db = await readDb();

  const maskedEntries: MaskedClusterShadowItem[] = [];
  const ownerEntries: OwnerPlaintextShadowItem[] = [];

  for (const node of db.nodes) {
    for (const entry of node.shadowInventory) {
      maskedEntries.push({
        entryId: entry.entryId,
        nodeId: node.nodeId,
        nodeShortCode: node.shortCode,
        nodeName: node.name,
        zone: node.zone,
        maskedHash: entry.maskedHash,
        maskedLabel: entry.maskedLabel,
        category: entry.category,
        confidence: entry.confidence,
        ingestedAt: entry.ingestedAt,
      });

      if (ownerNodeId && node.nodeId === ownerNodeId) {
        const decrypted = decryptShadowPayload(entry.encryptedPayload);
        if (decrypted) {
          ownerEntries.push({
            entryId: entry.entryId,
            nodeId: node.nodeId,
            maskedHash: entry.maskedHash,
            sku: decrypted.sku,
            partName: decrypted.partName,
            qty: decrypted.qty,
            groupId: decrypted.groupId,
            category: entry.category,
            rawLine: decrypted.rawLine,
            confidence: entry.confidence,
            ingestedAt: entry.ingestedAt,
          });
        }
      }
    }
  }

  return NextResponse.json({
    entries: maskedEntries,
    ownerEntries,
    clusterStats: {
      totalShadowSkus: maskedEntries.length,
      nodesWithShadowStock: db.nodes.filter((n) => n.shadowInventory.length > 0)
        .length,
    },
  });
}
