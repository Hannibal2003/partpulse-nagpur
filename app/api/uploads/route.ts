import fs from "fs/promises";
import path from "path";
import { NextRequest, NextResponse } from "next/server";
import { getUploadsDir } from "@/lib/store";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const MAX_BYTES = 5 * 1024 * 1024;
const ALLOWED_MIME_TO_EXT: Record<string, string> = {
  "image/jpeg": "jpg",
  "image/jpg": "jpg",
  "image/png": "png",
  "image/webp": "webp",
};

function sanitizePrefix(raw: unknown): string {
  if (raw === "part" || raw === "shelf" || raw === "register") {
    return raw;
  }
  return "upload";
}

export async function POST(request: NextRequest) {
  const contentType = request.headers.get("content-type") || "";
  let buffer: Buffer;
  let ext: string;
  let prefix = "upload";

  if (contentType.includes("multipart/form-data")) {
    const formData = await request.formData();
    const file = formData.get("file");
    prefix = sanitizePrefix(formData.get("prefix"));
    if (!(file instanceof File)) {
      return NextResponse.json({ error: "Missing file field" }, { status: 400 });
    }
    const mappedExt = ALLOWED_MIME_TO_EXT[file.type.toLowerCase()];
    if (!mappedExt) {
      return NextResponse.json(
        { error: "Unsupported image type. Use JPEG, PNG, or WEBP." },
        { status: 400 }
      );
    }
    const arrayBuffer = await file.arrayBuffer();
    buffer = Buffer.from(arrayBuffer);
    ext = mappedExt;
  } else {
    let body: { dataUrl?: unknown; prefix?: unknown };
    try {
      body = (await request.json()) as { dataUrl?: unknown; prefix?: unknown };
    } catch {
      return NextResponse.json({ error: "Invalid JSON payload" }, { status: 400 });
    }
    prefix = sanitizePrefix(body.prefix);
    if (typeof body.dataUrl !== "string") {
      return NextResponse.json({ error: "Missing dataUrl" }, { status: 400 });
    }
    const match = body.dataUrl.match(
      /^data:(image\/(?:jpeg|jpg|png|webp));base64,([A-Za-z0-9+/=]+)$/i
    );
    if (!match) {
      return NextResponse.json(
        { error: "Invalid base64 image dataUrl (JPEG, PNG, WEBP supported)" },
        { status: 400 }
      );
    }
    ext = ALLOWED_MIME_TO_EXT[match[1].toLowerCase()];
    buffer = Buffer.from(match[2], "base64");
  }

  if (buffer.byteLength === 0 || buffer.byteLength > MAX_BYTES) {
    return NextResponse.json(
      { error: "Image must be between 1 byte and 5 MB" },
      { status: 400 }
    );
  }

  const uploadsDir = getUploadsDir();
  await fs.mkdir(uploadsDir, { recursive: true });
  const filename = `${prefix}-${Date.now()}-${Math.random()
    .toString(36)
    .slice(2, 8)}.${ext}`;
  const targetPath = path.join(uploadsDir, filename);
  await fs.writeFile(targetPath, buffer);

  return NextResponse.json({
    filename,
    url: `/api/uploads/${filename}`,
    bytes: buffer.byteLength,
  });
}
