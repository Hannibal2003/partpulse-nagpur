import { NextRequest, NextResponse } from "next/server";
import { analyzePartWithGemini } from "@/lib/gemini";
import { resolveImageInput } from "@/lib/imageInput";
import { readDb } from "@/lib/store";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(request: NextRequest) {
  let body: {
    imageDataUrl?: unknown;
    imageUrl?: unknown;
    voiceNote?: unknown;
    voiceNoteText?: unknown;
    coinScaleUsed?: unknown;
    machineTag?: unknown;
    sampleHint?: unknown;
  };

  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON body" }, { status: 400 });
  }

  const rawNote = body.voiceNote ?? body.voiceNoteText ?? "";
  const voiceNote = typeof rawNote === "string" ? rawNote.trim() : "";
  const coinScaleUsed = Boolean(body.coinScaleUsed);
  const machineTag =
    typeof body.machineTag === "string" && body.machineTag.trim()
      ? body.machineTag.trim()
      : undefined;
  const sampleHint =
    typeof body.sampleHint === "string" && body.sampleHint.trim()
      ? body.sampleHint.trim()
      : undefined;

  const imageDataUrl =
    typeof body.imageDataUrl === "string" && body.imageDataUrl.trim()
      ? body.imageDataUrl.trim()
      : undefined;
  const imageUrl =
    typeof body.imageUrl === "string" && body.imageUrl.trim()
      ? body.imageUrl.trim()
      : undefined;

  const img =
    imageDataUrl || imageUrl
      ? await resolveImageInput(imageDataUrl, imageUrl)
      : {};

  const combinedSampleHint = [sampleHint, img.hint].filter(Boolean).join(" ").trim();
  const db = await readDb();

  const analysis = await analyzePartWithGemini({
    imageBase64: img.base64 || undefined,
    imageMimeType: img.base64 && img.mimeType ? img.mimeType : undefined,
    voiceNote,
    coinScaleUsed,
    machineTag,
    sampleHint: combinedSampleHint || undefined,
    compatibilityGroups: db.compatibilityGroups,
  });

  return NextResponse.json(analysis);
}
