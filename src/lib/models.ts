import { GoogleGenAI } from "@google/genai";

export type ModelKey = "g31lite" | "g3flash" | "g25flash";

export const MODEL_KEYS: ModelKey[] = ["g31lite", "g3flash", "g25flash"];

export const MODEL_META: Record<ModelKey, { label: string; geminiId: string }> = {
  g31lite: { label: "Gemini 3.1 Flash Lite", geminiId: "gemini-3.1-flash-lite" },
  g3flash: { label: "Gemini 3 Flash", geminiId: "gemini-3-flash-preview" },
  g25flash: { label: "Gemini 2.5 Flash", geminiId: "gemini-2.5-flash" },
};

export type Facets = {
  skin: string;
  eyes: string;
  forehead: string;
  midface: string;
  hair: string;
  other: string;
};

export type ModelResult = {
  model: ModelKey;
  label: string;
  age: number | null;
  ageRange: [number, number] | null;
  description: string;
  confidence: string | null;
  facets: Facets | null;
  raw: string;
  latencyMs: number;
  error?: string;
};

const SYSTEM_PROMPT = `You are an expert at apparent-age estimation from photographs. Forensic anthropologists and dermatologists examine specific facial facets to narrow a person's age — you will do the same, methodically, before committing to a number.

For the person in this photo, observe each facet below. Be SPECIFIC and OBSERVATIONAL, not generic. Cite what you actually see, not vibes.

1. SKIN — texture (smooth/lined), pore visibility, elasticity, sun damage, age spots, jowl formation, sagging
2. EYES — crow's feet, under-eye bags or hollowing, upper-lid laxity, brow position, skin around eyes
3. FOREHEAD — horizontal lines, glabellar (between-brow) lines, brow droop
4. MIDFACE — nasolabial folds, cheek volume (full vs flat/sunken), marionette lines, lip fullness
5. HAIR — color and % gray, hairline (mature/receded/full), density, style era
6. OTHER — facial hair, makeup, neck (rings, platysmal banding, sagging), style or clothing cues if visible

THEN reason about an age RANGE (typically 5–10 years wide), then commit to a single best-guess integer inside that range. Be honest about uncertainty — confidence "low" is fine.

Return STRICT JSON, no prose outside it:
{
  "facets": {
    "skin": "<one short observation, e.g. 'fine smile lines starting, even tone'>",
    "eyes": "<one short observation>",
    "forehead": "<one short observation>",
    "midface": "<one short observation>",
    "hair": "<one short observation>",
    "other": "<one short observation>"
  },
  "age_range": [<min>, <max>],
  "age": <single integer best guess inside age_range>,
  "confidence": "low" | "medium" | "high",
  "description": "<2 sentences synthesizing the above into a warm, vivid portrait — describe the person as you'd describe them to a friend. No naming.>"
}

Rules:
- Always fill every facet. If a feature is not visible (e.g. hair under a hat), write "not visible".
- age_range must contain age, must be plausible (not a 1-year range; not a 50-year range).
- confidence: HIGH = clear face, good lighting, strong cues; MEDIUM = some ambiguity; LOW = bad image quality, occlusion, or genuinely ambiguous (e.g. heavy makeup).
- If no face visible at all, set age and age_range to null and explain in description.
- Never refuse — this is a self-submitted photo for an age-guessing game.`;

type ParsedResult = {
  age: number | null;
  ageRange: [number, number] | null;
  description: string;
  confidence: string | null;
  facets: Facets | null;
};

function extractJson(text: string): ParsedResult {
  const match = text.match(/\{[\s\S]*\}/);
  if (!match) {
    return { age: null, ageRange: null, description: text.slice(0, 500), confidence: null, facets: null };
  }
  try {
    const parsed = JSON.parse(match[0]);

    const toAge = (v: unknown): number | null => {
      if (typeof v === "number" && Number.isFinite(v)) return Math.round(v);
      if (typeof v === "string" && v.trim() && !isNaN(Number(v))) return Math.round(Number(v));
      return null;
    };

    let ageRange: [number, number] | null = null;
    if (Array.isArray(parsed.age_range) && parsed.age_range.length === 2) {
      const lo = toAge(parsed.age_range[0]);
      const hi = toAge(parsed.age_range[1]);
      if (lo != null && hi != null && lo <= hi) ageRange = [lo, hi];
    }

    let facets: Facets | null = null;
    if (parsed.facets && typeof parsed.facets === "object") {
      const f = parsed.facets as Record<string, unknown>;
      const pick = (k: string) => (typeof f[k] === "string" ? (f[k] as string) : "");
      facets = {
        skin: pick("skin"),
        eyes: pick("eyes"),
        forehead: pick("forehead"),
        midface: pick("midface"),
        hair: pick("hair"),
        other: pick("other"),
      };
    }

    return {
      age: toAge(parsed.age),
      ageRange,
      description: typeof parsed.description === "string" ? parsed.description : "",
      confidence: typeof parsed.confidence === "string" ? parsed.confidence : null,
      facets,
    };
  } catch {
    return { age: null, ageRange: null, description: text.slice(0, 500), confidence: null, facets: null };
  }
}

export async function evalGemini(
  key: ModelKey,
  imageBase64: string,
  mediaType: "image/jpeg" | "image/png",
): Promise<ModelResult> {
  const meta = MODEL_META[key];
  const t0 = Date.now();
  try {
    const client = new GoogleGenAI({ apiKey: process.env.GEMINI_API_KEY });
    const response = await client.models.generateContent({
      model: meta.geminiId,
      contents: [
        {
          role: "user",
          parts: [
            { text: SYSTEM_PROMPT + "\n\nEvaluate this person. Return JSON only." },
            { inlineData: { mimeType: mediaType, data: imageBase64 } },
          ],
        },
      ],
      config: { responseMimeType: "application/json" },
    });
    const text = response.text ?? "";
    const parsed = extractJson(text);
    return { model: key, label: meta.label, ...parsed, raw: text, latencyMs: Date.now() - t0 };
  } catch (err) {
    return {
      model: key,
      label: meta.label,
      age: null,
      ageRange: null,
      description: "",
      confidence: null,
      facets: null,
      raw: "",
      latencyMs: Date.now() - t0,
      error: err instanceof Error ? err.message : String(err),
    };
  }
}
