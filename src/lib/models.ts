import { GoogleGenAI } from "@google/genai";

export type ModelKey = "g31lite" | "g3flash" | "g25flash";

export const MODEL_KEYS: ModelKey[] = ["g31lite", "g3flash", "g25flash"];

export const MODEL_META: Record<ModelKey, { label: string; geminiId: string }> = {
  g31lite: { label: "Gemini 3.1 Flash Lite", geminiId: "gemini-3.1-flash-lite" },
  g3flash: { label: "Gemini 3 Flash", geminiId: "gemini-3-flash-preview" },
  g25flash: { label: "Gemini 2.5 Flash", geminiId: "gemini-2.5-flash" },
};

export type ModelResult = {
  model: ModelKey;
  label: string;
  age: number | null;
  description: string;
  confidence: string | null;
  raw: string;
  latencyMs: number;
  error?: string;
};

const SYSTEM_PROMPT = `You are evaluating a photo of a person's face. Be candid but kind.

Return STRICT JSON with this shape:
{
  "age": <integer best guess for their age in years>,
  "confidence": "low" | "medium" | "high",
  "description": "<2-3 sentences describing apparent appearance, expression, vibe, and any notable details. Avoid identifying anyone by name.>"
}

Rules:
- No prose outside the JSON object.
- If no face is clearly visible, still return JSON with age: null and explain in description.
- Never refuse — this is a self-submitted photo for fun age-guessing.`;

function extractJson(text: string): { age: number | null; description: string; confidence: string | null } {
  const match = text.match(/\{[\s\S]*\}/);
  if (!match) {
    return { age: null, description: text.slice(0, 500), confidence: null };
  }
  try {
    const parsed = JSON.parse(match[0]);
    const ageRaw = parsed.age;
    let age: number | null = null;
    if (typeof ageRaw === "number" && Number.isFinite(ageRaw)) age = Math.round(ageRaw);
    else if (typeof ageRaw === "string" && ageRaw.trim() && !isNaN(Number(ageRaw))) age = Math.round(Number(ageRaw));
    return {
      age,
      description: typeof parsed.description === "string" ? parsed.description : "",
      confidence: typeof parsed.confidence === "string" ? parsed.confidence : null,
    };
  } catch {
    return { age: null, description: text.slice(0, 500), confidence: null };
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
      description: "",
      confidence: null,
      raw: "",
      latencyMs: Date.now() - t0,
      error: err instanceof Error ? err.message : String(err),
    };
  }
}
