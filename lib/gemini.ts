import { GoogleGenAI } from "@google/genai";
import type {
  CompatibilityGroup,
  PartAnalysisResult,
  PartCategory,
} from "@/types/partpulse";

const GEMINI_TIMEOUT_MS = 8000;

interface AnalyzePartInput {
  imageBase64?: string;
  imageMimeType?: string;
  voiceNote: string;
  coinScaleUsed: boolean;
  machineTag?: string;
  sampleHint?: string;
  compatibilityGroups: CompatibilityGroup[];
}

function detectLanguage(text: string): PartAnalysisResult["detectedLanguage"] {
  const lower = text.toLowerCase();
  const hasDevanagari = /[\u0900-\u097F]/.test(text);
  const marathiHints = [
    "aahe",
    "tutla",
    "tutli",
    "band",
    "आहे",
    "तुटला",
    "तुटली",
    "बंद",
    "पट्टा",
    "बेअरिंग",
  ];
  const hindiHints = [
    "hai",
    "gaya",
    "toot",
    "ka ",
    "है",
    "गया",
    "टूट",
    "बियरिंग",
    "बेल्ट",
  ];

  const isMr = marathiHints.some((w) => lower.includes(w) || text.includes(w));
  const isHi = hindiHints.some((w) => lower.includes(w) || text.includes(w));

  if (isMr && isHi) return "mixed";
  if (isMr) return "mr";
  if (isHi) return "hi";
  if (hasDevanagari) return "mr";
  return "en";
}

function matchCatalogGroupFromText(
  text: string,
  groups: CompatibilityGroup[]
): CompatibilityGroup {
  const hay = text.toLowerCase();

  const rules: Array<{ groupId: string; keywords: string[] }> = [
    {
      groupId: "GRP-6306-2RS",
      keywords: ["6306", "30mm", "72mm", "heavy bearing"],
    },
    {
      groupId: "GRP-6205-2RS",
      keywords: [
        "6205",
        "bearing",
        "spindle",
        "ball bearing",
        "skf",
        "fag",
        "nbc",
        "बेअरिंग",
        "बियरिंग",
      ],
    },
    {
      groupId: "GRP-B52-BELT",
      keywords: [
        "b52",
        "b-52",
        "belt",
        "v-belt",
        "vbelt",
        "gates",
        "fenner",
        "pix",
        "compressor",
        "patta",
        "पट्टा",
        "बेल्ट",
      ],
    },
    {
      groupId: "GRP-PROX-M12",
      keywords: [
        "omron",
        "autonics",
        "sick",
        "e2e",
        "pr12",
        "ime12",
        "prox",
        "sensor",
        "inductive",
        "m12",
        "सेन्सर",
        "सेंसर",
      ],
    },
    {
      groupId: "GRP-SOL-DSG01",
      keywords: [
        "yuken",
        "rexroth",
        "polyhydron",
        "dsg",
        "4we6",
        "valve",
        "solenoid",
        "hydraulic valve",
        "व्हॉल्व्ह",
        "वाल्व",
      ],
    },
    {
      groupId: "GRP-SEAL-MG1",
      keywords: [
        "burgmann",
        "john crane",
        "sealmatic",
        "mg1",
        "seal",
        "chiller",
        "pump seal",
        "सील",
      ],
    },
    {
      groupId: "GRP-CONT-25A",
      keywords: [
        "schneider",
        "lc1d",
        "mnx",
        "siemens",
        "3rt2026",
        "contactor",
        "25a",
        "relay",
        "कॉन्टॅक्टर",
      ],
    },
  ];

  for (const rule of rules) {
    if (rule.keywords.some((kw) => hay.includes(kw))) {
      const found = groups.find((g) => g.groupId === rule.groupId);
      if (found) return found;
    }
  }

  return (
    groups.find((g) => g.groupId === "GRP-6205-2RS") ?? groups[0]
  );
}

