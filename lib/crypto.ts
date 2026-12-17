import crypto from "crypto";
import type { PartCategory, ShadowIndexPayload } from "@/types/partpulse";

const DEV_FALLBACK_SECRET = "partpulse-nagpur-shadow-index-2027-secret-key";

function getAesKey(): Buffer {
  const raw = process.env.SHADOW_INDEX_SECRET?.trim() || DEV_FALLBACK_SECRET;
  return crypto.createHash("sha256").update(raw).digest();
}

export function encryptShadowPayload(payload: ShadowIndexPayload): string {
  const key = getAesKey();
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv("aes-256-gcm", key, iv);
  const serialized = JSON.stringify(payload);
  const encrypted = Buffer.concat([
    cipher.update(serialized, "utf8"),
    cipher.final(),
  ]);
  const authTag = cipher.getAuthTag();
  return `${iv.toString("hex")}.${authTag.toString("hex")}.${encrypted.toString("hex")}`;
}

export function decryptShadowPayload(ciphertext: string): ShadowIndexPayload | null {
  try {
    const parts = ciphertext.split(".");
    if (parts.length !== 3) return null;
    const [ivHex, tagHex, dataHex] = parts;
    const decipher = crypto.createDecipheriv(
      "aes-256-gcm",
      getAesKey(),
      Buffer.from(ivHex, "hex")
    );
    decipher.setAuthTag(Buffer.from(tagHex, "hex"));
    const decrypted = Buffer.concat([
      decipher.update(Buffer.from(dataHex, "hex")),
      decipher.final(),
    ]);
    return JSON.parse(decrypted.toString("utf8")) as ShadowIndexPayload;
  } catch {
    return null;
  }
}

export function createMaskedHash(nodeId: string, sku: string, entryId: string): string {
  const digest = crypto
    .createHmac("sha256", getAesKey())
    .update(`${nodeId}:${sku}:${entryId}`)
    .digest("hex")
    .slice(0, 8)
    .toUpperCase();
  return `SHD-${digest}`;
}

export function createMaskedLabel(category: PartCategory): string {
  return `${category} • SKU HASHED [AES-256-GCM LOCKED]`;
}
