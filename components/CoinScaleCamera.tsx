"use client";

import React, { useRef, useState } from "react";
import { Camera, CheckCircle2, Coins, ImageIcon, Sparkles, Upload, X } from "lucide-react";

interface CoinScaleCameraProps {
  photoUrl: string;
  coinScaleUsed: boolean;
  onToggleCoinScale: (used: boolean) => void;
  onPhotoReady: (result: { photoUrl: string; imageDataUrl?: string; sampleHint?: string }) => void;
  onClearPhoto?: () => void;
}

const SAMPLE_BEARING_URL = "/samples/broken-bearing-6205.png";

async function downscaleImageToDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error("Failed to read selected file"));
    reader.onload = () => {
      const img = new Image();
      img.onerror = () => reject(new Error("Failed to decode image"));
      img.onload = () => {
        const maxDim = 1024;
        let { width, height } = img;
        if (width > maxDim || height > maxDim) {
          const ratio = Math.min(maxDim / width, maxDim / height);
          width = Math.round(width * ratio);
          height = Math.round(height * ratio);
        }
        const canvas = document.createElement("canvas");
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext("2d");
        if (!ctx) {
          resolve(String(reader.result));
          return;
        }
        ctx.drawImage(img, 0, 0, width, height);
        resolve(canvas.toDataURL("image/jpeg", 0.85));
      };
      img.src = String(reader.result);
    };
    reader.readAsDataURL(file);
  });
}

