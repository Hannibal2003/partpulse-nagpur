import fs from "fs/promises";
import path from "path";
import { NextRequest, NextResponse } from "next/server";
import { analyzePartWithGemini } from "@/lib/gemini";
import { getUploadsDir, readDb } from "@/lib/store";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const EXT_TO_MIME: Record<string, string> = {
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".webp": "image/webp",
};

async function resolveImagePayload(
  imageDataUrl?: string,
  imageUrl?: string
): Promise<{ base64?: string; mimeType?: string; hint?: string }> {
  if (typeof imageDataUrl === "string" && imageDataUrl.startsWith("data:")) {
    const match = imageDataUrl.match(
      /^data:(image\/(?:jpeg|jpg|png|webp));base64,([A-Za-z0-9+/=]+)$/i
    );
    if (match) {
      return {
        mimeType: match[1].toLowerCase() === "image/jpg" ? "image/jpeg" : match[1].toLowerCase(),
        base64: match[2],
      };
    }
  }

  if (typeof imageUrl === "string") {
    const safeName = path.basename(imageUrl);
    if (!/^[a-zA-Z0-9._-]+$/.test(safeName)) {
      return {};
    }
    const ext = path.extname(safeName).toLowerCase();
    const mimeType = EXT_TO_MIME[ext];
    if (!mimeType) return {};

    let diskPath: string | null = null;
    if (imageUrl.startsWith("/samples/")) {
      diskPath = path.join(process.cwd(), "public", "samples", safeName);
    } else if (imageUrl.startsWith("/api/uploads/")) {
      diskPath = path.join(getUploadsDir(), safeName);
    }

    if (diskPath) {
      try {
        const buf = await fs.readFile(diskPath);
        return {
          base64: buf.toString("base64"),
          mimeType,
          hint: safeName,
        };
      } catch {
        return { hint: safeName };
      }
    }
  }

  return {};
}

export async function POST(request: NextRequest) {
  let body: {
    imageDataUrl?: unknown;
    imageUrl?: unknown;
    voiceNote?: unknown;
    coinScaleUsed?: unknown;
    machineTag?: unknown;
    sampleHint?: unknown;
  };

  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON body" }, { status: 400 });
  }

  const voiceNote = typeof body.voiceNote === "string" ? body.voiceNote.trim() : "";
  const coinScaleUsed = Boolean(body.coinScaleUsed);
  const machineTag = typeof body.machineTag === "string" ? body.machineTag.trim() : undefined;
  const sampleHint = typeof body.sampleHint === "string" ? body.sampleHint.trim() : undefined;

  const imageDataUrl =
    typeof body.imageDataUrl === "string" ? body.imageDataUrl : undefined;
  const imageUrl = typeof body.imageUrl === "string" ? body.imageUrl : undefined;

  const img = await resolveImagePayload(imageDataUrl, imageUrl);
  const db = await readDb();

  const analysis = await analyzePartWithGemini({
    imageBase64: img.base64,
    imageMimeType: img.mimeType,
    voiceNote,
    coinScaleUsed,
    machineTag,
    sampleHint: [sampleHint, img.hint].filter(Boolean).join(" "),
    compatibilityGroups: db.compatibilityGroups,
  });

  return NextResponse.json(analysis);
}
