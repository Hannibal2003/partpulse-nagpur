"use client";

import React, { useEffect, useRef, useState } from "react";
import { Languages, Mic, MicOff } from "lucide-react";

interface VoiceNoteInputProps {
  value: string;
  onChange: (value: string) => void;
  onSelectPreset?: (preset: { text: string; isBearing: boolean }) => void;
}

type SpeechLang = "mr-IN" | "hi-IN" | "en-IN";

interface BrowserSpeechRecognition {
  lang: string;
  continuous: boolean;
  interimResults: boolean;
  onresult: ((ev: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void) | null;
  onerror: ((ev: { error?: string }) => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
}

const QUICK_CHIPS: Array<{
  label: string;
  lang: string;
  text: string;
  isBearing: boolean;
}> = [
  {
    label: "MR: CNC 6205 Bearing",
    lang: "Marathi",
    text: "CNC spindle bearing 6205 tutla aahe, machine band aahe",
    isBearing: true,
  },
  {
    label: "HI: Compressor Gates B52 Belt",
    lang: "Hindi",
    text: "50HP compressor ka Gates B52 V-belt toot gaya hai",
    isBearing: false,
  },
  {
    label: "EN: Omron M12 Prox Sensor",
    lang: "English",
    text: "Omron E2E-X5ME1 proximity sensor failed on CNC turret",
    isBearing: false,
  },
  {
    label: "0-Match Test: Yuken Valve",
    lang: "Tourniquet",
    text: "Yuken DSG-01-3C2 hydraulic solenoid valve jammed on press",
    isBearing: false,
  },
];

export function VoiceNoteInput({
  value,
  onChange,
  onSelectPreset,
}: VoiceNoteInputProps) {
  const [lang, setLang] = useState<SpeechLang>("mr-IN");
  const [listening, setListening] = useState(false);
  const [speechNotice, setSpeechNotice] = useState<string | null>(null);
  const recognitionRef = useRef<BrowserSpeechRecognition | null>(null);

  useEffect(() => {
    return () => {
      recognitionRef.current?.stop();
    };
  }, []);

  const toggleRecording = () => {
    if (listening) {
      recognitionRef.current?.stop();
      setListening(false);
      return;
    }

    const w = window as unknown as {
      SpeechRecognition?: new () => BrowserSpeechRecognition;
      webkitSpeechRecognition?: new () => BrowserSpeechRecognition;
    };
    const SpeechCtor = w.SpeechRecognition ?? w.webkitSpeechRecognition;

    if (!SpeechCtor) {
      setSpeechNotice(
        "Voice mic requires Chrome/Edge over HTTPS or localhost — type or tap a quick Marathi/Hindi/English chip below."
      );
      return;
    }

    try {
      const rec = new SpeechCtor();
      rec.lang = lang;
      rec.continuous = false;
      rec.interimResults = false;

      rec.onresult = (event) => {
        const chunks: string[] = [];
        for (let i = 0; i < event.results.length; i++) {
          const item = event.results[i]?.[0]?.transcript;
          if (item) chunks.push(item);
        }
        const transcript = chunks.join(" ").trim();
        if (transcript) {
          onChange(value ? `${value} ${transcript}` : transcript);
        }
      };

      rec.onerror = (ev) => {
        setListening(false);
        if (ev.error === "not-allowed" || ev.error === "service-not-allowed") {
          setSpeechNotice(
            "Mic permission blocked on HTTP LAN origin — use the text field or quick chips below."
          );
        } else {
          setSpeechNotice(
            "Could not capture audio clearly — edit the text note directly below."
          );
        }
      };

      rec.onend = () => {
        setListening(false);
      };

      recognitionRef.current = rec;
      setSpeechNotice(null);
      setListening(true);
      rec.start();
    } catch {
      setListening(false);
      setSpeechNotice("Voice input unavailable here; text fallback ready.");
    }
  };

  return (
    <div className="rounded-xl border border-slate-800 bg-slate-900/90 p-4">
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <div>
          <h2 className="text-sm font-bold uppercase tracking-wider text-slate-100">
            2. Technician Voice / Text Note
          </h2>
          <p className="text-xs text-slate-400">
            Speak or type in Marathi, Hindi, or English
          </p>
        </div>

        <div className="flex items-center gap-1.5">
          <Languages className="h-3.5 w-3.5 text-slate-400" />
          <select
            aria-label="Voice recognition language"
            value={lang}
            onChange={(e) => setLang(e.target.value as SpeechLang)}
            className="rounded border border-slate-700 bg-slate-950 px-2 py-1 text-xs text-slate-200 focus:border-amber-400 focus:outline-none"
          >
            <option value="mr-IN">मराठी (mr-IN)</option>
            <option value="hi-IN">हिन्दी (hi-IN)</option>
            <option value="en-IN">English (en-IN)</option>
          </select>
        </div>
      </div>

      <div className="flex flex-col gap-2.5">
        <textarea
          rows={3}
          value={value}
          onChange={(e) => onChange(e.target.value)}
          placeholder="e.g. CNC spindle bearing 6205 tutla aahe / 50HP compressor V-belt B52 toot gaya hai..."
          className="w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-slate-100 placeholder:text-slate-500 focus:border-amber-400 focus:outline-none"
        />

        <div className="flex flex-wrap items-center justify-between gap-2">
          <button
            type="button"
            onClick={toggleRecording}
            className={`inline-flex items-center gap-2 rounded-lg border px-3.5 py-2 text-xs font-bold transition cursor-pointer ${
              listening
                ? "border-rose-400 bg-rose-500/20 text-rose-300 animate-pulse"
                : "border-slate-700 bg-slate-950 text-slate-200 hover:border-amber-400"
            }`}
          >
            {listening ? (
              <>
                <MicOff className="h-4 w-4 text-rose-400" />
                <span>Stop Listening...</span>
              </>
            ) : (
              <>
                <Mic className="h-4 w-4 text-amber-400" />
                <span>Record Voice Note ({lang})</span>
              </>
            )}
          </button>

          {value && (
            <button
              type="button"
              onClick={() => onChange("")}
              className="text-xs text-slate-400 hover:text-slate-200 cursor-pointer"
            >
              Clear note
            </button>
          )}
        </div>

        {speechNotice && (
          <p className="rounded border border-amber-500/30 bg-amber-500/10 px-2.5 py-1.5 text-[11px] text-amber-300">
            {speechNotice}
          </p>
        )}

        <div className="pt-1">
          <p className="mb-1.5 text-[11px] font-semibold uppercase tracking-wider text-slate-400">
            Quick Stage Presets
          </p>
          <div className="flex flex-wrap gap-1.5">
            {QUICK_CHIPS.map((chip) => (
              <button
                key={chip.label}
                type="button"
                onClick={() => {
                  if (onSelectPreset) {
                    onSelectPreset({ text: chip.text, isBearing: chip.isBearing });
                  } else {
                    onChange(chip.text);
                  }
                }}
                className="rounded-md border border-slate-700 bg-slate-950 px-2.5 py-1 text-[11px] font-medium text-slate-300 transition hover:border-amber-400 hover:text-amber-300 cursor-pointer"
              >
                {chip.label}
              </button>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