export function CoinScaleCamera({
  photoUrl,
  coinScaleUsed,
  onToggleCoinScale,
  onPhotoReady,
  onClearPhoto,
}: CoinScaleCameraProps) {
  const inputRef = useRef<HTMLInputElement | null>(null);
  const [uploading, setUploading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const handleFileChange = async (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (!file) return;
    setErrorMsg(null);
    setUploading(true);
    try {
      const dataUrl = await downscaleImageToDataUrl(file);
      const res = await fetch("/api/uploads", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ dataUrl, prefix: "part" }),
      });
      if (!res.ok) {
        const err = (await res.json()) as { error?: string };
        throw new Error(err.error || "Upload failed");
      }
      const uploaded = (await res.json()) as { url: string };
      onPhotoReady({
        photoUrl: uploaded.url,
        imageDataUrl: dataUrl,
        sampleHint: file.name,
      });
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Could not process photo");
    } finally {
      setUploading(false);
      if (inputRef.current) inputRef.current.value = "";
    }
  };

  const handleUseSamplePhoto = () => {
    setErrorMsg(null);
    onToggleCoinScale(true);
    onPhotoReady({
      photoUrl: SAMPLE_BEARING_URL,
      sampleHint: "broken-bearing-6205.png 6205-2RS",
    });
  };

  return (
    <div className="rounded-xl border border-slate-800 bg-slate-900/90 p-4">
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <div>
          <h2 className="text-sm font-bold uppercase tracking-wider text-slate-100">
            1. Broken Part Photo + ₹10 Coin Scale
          </h2>
          <p className="text-xs text-slate-400">
            Place a ₹10 coin (27mm Ø) next to the broken part for visual calibration
          </p>
        </div>

        <button
          type="button"
          onClick={handleUseSamplePhoto}
          className="inline-flex items-center gap-1.5 rounded-md border border-slate-700 bg-slate-950 px-2.5 py-1.5 text-[11px] font-semibold text-amber-300 transition hover:border-amber-400 cursor-pointer"
        >
          <Sparkles className="h-3.5 w-3.5" />
          Use Sample Photo
        </button>
      </div>

      {/* Preview + ₹10 Coin 27mm Calibration SVG Overlay */}
      <div className="relative overflow-hidden rounded-lg border border-slate-800 bg-slate-950">
        {photoUrl ? (
          <img
            src={photoUrl}
            alt="Broken industrial spare part preview"
            className="h-56 w-full object-contain bg-slate-950"
          />
        ) : (
          <div className="flex h-56 flex-col items-center justify-center gap-2 px-4 text-center">
            <ImageIcon className="h-10 w-10 text-slate-600" />
            <p className="text-xs font-medium text-slate-300">
              Tap Capture / Upload below to photograph the damaged spare part
            </p>
            <p className="text-[11px] text-slate-500">
              Auto-downscaled locally for fast MIDC mobile networks
            </p>
          </div>
        )}

        {coinScaleUsed && (
          <svg
            viewBox="0 0 640 360"
            className="pointer-events-none absolute inset-0 h-full w-full"
            aria-hidden="true"
          >
            {/* Calibration corner brackets */}
            <path d="M 24 52 L 24 24 L 52 24" fill="none" stroke="#f59e0b" strokeWidth="2.5" />
            <path d="M 588 24 L 616 24 L 616 52" fill="none" stroke="#f59e0b" strokeWidth="2.5" />
            <path d="M 24 308 L 24 336 L 52 336" fill="none" stroke="#f59e0b" strokeWidth="2.5" />
            <path d="M 588 336 L 616 336 L 616 308" fill="none" stroke="#f59e0b" strokeWidth="2.5" />

            {/* ₹10 Coin 27mm reference ring */}
            <circle
              cx="485"
              cy="192"
              r="54"
              fill="rgba(245, 158, 11, 0.08)"
              stroke="#f59e0b"
              strokeWidth="2"
              strokeDasharray="6 4"
            />
            <line x1="431" y1="192" x2="539" y2="192" stroke="#f59e0b" strokeWidth="1" strokeDasharray="3 3" />
            <rect x="424" y="254" width="122" height="22" rx="4" fill="rgba(2, 6, 23, 0.88)" stroke="#f59e0b" strokeWidth="1" />
            <text
              x="485"
              y="269"
              textAnchor="middle"
              fill="#fbbf24"
              fontSize="11"
              fontFamily="monospace"
              fontWeight="700"
            >
              ₹10 COIN • 27mm Ø
            </text>
          </svg>
        )}

        {photoUrl && (
          <>
            <div className="absolute left-2.5 top-2.5 inline-flex items-center gap-1 rounded-md border border-emerald-500/40 bg-slate-950/90 px-2 py-1 font-mono text-[10px] font-semibold text-emerald-300">
              <CheckCircle2 className="h-3 w-3" />
              IMAGE READY
            </div>
            {onClearPhoto && (
              <button
                type="button"
                onClick={onClearPhoto}
                className="absolute right-2.5 top-2.5 inline-flex items-center gap-1 rounded-md border border-slate-700 bg-slate-950/90 px-2 py-1 text-[10px] font-semibold text-slate-300 hover:border-rose-400 hover:text-rose-300 cursor-pointer"
              >
                <X className="h-3 w-3" />
                Clear
              </button>
            )}
          </>
        )}
      </div>

      <div className="mt-3 flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-2">
          <input
            ref={inputRef}
            type="file"
            accept="image/*"
            capture="environment"
            onChange={(e) => void handleFileChange(e)}
            className="hidden"
          />
          <button
            type="button"
            disabled={uploading}
            onClick={() => inputRef.current?.click()}
            className="inline-flex items-center gap-2 rounded-lg bg-amber-500 px-3.5 py-2 text-xs font-bold text-slate-950 transition hover:bg-amber-400 cursor-pointer disabled:opacity-50"
          >
            <Camera className="h-4 w-4" />
            <span>{uploading ? "Uploading..." : "Capture / Upload Photo"}</span>
            <Upload className="h-3.5 w-3.5" />
          </button>
        </div>

        <button
          type="button"
          onClick={() => onToggleCoinScale(!coinScaleUsed)}
          className={`inline-flex items-center gap-1.5 rounded-lg border px-3 py-2 text-xs font-semibold transition cursor-pointer ${
            coinScaleUsed
              ? "border-amber-400/60 bg-amber-500/15 text-amber-300"
              : "border-slate-700 bg-slate-950 text-slate-400 hover:text-slate-200"
          }`}
        >
          <Coins className="h-3.5 w-3.5" />
          <span>₹10 Coin Guide (27mm): {coinScaleUsed ? "ON" : "OFF"}</span>
        </button>
      </div>

      {errorMsg && (
        <p className="mt-2 text-xs text-rose-400" role="alert">
          {errorMsg}
        </p>
      )}
    </div>
  );
}