function deterministicPartFallback(
  input: AnalyzePartInput,
  reason: string
): PartAnalysisResult {
  console.warn(`[PartPulse Gemini Fallback] ${reason}`);
  const combinedHint = [
    input.voiceNote,
    input.machineTag ?? "",
    input.sampleHint ?? "",
  ]
    .join(" ")
    .trim();

  const group = matchCatalogGroupFromText(
    combinedHint,
    input.compatibilityGroups
  );
  const equivalents = group.equivalentSkus.map((e) => `${e.brand} ${e.sku}`);

  return {
    partName: group.canonicalPartName,
    likelySku: equivalents[0] ?? group.groupId,
    groupId: group.groupId,
    category: group.category,
    dimensions: group.dimensions,
    equivalentSkus: equivalents,
    estimatedUnitPriceInr: group.unitPriceInr,
    estimatedHourlyDowntimeInr: group.defaultHourlyDowntimeInr,
    confidence: input.coinScaleUsed ? 0.91 : 0.84,
    coinScaleDetected: input.coinScaleUsed,
    machineContext: input.machineTag || "CNC / Production Line",
    detectedLanguage: detectLanguage(input.voiceNote),
    reasoningSummary: `Matched ${group.canonicalPartName} (${group.dimensions}) from Nagpur MIDC cross-brand compatibility index${
      input.coinScaleUsed ? " with ₹10 coin (27mm) scale calibration" : ""
    }.`,
    usedFallback: true,
  };
}

function stripJsonFences(raw: string): string {
  const trimmed = raw.trim();
  const match = trimmed.match(/^```(?:json)?\s*([\s\S]*?)\s*```$/i);
  return match ? match[1].trim() : trimmed;
}

function normalizeCategory(raw: unknown, fallback: PartCategory): PartCategory {
  const allowed: PartCategory[] = [
    "BEARING",
    "BELT",
    "SENSOR",
    "VALVE",
    "SEAL",
    "ELECTRICAL",
    "CUSTOM_DONOR",
  ];
  if (typeof raw === "string" && allowed.includes(raw as PartCategory)) {
    return raw as PartCategory;
  }
  return fallback;
}

