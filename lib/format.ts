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
