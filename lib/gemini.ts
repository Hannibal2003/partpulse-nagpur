import { GoogleGenAI } from "@google/genai";
import { resolveCompatibilityGroup } from "@/lib/matcher";
import type {
  CandidateShadowItem,
  CompatibilityGroup,
  PartAnalysisResult,
  PartCategory,
} from "@/types/partpulse";

const GEMINI_TIMEOUT_MS = 8000;
const DEFAULT_GEMINI_MODEL = "gemini-3.5-flash-lite";

type GeminiContentPart =
  | { text: string }
  | { inlineData: { mimeType: string; data: string } };

function getConfiguredGeminiModel(): string {
  return process.env.GEMINI_MODEL?.trim() || DEFAULT_GEMINI_MODEL;
}

function isRetryableModelError(err: unknown): boolean {
  const errObj = err as { status?: number; message?: string };
  const msg = (errObj?.message ?? String(err)).toLowerCase();
  return (
    errObj?.status === 404 ||
    errObj?.status === 503 ||
    msg.includes('"code":404') ||
    msg.includes('"code":503') ||
    msg.includes("no longer available") ||
    msg.includes("not_found") ||
    msg.includes("unavailable") ||
    msg.includes("high demand")
  );
}

async function generateGeminiJsonWithTimeout(params: {
  apiKey: string;
  parts: GeminiContentPart[];
  temperature: number;
}): Promise<{ rawText: string; modelUsed: string }> {
  const preferredModel = getConfiguredGeminiModel();
  const modelChain = Array.from(
    new Set([preferredModel, DEFAULT_GEMINI_MODEL, "gemini-flash-lite-latest"])
  );
  const ai = new GoogleGenAI({ apiKey: params.apiKey });
  const deadlineMs = Date.now() + GEMINI_TIMEOUT_MS;

  const invokeModel = async (model: string): Promise<string> => {
    const remainingMs = Math.max(500, deadlineMs - Date.now());
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), remainingMs);
    try {
      const response = await Promise.race([
        ai.models.generateContent({
          model,
          contents: params.parts,
          config: {
            abortSignal: controller.signal,
            responseMimeType: "application/json",
            temperature: params.temperature,
          },
        }),
        new Promise<never>((_, reject) => {
          setTimeout(() => {
            reject(new Error(`Gemini request timed out after ${GEMINI_TIMEOUT_MS}ms`));
          }, remainingMs + 50);
        }),
      ]);
      const text = response.text?.trim() ?? "";
      if (!text) {
        throw new Error(`Empty response text from Gemini model ${model}`);
      }
      return text;
    } finally {
      clearTimeout(timer);
    }
  };

  let lastError: unknown;
  for (let i = 0; i < modelChain.length; i++) {
    const model = modelChain[i];
    if (i > 0 && deadlineMs - Date.now() < 900) {
      break;
    }
    try {
      const rawText = await invokeModel(model);
      return { rawText, modelUsed: model };
    } catch (err) {
      lastError = err;
      const hasNext = i < modelChain.length - 1;
      if (hasNext && isRetryableModelError(err)) {
        console.warn(
          `[PartPulse Gemini] Model "${model}" unavailable (404/503); trying "${modelChain[i + 1]}".`
        );
        continue;
      }
      throw err;
    }
  }
  throw lastError;
}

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

interface PartFallbackMatch {
  partName: string;
  likelySku: string;
  groupId: string | null;
  category: PartCategory;
  dimensions: string;
  equivalentSkus: string[];
  unitPriceInr: number;
  hourlyDowntimeInr: number;
}

function findGroupById(
  groups: CompatibilityGroup[],
  groupId: string
): CompatibilityGroup | undefined {
  return groups.find((g) => g.groupId === groupId);
}

function groupToFallbackMatch(group: CompatibilityGroup): PartFallbackMatch {
  const equivalents = group.equivalentSkus.map((e) => `${e.brand} ${e.sku}`);
  return {
    partName: group.canonicalPartName,
    likelySku: equivalents[0] ?? group.groupId,
    groupId: group.groupId,
    category: group.category,
    dimensions: group.dimensions,
    equivalentSkus: equivalents,
    unitPriceInr: group.unitPriceInr,
    hourlyDowntimeInr: group.defaultHourlyDowntimeInr,
  };
}

