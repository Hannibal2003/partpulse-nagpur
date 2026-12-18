import { NextRequest, NextResponse } from "next/server";
import { extractShadowRegisterWithGemini } from "@/lib/gemini";
import { resolveImageInput } from "@/lib/imageInput";
import { readDb } from "@/lib/store";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(request: NextRequest) {
  let body: {
    nodeId?: unknown;
    imageDataUrl?: unknown;
    imageUrl?: unknown;
    rawText?: unknown;
    sampleHint?: unknown;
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

  const db = await readDb();
  const node = db.nodes.find((n) => n.nodeId === nodeId);
  if (!node) {
    return NextResponse.json(
      { error: `Unknown node: ${nodeId}` },
      { status: 404 }
    );
  }

  const imageDataUrl =
    typeof body.imageDataUrl === "string" ? body.imageDataUrl : undefined;
  const imageUrl = typeof body.imageUrl === "string" ? body.imageUrl : undefined;
  const rawText = typeof body.rawText === "string" ? body.rawText.trim() : "";
  const sampleHint =
    typeof body.sampleHint === "string" ? body.sampleHint.trim() : undefined;

  const img = await resolveImageInput(imageDataUrl, imageUrl);
  const result = await extractShadowRegisterWithGemini({
    imageBase64: img.base64,
    imageMimeType: img.mimeType,
    rawText,
    sampleHint: [sampleHint, img.hint].filter(Boolean).join(" "),
    compatibilityGroups: db.compatibilityGroups,
  });

  return NextResponse.json(result);
}