export async function analyzePartWithGemini(
  input: AnalyzePartInput
): Promise<PartAnalysisResult> {
  const apiKey = process.env.GEMINI_API_KEY?.trim();
  if (!apiKey) {
    return deterministicPartFallback(
      input,
      "GEMINI_API_KEY is not configured; using deterministic Nagpur SKU fallback."
    );
  }

  const model = process.env.GEMINI_MODEL?.trim() || "gemini-2.5-flash";
  const catalogContext = input.compatibilityGroups.map((g) => ({
    groupId: g.groupId,
    canonicalPartName: g.canonicalPartName,
    category: g.category,
    dimensions: g.dimensions,
    unitPriceInr: g.unitPriceInr,
    defaultHourlyDowntimeInr: g.defaultHourlyDowntimeInr,
    equivalentSkus: g.equivalentSkus.map((e) => `${e.brand} ${e.sku}`),
  }));

  const prompt = [
    "You are an industrial maintenance diagnostics assistant for SME factories in Nagpur MIDC (Hingna, Butibori, MIHAN).",
    "Identify the broken spare part from the photo (which may show an Indian ₹10 coin of 27mm diameter for scale) and the technician's Marathi/Hindi/English voice note.",
    "Match to one of the compatibilityGroups below when applicable.",
    `Compatibility Catalog JSON: ${JSON.stringify(catalogContext)}`,
    `Technician Note: ${JSON.stringify(input.voiceNote || "No voice note provided")}`,
    `Machine Context: ${JSON.stringify(input.machineTag || "Industrial SME Machine")}`,
    `Coin 27mm Overlay Active: ${String(input.coinScaleUsed)}`,
    "Return ONLY valid JSON matching this exact shape:",
    JSON.stringify({
      partName: "string",
      likelySku: "string",
      groupId: "string or null",
      category: "BEARING|BELT|SENSOR|VALVE|SEAL|ELECTRICAL|CUSTOM_DONOR",
      dimensions: "string",
      equivalentSkus: ["string"],
      estimatedUnitPriceInr: 850,
      estimatedHourlyDowntimeInr: 18500,
      confidence: 0.92,
      coinScaleDetected: true,
      machineContext: "string",
      detectedLanguage: "en|hi|mr|mixed",
      reasoningSummary: "one concise sentence",
    }),
  ].join("\n");

  const contents: Array<
    string | { inlineData: { mimeType: string; data: string } }
  > = [prompt];

  if (input.imageBase64 && input.imageMimeType) {
    contents.push({
      inlineData: {
        mimeType: input.imageMimeType,
        data: input.imageBase64,
      },
    });
  }

  const controller = new AbortController();
  const timeoutHandle = setTimeout(() => {
    controller.abort();
  }, GEMINI_TIMEOUT_MS);

  try {
    const ai = new GoogleGenAI({ apiKey });
    const response = await Promise.race([
      ai.models.generateContent({
        model,
        contents,
        config: {
          abortSignal: controller.signal,
          responseMimeType: "application/json",
          temperature: 0.15,
        },
      }),
      new Promise<never>((_, reject) => {
        setTimeout(() => {
          reject(new Error(`Gemini request timed out after ${GEMINI_TIMEOUT_MS}ms`));
        }, GEMINI_TIMEOUT_MS + 50);
      }),
    ]);

    const rawText = response.text;
    if (!rawText) {
      return deterministicPartFallback(input, "Empty Gemini response text.");
    }

    const parsed = JSON.parse(stripJsonFences(rawText)) as Partial<PartAnalysisResult>;
    const matchedGroup =
      input.compatibilityGroups.find((g) => g.groupId === parsed.groupId) ??
      matchCatalogGroupFromText(
        `${parsed.likelySku ?? ""} ${parsed.partName ?? ""} ${input.voiceNote}`,
        input.compatibilityGroups
      );

    const canonicalEquivalents = matchedGroup.equivalentSkus.map(
      (e) => `${e.brand} ${e.sku}`
    );

    const mergedEquivalents = Array.from(
      new Set([
        ...(Array.isArray(parsed.equivalentSkus)
          ? parsed.equivalentSkus.filter((x): x is string => typeof x === "string")
          : []),
        ...canonicalEquivalents,
      ])
    );

    return {
      partName:
        typeof parsed.partName === "string" && parsed.partName.trim()
          ? parsed.partName.trim()
          : matchedGroup.canonicalPartName,
      likelySku:
        typeof parsed.likelySku === "string" && parsed.likelySku.trim()
          ? parsed.likelySku.trim()
          : canonicalEquivalents[0] ?? matchedGroup.groupId,
      groupId: parsed.groupId === null ? null : matchedGroup.groupId,
      category: normalizeCategory(parsed.category, matchedGroup.category),
      dimensions:
        typeof parsed.dimensions === "string" && parsed.dimensions.trim()
          ? parsed.dimensions.trim()
          : matchedGroup.dimensions,
      equivalentSkus: mergedEquivalents,
      estimatedUnitPriceInr:
        typeof parsed.estimatedUnitPriceInr === "number" &&
        Number.isFinite(parsed.estimatedUnitPriceInr) &&
        parsed.estimatedUnitPriceInr > 0
          ? Math.round(parsed.estimatedUnitPriceInr)
          : matchedGroup.unitPriceInr,
      estimatedHourlyDowntimeInr:
        typeof parsed.estimatedHourlyDowntimeInr === "number" &&
        Number.isFinite(parsed.estimatedHourlyDowntimeInr) &&
        parsed.estimatedHourlyDowntimeInr > 0
          ? Math.round(parsed.estimatedHourlyDowntimeInr)
          : matchedGroup.defaultHourlyDowntimeInr,
      confidence:
        typeof parsed.confidence === "number" &&
        parsed.confidence > 0 &&
        parsed.confidence <= 1
          ? Number(parsed.confidence.toFixed(2))
          : 0.9,
      coinScaleDetected:
        typeof parsed.coinScaleDetected === "boolean"
          ? parsed.coinScaleDetected
          : input.coinScaleUsed,
      machineContext:
        typeof parsed.machineContext === "string" && parsed.machineContext.trim()
          ? parsed.machineContext.trim()
          : input.machineTag || "CNC / Production Line",
      detectedLanguage:
        parsed.detectedLanguage === "en" ||
        parsed.detectedLanguage === "hi" ||
        parsed.detectedLanguage === "mr" ||
        parsed.detectedLanguage === "mixed"
          ? parsed.detectedLanguage
          : detectLanguage(input.voiceNote),
      reasoningSummary:
        typeof parsed.reasoningSummary === "string" && parsed.reasoningSummary.trim()
          ? parsed.reasoningSummary.trim()
          : `Identified ${matchedGroup.canonicalPartName} via Gemini (${model}).`,
      usedFallback: false,
    };
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    return deterministicPartFallback(
      input,
      `Gemini call failed (${model}): ${message}`
    );
  } finally {
    clearTimeout(timeoutHandle);
  }
}
