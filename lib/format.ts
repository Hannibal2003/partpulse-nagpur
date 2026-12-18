export function formatInr(amount: number): string {
  const rounded = Math.round(amount);
  return `₹${rounded.toLocaleString("en-IN")}`;
}

export function formatCountdown(totalSeconds: number): string {
  const clamped = Math.max(0, Math.floor(totalSeconds));
  const mins = Math.floor(clamped / 60);
  const secs = clamped % 60;
  return `${String(mins).padStart(2, "0")}:${String(secs).padStart(2, "0")}`;
}

export function generateChallanNumber(seq: number): string {
  const year = new Date().getFullYear();
  return `PP-CH-${year}-${String(seq).padStart(4, "0")}`;
}

export function generateGateOtp(): string {
  return String(Math.floor(1000 + Math.random() * 9000));
}

export function computeRescueBonusInr(unitPriceInr: number): number {
  return Math.round(unitPriceInr * 0.18);
}

export function getMatchSourceMeta(
  source: "PUBLIC_CATALOG" | "SHADOW_INDEX" | "TOURNIQUET_REPAIR"
): { label: string; badgeClass: string } {
  switch (source) {
    case "SHADOW_INDEX":
      return {
        label: "SHADOW INDEX",
        badgeClass: "border-cyan-400/60 bg-cyan-500/15 text-cyan-300",
      };
    case "TOURNIQUET_REPAIR":
      return {
        label: "TOURNIQUET REPAIR",
        badgeClass: "border-purple-400/60 bg-purple-500/15 text-purple-200",
      };
    case "PUBLIC_CATALOG":
    default:
      return {
        label: "PUBLIC CATALOG",
        badgeClass: "border-slate-700 bg-slate-900 text-slate-300",
      };
  }
}

export function computeDowntimeSavedInr(params: {
  createdAtIso: string;
  baselineOemWaitHours: number;
  hourlyDowntimeInr: number;
  handoverAtIso?: string | null;
  nowMs?: number;
}): { elapsedHours: number; downtimeExposedInr: number; downtimeSavedInr: number } {
  const createdMs = new Date(params.createdAtIso).getTime();
  const endMs = params.handoverAtIso
    ? new Date(params.handoverAtIso).getTime()
    : (params.nowMs ?? Date.now());
  const elapsedMs = Math.max(0, endMs - createdMs);
  const elapsedHours = elapsedMs / 3_600_000;
  const baselineTotal = params.baselineOemWaitHours * params.hourlyDowntimeInr;
  const exposed = Math.round(elapsedHours * params.hourlyDowntimeInr);
  const saved = Math.max(0, Math.round(baselineTotal - exposed));
  return {
    elapsedHours,
    downtimeExposedInr: exposed,
    downtimeSavedInr: saved,
  };
}
