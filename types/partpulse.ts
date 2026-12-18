export type IndustrialZone = "HINGNA_MIDC" | "BUTIBORI_MIDC" | "MIHAN";

export type NodeKind = "FACTORY" | "DEALER" | "REPAIR_SHOP";

export type MachineDnaTag =
  | "CNC Lathe"
  | "Hydraulic Press"
  | "50HP Compressor"
  | "Injection Molder"
  | "VMC Milling"
  | "Power Press"
  | "Industrial Chiller"
  | "Conveyor Drive"
  | "Multi-Brand Bearing & Seal Stock"
  | "Emergency Machining & Rewind";

export type PartCategory =
  | "BEARING"
  | "BELT"
  | "SENSOR"
  | "VALVE"
  | "SEAL"
  | "ELECTRICAL"
  | "CUSTOM_DONOR";

export interface CompatibilityGroup {
  groupId: string;
  canonicalPartName: string;
  category: PartCategory;
  dimensions: string;
  unitPriceInr: number;
  defaultHourlyDowntimeInr: number;
  baselineOemWaitHours: number;
  equivalentSkus: Array<{
    brand: string;
    sku: string;
  }>;
}

export interface PublicStockItem {
  sku: string;
  groupId: string;
  partName: string;
  qty: number;
  binLocation: string;
}

export interface ShadowIndexPayload {
  sku: string;
  groupId: string | null;
  partName: string;
  qty: number;
  rawLine: string;
}

export interface ShadowIndexEntry {
  entryId: string;
  nodeId: string;
  maskedHash: string;
  maskedLabel: string;
  encryptedPayload: string;
  groupId: string | null;
  category: PartCategory;
  confidence: number;
  ingestedAt: string;
  sourcePhotoUrl?: string;
}

export interface CandidateShadowItem {
  sku: string;
  partName: string;
  category: PartCategory;
  qty: number;
  groupId: string | null;
  confidence: number;
  rawLine: string;
}

export interface ClusterNode {
  nodeId: string;
  name: string;
  shortCode: string;
  kind: NodeKind;
  zone: IndustrialZone;
  plotAddress: string;
  lat: number;
  lng: number;
  machineDna: MachineDnaTag[];
  contactPerson: string;
  phoneMask: string;
  online: boolean;
  priorityShieldUntil: string | null;
  publicInventory: PublicStockItem[];
  shadowInventory: ShadowIndexEntry[];
}

export type SosStatus =
  | "PINGING"
  | "ESCALATED_TOURNIQUET"
  | "LOCKED"
  | "RUNNER_DISPATCHED"
  | "HANDED_OVER"
  | "CANCELLED";

export type TimelineStage =
  | "SOS_CREATED"
  | "AI_MATCHED"
  | "TARGETED_PING"
  | "TOURNIQUET_ESCALATED"
  | "SHELF_SNAP_LOCKED"
  | "RUNNER_DISPATCHED"
  | "GATE_OTP_HANDOFF";

export interface TimelineEvent {
  eventId: string;
  stage: TimelineStage;
  timestamp: string;
  actorNodeId?: string;
  summary: string;
}

export interface PingTarget {
  nodeId: string;
  nodeName: string;
  nodeKind: NodeKind;
  zone: IndustrialZone;
  distanceKm: number;
  matchedSku: string;
  matchSource: "PUBLIC_CATALOG" | "SHADOW_INDEX" | "TOURNIQUET_REPAIR";
  score: number;
  pingedAt: string;
  response: "PENDING" | "ACCEPTED" | "DECLINED" | "EXPIRED";
  respondedAt?: string;
  isTourniquetTarget: boolean;
}

export interface ReturnableSwapChallan {
  challanNumber: string;
  issuedAt: string;
  borrowerNodeId: string;
  borrowerName: string;
  lenderNodeId: string;
  lenderName: string;
  partName: string;
  lentSku: string;
  quantity: number;
  partValueInr: number;
  rescueBonusInr: number;
  priorityShieldGranted: boolean;
  isTourniquetDonor: boolean;
  shelfSnapPhotoUrl: string;
  gateOtp: string;
  otpVerifiedAt?: string;
  returnCondition: "OEM_AUTO_RESTOCK_REPLACEMENT" | "TEMP_DONOR_RETURN_48H";
}

export interface OemAutoRestockOrder {
  orderId: string;
  createdAt: string;
  supplierName: string;
  targetLenderNodeId: string;
  targetLenderName: string;
  sku: string;
  partName: string;
  quantity: number;
  status: "ORDERED" | "DISPATCHED_FROM_HUB" | "DELIVERED_TO_LENDER_GATE";
  etaLabel: string;
}

export interface PartAnalysisResult {
  partName: string;
  likelySku: string;
  groupId: string | null;
  category: PartCategory;
  dimensions: string;
  equivalentSkus: string[];
  estimatedUnitPriceInr: number;
  estimatedHourlyDowntimeInr: number;
  confidence: number;
  coinScaleDetected: boolean;
  machineContext: string;
  detectedLanguage: "en" | "hi" | "mr" | "mixed";
  reasoningSummary: string;
  usedFallback: boolean;
}

export interface SosRequest {
  sosId: string;
  createdAt: string;
  updatedAt: string;
  requesterNodeId: string;
  requesterName: string;
  requesterZone: IndustrialZone;
  brokenPartPhotoUrl: string;
  coinScaleUsed: boolean;
  voiceNoteText: string;
  analysis: PartAnalysisResult;
  status: SosStatus;
  demoSpeedAtCreation: boolean;
  countdownSeconds: number;
  expiresAt: string;
  pingTargets: PingTarget[];
  lockedByNodeId?: string;
  lockedByNodeName?: string;
  lockedAt?: string;
  challan?: ReturnableSwapChallan;
  autoRestock?: OemAutoRestockOrder;
  timeline: TimelineEvent[];
}

export interface DemoConfig {
  demoSpeedMode: boolean;
  normalCountdownSeconds: number;
  speedCountdownSeconds: number;
}

export interface DatabaseState {
  version: number;
  lastUpdatedAt: string;
  demoConfig: DemoConfig;
  compatibilityGroups: CompatibilityGroup[];
  nodes: ClusterNode[];
  sosRequests: SosRequest[];
}

export interface SanitizedShadowEntry {
  entryId: string;
  nodeId: string;
  maskedHash: string;
  maskedLabel: string;
  groupId: string | null;
  category: PartCategory;
  confidence: number;
  ingestedAt: string;
}

export interface ClusterSsePayload {
  type: "STATE_SYNC" | "HEARTBEAT";
  version: number;
  timestamp: string;
  lanUrl?: string;
  publicUrl?: string;
  state?: DatabaseState;
}
