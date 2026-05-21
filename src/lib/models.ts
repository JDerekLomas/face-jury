import Anthropic from "@anthropic-ai/sdk";
import OpenAI from "openai";
import { GoogleGenAI } from "@google/genai";

export type ModelKey = "claude" | "openai" | "gemini";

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

export async function evalClaude(imageBase64: string, mediaType: "image/jpeg" | "image/png"): Promise<ModelResult> {
  const t0 = Date.now();
  try {
    const client = new Anthropic({ apiKey: process.env.ANTHROPIC_API_KEY });
    const response = await client.messages.create({
      model: "claude-opus-4-7",
      max_tokens: 600,
      system: SYSTEM_PROMPT,
      messages: [
        {
          role: "user",
          content: [
            { type: "image", source: { type: "base64", media_type: mediaType, data: imageBase64 } },
            { type: "text", text: "Evaluate this person. Return JSON only." },
          ],
        },
      ],
    });
    const text = response.content
      .filter((b) => b.type === "text")
      .map((b) => (b as { type: "text"; text: string }).text)
      .join("\n");
    const parsed = extractJson(text);
    return { model: "claude", label: "Claude Opus 4.7", ...parsed, raw: text, latencyMs: Date.now() - t0 };
  } catch (err) {
    return {
      model: "claude",
      label: "Claude Opus 4.7",
      age: null,
      description: "",
      confidence: null,
      raw: "",
      latencyMs: Date.now() - t0,
      error: err instanceof Error ? err.message : String(err),
    };
  }
}

export async function evalOpenAI(imageDataUrl: string): Promise<ModelResult> {
  const t0 = Date.now();
  try {
    const client = new OpenAI({ apiKey: process.env.OPENAI_API_KEY });
    const response = await client.chat.completions.create({
      model: "gpt-4o",
      max_tokens: 600,
      response_format: { type: "json_object" },
      messages: [
        { role: "system", content: SYSTEM_PROMPT },
        {
          role: "user",
          content: [
            { type: "text", text: "Evaluate this person. Return JSON only." },
            { type: "image_url", image_url: { url: imageDataUrl } },
          ],
        },
      ],
    });
    const text = response.choices[0]?.message?.content ?? "";
    const parsed = extractJson(text);
    return { model: "openai", label: "GPT-4o", ...parsed, raw: text, latencyMs: Date.now() - t0 };
  } catch (err) {
    return {
      model: "openai",
      label: "GPT-4o",
      age: null,
      description: "",
      confidence: null,
      raw: "",
      latencyMs: Date.now() - t0,
      error: err instanceof Error ? err.message : String(err),
    };
  }
}

export async function evalGemini(imageBase64: string, mediaType: "image/jpeg" | "image/png"): Promise<ModelResult> {
  const t0 = Date.now();
  try {
    const client = new GoogleGenAI({ apiKey: process.env.GEMINI_API_KEY });
    const response = await client.models.generateContent({
      model: "gemini-2.5-flash",
      contents: [
        {
          role: "user",
          parts: [
            { text: SYSTEM_PROMPT + "\n\nEvaluate this person. Return JSON only." },
            { inlineData: { mimeType: mediaType, data: imageBase64 } },
          ],
        },
      ],
      config: {
        responseMimeType: "application/json",
      },
    });
    const text = response.text ?? "";
    const parsed = extractJson(text);
    return { model: "gemini", label: "Gemini 2.5 Flash", ...parsed, raw: text, latencyMs: Date.now() - t0 };
  } catch (err) {
    return {
      model: "gemini",
      label: "Gemini 2.5 Flash",
      age: null,
      description: "",
      confidence: null,
      raw: "",
      latencyMs: Date.now() - t0,
      error: err instanceof Error ? err.message : String(err),
    };
  }
}
