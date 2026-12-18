import { NextRequest, NextResponse } from "next/server";
import {
  createMaskedHash,
  createMaskedLabel,
  encryptShadowPayload,
} from "@/lib/crypto";
import { StoreHttpError } from "@/lib/errors";
import { resolveCompatibilityGroup } from "@/lib/matcher";
import { mutateDb } from "@/lib/store";
import type {
  CandidateShadowItem,
  PartCategory,
  ShadowIndexEntry,
} from "@/types/partpulse";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const ALLOWED_CATEGORIES: PartCategory[] = [
  "BEARING",
  "BELT",
  "SENSOR",
  "VALVE",
  "SEAL",
  "ELECTRICAL",
  "CUSTOM_DONOR",
];

function sanitizeCategory(raw: unknown): PartCategory {
  if (typeof raw === "string" && ALLOWED_CATEGORIES.includes(raw as PartCategory)) {
    return raw as PartCategory;
  }
  return "CUSTOM_DONOR";
}

export async function POST(request: NextRequest) {
  let body: {
    nodeId?: unknown;
    items?: unknown;
    sourcePhotoUrl?: unknown;
  };

  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON body" }, { status: 400 });
  }

  const nodeId = typeof body.nodeId === "string" ? body.nodeId.trim() : "";
  if (!nodeId) {
    return NextResponse.json({ error: "nodeId is required" }, { status: 400 });
  }

  const rawItems = Array.isArray(body.items)
    ? (body.items as Array<Partial<CandidateShadowItem>>)
    : [];
  const validItems = rawItems.filter(
    (item) => typeof item?.sku === "string" && item.sku.trim().length > 0
  );

  if (validItems.length === 0) {
    return NextResponse.json(
      { error: "At least one valid SKU item is required" },
      { status: 400 }
    );
  }

  const sourcePhotoUrl =
    typeof body.sourcePhotoUrl === "string" && body.sourcePhotoUrl.trim()
      ? body.sourcePhotoUrl.trim()
      : undefined;

  try {
    const { result } = await mutateDb<{
      addedCount: number;
      maskedEntries: Array<{
        entryId: string;
        nodeId: string;
        maskedHash: string;
        maskedLabel: string;
        category: PartCategory;
        confidence: number;
        ingestedAt: string;
      }>;
    }>((draft) => {
      const node = draft.nodes.find((n) => n.nodeId === nodeId);
      if (!node) {
        throw new StoreHttpError(404, `Unknown node: ${nodeId}`);
      }

      const nowMs = Date.now();
      const ingestedAt = new Date(nowMs).toISOString();
      const addedMasked: Array<{
        entryId: string;
        nodeId: string;
        maskedHash: string;
        maskedLabel: string;
        category: PartCategory;
        confidence: number;
        ingestedAt: string;
      }> = [];

      validItems.forEach((raw, idx) => {
        const sku = String(raw.sku).trim();
        const partName =
          typeof raw.partName === "string" && raw.partName.trim()
            ? raw.partName.trim()
            : sku;
        const qty =
          typeof raw.qty === "number" && Number.isFinite(raw.qty) && raw.qty > 0
            ? Math.round(raw.qty)
            : 1;

        const resolvedGroup = resolveCompatibilityGroup(
          draft.compatibilityGroups,
          {
            groupId: typeof raw.groupId === "string" ? raw.groupId : null,
            likelySku: sku,
            equivalentSkus: [sku, partName],
          }
        );

        const category = sanitizeCategory(
          raw.category ?? resolvedGroup?.category
        );
        const groupId = resolvedGroup?.groupId ?? null;
        const confidence =
          typeof raw.confidence === "number" &&
          raw.confidence > 0 &&
          raw.confidence <= 1
            ? Number(raw.confidence.toFixed(2))
            : 0.9;
        const rawLine =
          typeof raw.rawLine === "string" && raw.rawLine.trim()
            ? raw.rawLine.trim()
            : `${sku} — Qty ${qty}`;

        const entryId = `shd-${nowMs}-${idx}-${Math.random()
          .toString(36)
          .slice(2, 6)}`;

        const encryptedPayload = encryptShadowPayload({
          sku,
          groupId,
          partName,
          qty,
          rawLine,
        });
        const maskedHash = createMaskedHash(node.nodeId, sku, entryId);
        const maskedLabel = createMaskedLabel(category);

        const entry: ShadowIndexEntry = {
          entryId,
          nodeId: node.nodeId,
          maskedHash,
          maskedLabel,
          encryptedPayload,
          groupId,
          category,
          confidence,
          ingestedAt,
          sourcePhotoUrl,
        };

        node.shadowInventory.push(entry);
        addedMasked.push({
          entryId,
          nodeId: node.nodeId,
          maskedHash,
          maskedLabel,
          category,
          confidence,
          ingestedAt,
        });
      });

      return {
        addedCount: addedMasked.length,
        maskedEntries: addedMasked,
      };
    });

    return NextResponse.json(result, { status: 201 });
  } catch (err) {
    if (err instanceof StoreHttpError) {
      return NextResponse.json({ error: err.message }, { status: err.status });
    }
    throw err;
  }
}
