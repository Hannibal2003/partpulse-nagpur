import { decryptShadowPayload } from "@/lib/crypto";
import { haversineDistanceKm } from "@/lib/geo";
import type {
  ClusterNode,
  CompatibilityGroup,
  PartAnalysisResult,
  PingTarget,
} from "@/types/partpulse";

export const STRICT_MATCH_RADIUS_KM = 5;
export const MAX_INITIAL_PING_TARGETS = 5;

function normalizeToken(value: string): string {
  return value.toLowerCase().replace(/[^a-z0-9]/g, "");
}

export function resolveCompatibilityGroup(
  groups: CompatibilityGroup[],
  analysis: Pick<PartAnalysisResult, "groupId" | "likelySku" | "equivalentSkus">
): CompatibilityGroup | null {
  if (analysis.groupId) {
    const byId = groups.find((g) => g.groupId === analysis.groupId);
    if (byId) return byId;
  }

  const candidateTokens = [
    analysis.likelySku,
    ...analysis.equivalentSkus,
  ].map(normalizeToken);

  for (const group of groups) {
    for (const eq of group.equivalentSkus) {
      const fullNorm = normalizeToken(`${eq.brand} ${eq.sku}`);
      const skuNorm = normalizeToken(eq.sku);
      if (
        candidateTokens.some(
          (tok) =>
            tok.length >= 3 &&
            (tok === fullNorm ||
              tok === skuNorm ||
              tok.includes(skuNorm) ||
              skuNorm.includes(tok))
        )
      ) {
        return group;
      }
    }
  }

  return null;
}

function skuMatchesGroupOrQuery(
  sku: string,
  itemGroupId: string | null,
  targetGroup: CompatibilityGroup | null,
  likelySku: string
): boolean {
  if (targetGroup && itemGroupId === targetGroup.groupId) {
    return true;
  }

  const normItem = normalizeToken(sku);
  if (targetGroup) {
    for (const eq of targetGroup.equivalentSkus) {
      const eqSku = normalizeToken(eq.sku);
      if (normItem.includes(eqSku) || eqSku.includes(normItem)) {
        return true;
      }
    }
  }

  const normQuery = normalizeToken(likelySku);
  return (
    normQuery.length >= 3 &&
    (normItem.includes(normQuery) || normQuery.includes(normItem))
  );
}

export function matchTop5NearbyNodes(params: {
  requester: ClusterNode;
  nodes: ClusterNode[];
  groups: CompatibilityGroup[];
  analysis: PartAnalysisResult;
  nowIso?: string;
}): PingTarget[] {
  const { requester, nodes, groups, analysis } = params;
  const pingedAt = params.nowIso ?? new Date().toISOString();
  const targetGroup = resolveCompatibilityGroup(groups, analysis);
  const normLikely = normalizeToken(analysis.likelySku);

  const candidates: PingTarget[] = [];

  for (const node of nodes) {
    if (!node.online) continue;
    if (node.nodeId === requester.nodeId) continue;
    if (node.kind === "REPAIR_SHOP") continue;

    const distanceKm = haversineDistanceKm(
      requester.lat,
      requester.lng,
      node.lat,
      node.lng
    );
    if (distanceKm > STRICT_MATCH_RADIUS_KM) {
      continue;
    }

    let matchedSku: string | null = null;
    let matchSource: PingTarget["matchSource"] | null = null;
    let availableQty = 0;

    for (const item of node.publicInventory) {
      if (
        item.qty > 0 &&
        skuMatchesGroupOrQuery(
          item.sku,
          item.groupId,
          targetGroup,
          analysis.likelySku
        )
      ) {
        matchedSku = item.sku;
        matchSource = "PUBLIC_CATALOG";
        availableQty = item.qty;
        break;
      }
    }

    if (!matchedSku) {
      for (const shadow of node.shadowInventory) {
        const decrypted = decryptShadowPayload(shadow.encryptedPayload);
        const shadowSku = decrypted?.sku ?? "";
        const shadowQty = decrypted?.qty ?? 1;
        const shadowGroupId = decrypted?.groupId ?? shadow.groupId;
        if (
          shadowQty > 0 &&
          skuMatchesGroupOrQuery(
            shadowSku,
            shadowGroupId,
            targetGroup,
            analysis.likelySku
          )
        ) {
          matchedSku = shadowSku || analysis.likelySku;
          matchSource = "SHADOW_INDEX";
          availableQty = shadowQty;
          break;
        }
      }
    }

    if (!matchedSku || !matchSource) continue;

    const exactSkuBonus =
      normalizeToken(matchedSku) === normLikely ? 15 : 0;
    const proximityBonus = Math.max(0, (STRICT_MATCH_RADIUS_KM - distanceKm) * 10);
    const shieldBonus =
      node.priorityShieldUntil &&
      new Date(node.priorityShieldUntil).getTime() > Date.now()
        ? 12
        : 0;
    const kindBonus = node.kind === "FACTORY" ? 4 : 2;
    const qtyBonus = Math.min(availableQty, 5);
    const score = Math.round(
      100 + exactSkuBonus + proximityBonus + shieldBonus + kindBonus + qtyBonus
    );

    candidates.push({
      nodeId: node.nodeId,
      nodeName: node.name,
      nodeKind: node.kind,
      zone: node.zone,
      distanceKm,
      matchedSku,
      matchSource,
      score,
      pingedAt,
      response: "PENDING",
      isTourniquetTarget: false,
    });
  }

  candidates.sort((a, b) => {
    if (b.score !== a.score) return b.score - a.score;
    return a.distanceKm - b.distanceKm;
  });

  return candidates.slice(0, MAX_INITIAL_PING_TARGETS);
}

export function buildTourniquetTargets(params: {
  requester: ClusterNode;
  nodes: ClusterNode[];
  analysis: PartAnalysisResult;
  nowIso?: string;
}): PingTarget[] {
  const { requester, nodes, analysis } = params;
  const pingedAt = params.nowIso ?? new Date().toISOString();

  return nodes
    .filter((n) => n.online && n.kind === "REPAIR_SHOP")
    .map((shop) => {
      const distanceKm = haversineDistanceKm(
        requester.lat,
        requester.lng,
        shop.lat,
        shop.lng
      );
      return {
        nodeId: shop.nodeId,
        nodeName: shop.name,
        nodeKind: shop.kind,
        zone: shop.zone,
        distanceKm,
        matchedSku:
          shop.publicInventory[0]?.sku ||
          `DONOR-${analysis.likelySku.replace(/\s+/g, "-")}`,
        matchSource: "TOURNIQUET_REPAIR" as const,
        score: Math.max(50, Math.round(90 - distanceKm)),
        pingedAt,
        response: "PENDING" as const,
        isTourniquetTarget: true,
      };
    })
    .sort((a, b) => a.distanceKm - b.distanceKm);
}