function tryMatchExplicitKeywords(
  text: string,
  groups: CompatibilityGroup[]
): PartFallbackMatch | null {
  const hay = text.toLowerCase();
  if (!hay.trim()) return null;

  // 1. Sensor keywords FIRST
  const sensorKeywords = [
    "omron",
    "e2e",
    "x5me1",
    "autonics",
    "pr12",
    "sick",
    "ime12",
    "m12",
    "prox",
    "sensor",
    "inductive",
    "सेन्सर",
    "सेंसर",
  ];
  if (sensorKeywords.some((kw) => hay.includes(kw))) {
    const grp = findGroupById(groups, "GRP-PROX-M12");
    if (grp) return groupToFallbackMatch(grp);
  }

  // 2. Belt keywords
  const beltKeywords = [
    "gates",
    "fenner",
    "pix",
    "b52",
    "b-52",
    "v-belt",
    "vbelt",
    "belt",
    "patta",
    "पट्टा",
    "बेल्ट",
  ];
  if (beltKeywords.some((kw) => hay.includes(kw))) {
    const grp = findGroupById(groups, "GRP-B52-BELT");
    if (grp) return groupToFallbackMatch(grp);
  }

  // 3. Valve keywords -> groupId: null (0-match Tourniquet test)
  const valveKeywords = [
    "yuken",
    "hydraulic valve",
    "valve",
    "rexroth",
    "polyhydron",
    "dsg",
    "4we6",
    "solenoid",
    "व्हॉल्व्ह",
    "वाल्व",
  ];
  if (valveKeywords.some((kw) => hay.includes(kw))) {
    return {
      partName: hay.includes("yuken")
        ? "Yuken Hydraulic Solenoid Valve"
        : "Hydraulic Solenoid Directional Valve",
      likelySku: hay.includes("dsg")
        ? "Yuken DSG-01-3C2"
        : hay.includes("4we6")
        ? "Rexroth 4WE6E"
        : "Yuken Hydraulic Valve",
      groupId: null,
      category: "VALVE",
      dimensions: "CETOP 03 / NG6 Subplate, 24V DC Coil",
      equivalentSkus: [],
      unitPriceInr: 4200,
      hourlyDowntimeInr: 28000,
    };
  }

  // 4. Seal keywords
  const sealKeywords = [
    "burgmann",
    "john crane",
    "sealmatic",
    "mg1",
    "pump seal",
    "seal",
    "सील",
  ];
  if (sealKeywords.some((kw) => hay.includes(kw))) {
    const grp = findGroupById(groups, "GRP-SEAL-MG1");
    if (grp) return groupToFallbackMatch(grp);
  }

  // 5. Electrical / Contactor keywords
  const electricalKeywords = [
    "schneider",
    "lc1d",
    "mnx",
    "siemens",
    "3rt2026",
    "contactor",
    "25a",
    "relay",
    "कॉन्टॅक्टर",
  ];
  if (electricalKeywords.some((kw) => hay.includes(kw))) {
    const grp = findGroupById(groups, "GRP-CONT-25A");
    if (grp) return groupToFallbackMatch(grp);
  }

  // 6. Bearing 6306
  const bearing6306Keywords = ["6306", "30mm", "72mm", "heavy bearing"];
  if (bearing6306Keywords.some((kw) => hay.includes(kw))) {
    const grp = findGroupById(groups, "GRP-6306-2RS");
    if (grp) return groupToFallbackMatch(grp);
  }

  // 7. Bearing 6205
  const bearing6205Keywords = [
    "6205",
    "skf",
    "fag",
    "nbc",
    "ball bearing",
    "bearing",
    "spindle",
    "बेअरिंग",
    "बियरिंग",
  ];
  if (bearing6205Keywords.some((kw) => hay.includes(kw))) {
    const grp = findGroupById(groups, "GRP-6205-2RS");
    if (grp) return groupToFallbackMatch(grp);
  }

  return null;
}

function matchCatalogGroupFromText(
  text: string,
  groups: CompatibilityGroup[]
): CompatibilityGroup {
  const explicit = tryMatchExplicitKeywords(text, groups);
  if (explicit?.groupId) {
    const found = findGroupById(groups, explicit.groupId);
    if (found) return found;
  }
  if (explicit?.category === "VALVE") {
    const valveGrp = findGroupById(groups, "GRP-SOL-DSG01");
    if (valveGrp) return valveGrp;
  }
  return findGroupById(groups, "GRP-6205-2RS") ?? groups[0];
}

