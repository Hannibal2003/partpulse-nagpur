import fs from "fs/promises";
import path from "path";
import type { DatabaseState } from "@/types/partpulse";
import { broadcastStateSync } from "@/lib/events";
import { getLanBaseUrl, getPublicUrlOverride } from "@/lib/network";

const DATA_DIR = path.join(process.cwd(), "data");
const DB_PATH = path.join(DATA_DIR, "db.json");
const SEED_PATH = path.join(DATA_DIR, "seed.json");
const UPLOADS_DIR = path.join(DATA_DIR, "uploads");

const globalForStore = globalThis as unknown as {
  __partpulseDbMutex?: Promise<void>;
};

async function runExclusive<T>(task: () => Promise<T>): Promise<T> {
  const prev = globalForStore.__partpulseDbMutex ?? Promise.resolve();
  let release!: () => void;
  const next = new Promise<void>((resolve) => {
    release = resolve;
  });
  globalForStore.__partpulseDbMutex = prev.then(() => next, () => next);
  await prev;
  try {
    return await task();
  } finally {
    release();
  }
}

async function ensureDirectories(): Promise<void> {
  await fs.mkdir(DATA_DIR, { recursive: true });
  await fs.mkdir(UPLOADS_DIR, { recursive: true });
}

async function loadSeedState(): Promise<DatabaseState> {
  const rawSeed = await fs.readFile(SEED_PATH, "utf8");
  const parsed = JSON.parse(rawSeed) as Omit<DatabaseState, "version" | "lastUpdatedAt"> & {
    version?: number;
    lastUpdatedAt?: string;
  };
  return {
    version: parsed.version ?? 1,
    lastUpdatedAt: parsed.lastUpdatedAt ?? new Date().toISOString(),
    demoConfig: parsed.demoConfig,
    compatibilityGroups: parsed.compatibilityGroups,
    nodes: parsed.nodes,
    sosRequests: parsed.sosRequests ?? [],
  };
}

async function writeAtomicJson(targetPath: string, data: DatabaseState): Promise<void> {
  await ensureDirectories();
  const tmpPath = `${targetPath}.tmp.${process.pid}.${Date.now()}.${Math.random()
    .toString(36)
    .slice(2, 7)}`;
  const serialized = JSON.stringify(data, null, 2);
  await fs.writeFile(tmpPath, serialized, "utf8");

  const maxAttempts = 5;
  for (let attempt = 0; attempt < maxAttempts; attempt++) {
    try {
      await fs.rename(tmpPath, targetPath);
      return;
    } catch (err: unknown) {
      const code = (err as NodeJS.ErrnoException).code;
      const isRetryable = code === "EPERM" || code === "EBUSY" || code === "EACCES";
      if (isRetryable && attempt < maxAttempts - 1) {
        await new Promise((r) => setTimeout(r, 25 * (attempt + 1)));
        continue;
      }
      await fs.unlink(tmpPath).catch(() => undefined);
      throw err;
    }
  }
}

async function bootstrapIfMissing(): Promise<DatabaseState> {
  await ensureDirectories();
  try {
    const raw = await fs.readFile(DB_PATH, "utf8");
    if (!raw.trim()) {
      throw new Error("Empty db.json");
    }
    return JSON.parse(raw) as DatabaseState;
  } catch {
    const seeded = await loadSeedState();
    await writeAtomicJson(DB_PATH, seeded);
    return seeded;
  }
}

export function sanitizeStateForBroadcast(state: DatabaseState): DatabaseState {
  return {
    ...state,
    nodes: state.nodes.map((node) => ({
      ...node,
      shadowInventory: node.shadowInventory.map((entry) => ({
        ...entry,
        groupId: null,
        sourcePhotoUrl: undefined,
        encryptedPayload: "[AES-256-GCM-PROTECTED]",
      })),
    })),
  };
}

export async function readDb(): Promise<DatabaseState> {
  return runExclusive(async () => {
    return bootstrapIfMissing();
  });
}

export async function mutateDb<T>(
  mutator: (draft: DatabaseState) => Promise<T> | T
): Promise<{ state: DatabaseState; result: T }> {
  return mutateDbIf(async (draft) => {
    const result = await mutator(draft);
    return { commit: true, result };
  });
}

export async function mutateDbIf<T>(
  mutator: (
    draft: DatabaseState
  ) => Promise<{ commit: boolean; result: T }> | { commit: boolean; result: T }
): Promise<{ state: DatabaseState; result: T }> {
  return runExclusive(async () => {
    const current = await bootstrapIfMissing();
    const draft = structuredClone(current);
    const { commit, result } = await mutator(draft);
    if (!commit) {
      return { state: sanitizeStateForBroadcast(current), result };
    }
    draft.version = current.version + 1;
    draft.lastUpdatedAt = new Date().toISOString();
    await writeAtomicJson(DB_PATH, draft);
    const sanitized = sanitizeStateForBroadcast(draft);
    broadcastStateSync(sanitized, getLanBaseUrl(), getPublicUrlOverride());
    return { state: sanitized, result };
  });
}

export async function resetDb(preserveDemoSpeed = false): Promise<DatabaseState> {
  return runExclusive(async () => {
    const existing = await bootstrapIfMissing();
    const seeded = await loadSeedState();
    if (preserveDemoSpeed) {
      seeded.demoConfig.demoSpeedMode = existing.demoConfig.demoSpeedMode;
    }
    seeded.version = Math.max(Date.now(), existing.version + 1);
    seeded.lastUpdatedAt = new Date().toISOString();
    await writeAtomicJson(DB_PATH, seeded);
    const sanitized = sanitizeStateForBroadcast(seeded);
    broadcastStateSync(sanitized, getLanBaseUrl(), getPublicUrlOverride());
    return sanitized;
  });
}

export function getUploadsDir(): string {
  return UPLOADS_DIR;
}