function deterministicPartFallback(
  input: AnalyzePartInput,
  reason: string,
  model: string
): PartAnalysisResult {
  console.warn("[PartPulse Gemini Fallback]", {
    reason,
    model,
    hasApiKey: Boolean(process.env.GEMINI_API_KEY?.trim()),
    hasImage: Boolean(input.imageBase64 && input.imageMimeType),
    voiceNotePreview: input.voiceNote.slice(0, 80),
  });

  // Step 1: Match explicit part/SKU keywords in the technician's note FIRST
  let matched = tryMatchExplicitKeywords(
    input.voiceNote,
    input.compatibilityGroups
  );

  // Step 2: Only if note text had no explicit part keyword, check sampleHint then machineTag
  if (!matched && input.sampleHint) {
    matched = tryMatchExplicitKeywords(
      input.sampleHint,
      input.compatibilityGroups
    );
  }
  if (!matched && input.machineTag) {
    const machineLower = input.machineTag.toLowerCase();
    if (machineLower.includes("compressor")) {
      const grp = findGroupById(input.compatibilityGroups, "GRP-B52-BELT");
      if (grp) matched = groupToFallbackMatch(grp);
    } else if (machineLower.includes("hydraulic")) {
      matched = tryMatchExplicitKeywords("valve", input.compatibilityGroups);
    } else if (machineLower.includes("injection")) {
      const grp = findGroupById(input.compatibilityGroups, "GRP-PROX-M12");
      if (grp) matched = groupToFallbackMatch(grp);
    }
  }

  // Step 3: Default fallback to 6205-2RS only when nothing matched
  if (!matched) {
    const fallbackGroup =
      findGroupById(input.compatibilityGroups, "GRP-6205-2RS") ??
      input.compatibilityGroups[0];
    matched = groupToFallbackMatch(fallbackGroup);
  }

  return {
    partName: matched.partName,
    likelySku: matched.likelySku,
    groupId: matched.groupId,
    category: matched.category,
    dimensions: matched.dimensions,
    equivalentSkus: matched.equivalentSkus,
    estimatedUnitPriceInr: matched.unitPriceInr,
    estimatedHourlyDowntimeInr: matched.hourlyDowntimeInr,
    confidence: input.coinScaleUsed ? 0.91 : 0.84,
    coinScaleDetected: input.coinScaleUsed,
    machineContext: input.machineTag || "Industrial SME Machine",
    detectedLanguage: detectLanguage(input.voiceNote),
    reasoningSummary: `Matched ${matched.partName} (${matched.dimensions}) from Nagpur MIDC cross-brand compatibility index${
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
  const model = getConfiguredGeminiModel();
  if (!apiKey) {
    return deterministicPartFallback(
      input,
      "GEMINI_API_KEY is missing in environment.",
      model
    );
  }

  const catalogContext = input.compatibilityGroups.map((g) => ({
    groupId: g.groupId,
    canonicalPartName: g.canonicalPartName,
    category: g.category,
    dimensions: g.dimensions,
    unitPriceInr: g.unitPriceInr,
    defaultHourlyDowntimeInr: g.defaultHourlyDowntimeInr,
    equivalentSkus: g.equivalentSkus.map((e) => `${e.brand} ${e.sku}`),
  }));

  const hasImage = Boolean(input.imageBase64 && input.imageMimeType);
  const prompt = [
    "You are an industrial maintenance diagnostics assistant for SME factories in Nagpur MIDC (Hingna, Butibori, MIHAN).",
    hasImage
      ? "Identify the broken spare part from the attached photo (which may show an Indian ₹10 coin of 27mm diameter for scale) and the technician's Marathi/Hindi/English voice note."
      : "Identify the broken spare part from the technician's Marathi/Hindi/English note (no photo was attached; rely primarily on the explicit SKU/part words in the technician note).",
    "Match groupId to one of the compatibilityGroups below ONLY when the technician explicitly names an equivalent SKU or exact catalog match (such as 6205, 6306, B52, Omron E2E-X5ME1, Autonics PR12-4DN, Yuken DSG-01-3C2, Burgmann MG1-25, Schneider LC1D25). If the note only describes a generic/uncatalogued item (for example 'Yuken valve' without DSG-01-3C2), set groupId to null and equivalentSkus to [].",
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

  const parts: GeminiContentPart[] = [{ text: prompt }];
  if (input.imageBase64 && input.imageMimeType) {
    parts.push({
      inlineData: {
        mimeType: input.imageMimeType,
        data: input.imageBase64,
      },
    });
  }

  try {
    const { rawText, modelUsed } = await generateGeminiJsonWithTimeout({
      apiKey,
      parts,
      temperature: 0.15,
    });

    let parsed: Partial<PartAnalysisResult>;
    try {
      parsed = JSON.parse(stripJsonFences(rawText)) as Partial<PartAnalysisResult>;
    } catch (parseErr) {
      return deterministicPartFallback(
        input,
        `Invalid JSON from Gemini: ${
          parseErr instanceof Error ? parseErr.message : String(parseErr)
        }`,
        modelUsed
      );
    }

    const explicitNullGroup = parsed.groupId === null;
    const matchedGroup = explicitNullGroup
      ? null
      : input.compatibilityGroups.find((g) => g.groupId === parsed.groupId) ??
        (() => {
          const hintMatch = tryMatchExplicitKeywords(
            `${parsed.likelySku ?? ""} ${parsed.partName ?? ""} ${input.voiceNote}`,
            input.compatibilityGroups
          );
          if (hintMatch?.groupId) {
            return findGroupById(input.compatibilityGroups, hintMatch.groupId) ?? null;
          }
          return null;
        })();

    const canonicalEquivalents = matchedGroup
      ? matchedGroup.equivalentSkus.map((e) => `${e.brand} ${e.sku}`)
      : [];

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
          : matchedGroup?.canonicalPartName ?? "Industrial Spare Part",
      likelySku:
        typeof parsed.likelySku === "string" && parsed.likelySku.trim()
          ? parsed.likelySku.trim()
          : canonicalEquivalents[0] ?? "CUSTOM-SPARE",
      groupId: explicitNullGroup ? null : matchedGroup?.groupId ?? null,
      category: normalizeCategory(
        parsed.category,
        matchedGroup?.category ?? "CUSTOM_DONOR"
      ),
      dimensions:
        typeof parsed.dimensions === "string" && parsed.dimensions.trim()
          ? parsed.dimensions.trim()
          : matchedGroup?.dimensions ?? "Standard Industrial Fitment",
      equivalentSkus: mergedEquivalents,
      estimatedUnitPriceInr:
        typeof parsed.estimatedUnitPriceInr === "number" &&
        Number.isFinite(parsed.estimatedUnitPriceInr) &&
        parsed.estimatedUnitPriceInr > 0
          ? Math.round(parsed.estimatedUnitPriceInr)
          : matchedGroup?.unitPriceInr ?? 1500,
      estimatedHourlyDowntimeInr:
        typeof parsed.estimatedHourlyDowntimeInr === "number" &&
        Number.isFinite(parsed.estimatedHourlyDowntimeInr) &&
        parsed.estimatedHourlyDowntimeInr > 0
          ? Math.round(parsed.estimatedHourlyDowntimeInr)
          : matchedGroup?.defaultHourlyDowntimeInr ?? 18500,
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
          : input.machineTag || "Industrial SME Machine",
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
          : `Identified ${
              matchedGroup?.canonicalPartName ?? parsed.partName ?? "part"
            } via Gemini (${modelUsed}).`,
      usedFallback: false,
    };
  } catch (error) {
    const errObj = error as { message?: string; status?: number; code?: string };
    const details = [
      errObj?.status ? `HTTP ${errObj.status}` : "",
      errObj?.code ? `code=${errObj.code}` : "",
      error instanceof Error ? error.message : String(error),
    ]
      .filter(Boolean)
      .join(" | ");
    return deterministicPartFallback(
      input,
      `Gemini API error for model ${model}: ${details}`,
      model
    );
  }
}

export interface IngestRegisterInput {
  imageBase64?: string;
  imageMimeType?: string;
  rawText?: string;
  sampleHint?: string;
  compatibilityGroups: CompatibilityGroup[];
}

function parseQuantityFromLine(line: string): number {
  const match =
    line.match(/(?:qty|x|[-:])\s*(\d{1,3})\b/i) ??
    line.match(/\b(\d{1,3})\s*(?:pcs|nos|pc|nos\.|units?)\b/i);
  if (!match) return 1;
  const parsed = Number.parseInt(match[1], 10);
  return Number.isFinite(parsed) && parsed > 0 ? parsed : 1;
}

function inferSkuFromLine(
  line: string,
  matchedGroup: CompatibilityGroup | null
): string {
  if (matchedGroup) {
    const lower = line.toLowerCase();
    for (const eq of matchedGroup.equivalentSkus) {
      if (
        lower.includes(eq.brand.toLowerCase()) ||
        lower.includes(eq.sku.toLowerCase())
      ) {
        return `${eq.brand} ${eq.sku}`;
      }
    }
    return `${matchedGroup.equivalentSkus[0].brand} ${matchedGroup.equivalentSkus[0].sku}`;
  }
  const cleaned = line.replace(/(?:qty|x|[-:])\s*\d+.*$/i, "").trim();
  return cleaned.slice(0, 32) || "MISC-SPARE-01";
}

function deterministicShadowRegisterFallback(
  input: IngestRegisterInput,
  reason: string
): { extractedItems: CandidateShadowItem[]; usedFallback: boolean } {
  console.warn(`[PartPulse Shadow Register Fallback] ${reason}`);

  const rawText = input.rawText?.trim();
  if (rawText) {
    const lines = rawText
      .split(/\r?\n|;/)
      .map((l) => l.trim())
      .filter((l) => l.length >= 3 && !/^sku\s*[,|]/i.test(l));

    if (lines.length > 0) {
      const items: CandidateShadowItem[] = lines.slice(0, 12).map((line) => {
        const lower = line.toLowerCase();
        const hasCatalogHit = [
          "6205",
          "6306",
          "b52",
          "gates",
          "fenner",
          "pix",
          "omron",
          "autonics",
          "sick",
          "e2e",
          "pr12",
          "yuken",
          "rexroth",
          "dsg",
          "4we6",
          "burgmann",
          "mg1",
          "seal",
          "schneider",
          "lc1d",
          "mnx",
          "siemens",
          "bearing",
          "belt",
          "sensor",
          "valve",
          "contactor",
        ].some((kw) => lower.includes(kw));

        const matchedGroup = hasCatalogHit
          ? matchCatalogGroupFromText(line, input.compatibilityGroups)
          : null;

        const sku = inferSkuFromLine(line, matchedGroup);
        return {
          sku,
          partName:
            matchedGroup?.canonicalPartName ??
            line.replace(/(?:qty|x|[-:])\s*\d+.*$/i, "").trim(),
          category: matchedGroup?.category ?? "CUSTOM_DONOR",
          qty: parseQuantityFromLine(line),
          groupId: matchedGroup?.groupId ?? null,
          confidence: matchedGroup ? 0.91 : 0.78,
          rawLine: line,
        };
      });
      return { extractedItems: items, usedFallback: true };
    }
  }

  const defaultItems: CandidateShadowItem[] = [
    {
      sku: "Autonics PR12-4DN",
      partName: "M12 Inductive Proximity Sensor (NPN NO)",
      category: "SENSOR",
      qty: 3,
      groupId: "GRP-PROX-M12",
      confidence: 0.93,
      rawLine: "Autonics PR12-4DN sensor - 3 pcs (CNC Rack)",
    },
    {
      sku: "NBC 6205-2RS",
      partName: "Deep Groove Ball Bearing 6205-2RS",
      category: "BEARING",
      qty: 4,
      groupId: "GRP-6205-2RS",
      confidence: 0.91,
      rawLine: "NBC 6205-2RS bearing - 4 nos (Bin R2)",
    },
    {
      sku: "Fenner B52",
      partName: "Heavy-Duty V-Belt B52",
      category: "BELT",
      qty: 2,
      groupId: "GRP-B52-BELT",
      confidence: 0.89,
      rawLine: "Fenner B52 V-belt - 2 pcs (Press Side)",
    },
    {
      sku: "Burgmann MG1-25",
      partName: "Mechanical Pump Shaft Seal 25mm",
      category: "SEAL",
      qty: 1,
      groupId: "GRP-SEAL-MG1",
      confidence: 0.86,
      rawLine: "Burgmann MG1-25 shaft seal - 1 pc",
    },
  ];

  return { extractedItems: defaultItems, usedFallback: true };
}

export async function extractShadowRegisterWithGemini(
  input: IngestRegisterInput
): Promise<{ extractedItems: CandidateShadowItem[]; usedFallback: boolean }> {
  const apiKey = process.env.GEMINI_API_KEY?.trim();
  if (!apiKey) {
    return deterministicShadowRegisterFallback(
      input,
      "GEMINI_API_KEY is not configured; using deterministic Shadow Register fallback."
    );
  }

  const model = getConfiguredGeminiModel();
  const catalogContext = input.compatibilityGroups.map((g) => ({
    groupId: g.groupId,
    canonicalPartName: g.canonicalPartName,
    category: g.category,
    equivalentSkus: g.equivalentSkus.map((e) => `${e.brand} ${e.sku}`),
  }));

  const prompt = [
    "You are an OCR & industrial inventory parser for SME factories in Nagpur MIDC.",
    "Extract every spare-part line item from the handwritten stock register photo and/or raw register text.",
    "Normalize brand + SKU names cleanly and match groupId against the compatibilityGroups when applicable.",
    `Compatibility Catalog JSON: ${JSON.stringify(catalogContext)}`,
    `Raw Register Text (optional): ${JSON.stringify(input.rawText || "")}`,
    "Return ONLY valid JSON matching this exact shape:",
    JSON.stringify({
      items: [
        {
          sku: "Autonics PR12-4DN",
          partName: "M12 Inductive Proximity Sensor (NPN NO)",
          qty: 3,
          category: "SENSOR",
          groupId: "GRP-PROX-M12",
          confidence: 0.92,
          rawLine: "Autonics PR12-4DN - 3 pcs",
        },
      ],
    }),
  ].join("\n");

  const parts: GeminiContentPart[] = [{ text: prompt }];
  if (input.imageBase64 && input.imageMimeType) {
    parts.push({
      inlineData: {
        mimeType: input.imageMimeType,
        data: input.imageBase64,
      },
    });
  }

  try {
    const { rawText: rawOutput } = await generateGeminiJsonWithTimeout({
      apiKey,
      parts,
      temperature: 0.1,
    });

    const parsed = JSON.parse(stripJsonFences(rawOutput)) as {
      items?: Array<Partial<CandidateShadowItem>>;
    };
    const rawItems = Array.isArray(parsed.items) ? parsed.items : [];
    if (rawItems.length === 0) {
      return deterministicShadowRegisterFallback(
        input,
        "Gemini returned zero extracted register rows."
      );
    }

    const extractedItems: CandidateShadowItem[] = rawItems
      .filter((row) => typeof row.sku === "string" && row.sku.trim().length > 0)
      .map((row) => {
        const sku = String(row.sku).trim();
        const partName =
          typeof row.partName === "string" && row.partName.trim()
            ? row.partName.trim()
            : sku;
        const resolvedGroup = resolveCompatibilityGroup(
          input.compatibilityGroups,
          {
            groupId: typeof row.groupId === "string" ? row.groupId : null,
            likelySku: sku,
            equivalentSkus: [sku, partName],
          }
        );

        return {
          sku,
          partName: resolvedGroup?.canonicalPartName ?? partName,
          qty:
            typeof row.qty === "number" && Number.isFinite(row.qty) && row.qty > 0
              ? Math.round(row.qty)
              : 1,
          category: normalizeCategory(
            row.category,
            resolvedGroup?.category ?? "CUSTOM_DONOR"
          ),
          groupId: resolvedGroup?.groupId ?? null,
          confidence:
            typeof row.confidence === "number" &&
            row.confidence > 0 &&
            row.confidence <= 1
              ? Number(row.confidence.toFixed(2))
              : 0.88,
          rawLine:
            typeof row.rawLine === "string" && row.rawLine.trim()
              ? row.rawLine.trim()
              : `${sku} — Qty ${row.qty ?? 1}`,
        };
      });

    if (extractedItems.length === 0) {
      return deterministicShadowRegisterFallback(
        input,
        "No valid SKU rows after normalization."
      );
    }

    return { extractedItems, usedFallback: false };
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    return deterministicShadowRegisterFallback(
      input,
      `Gemini register extraction failed (${model}): ${message}`
    );
  }
}
