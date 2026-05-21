import { NextRequest, NextResponse } from "next/server";
import { evalClaude, evalOpenAI, evalGemini } from "../../../lib/models";
import { createSubmission } from "../../../lib/db";

export const runtime = "nodejs";
export const maxDuration = 60;

export async function POST(request: NextRequest) {
  const body = (await request.json()) as { imageDataUrl?: string };
  const dataUrl = body.imageDataUrl;
  if (!dataUrl || typeof dataUrl !== "string") {
    return NextResponse.json({ error: "imageDataUrl required" }, { status: 400 });
  }

  const match = dataUrl.match(/^data:(image\/(?:jpeg|png));base64,([A-Za-z0-9+/=]+)$/);
  if (!match) {
    return NextResponse.json({ error: "Invalid data URL (jpeg/png only)" }, { status: 400 });
  }
  const mediaType = match[1] as "image/jpeg" | "image/png";
  const base64 = match[2];

  const sizeBytes = Math.floor((base64.length * 3) / 4);
  if (sizeBytes > 8 * 1024 * 1024) {
    return NextResponse.json({ error: "Image too large (max 8MB)" }, { status: 413 });
  }

  const openaiEnabled = Boolean(process.env.OPENAI_API_KEY) && !process.env.OPENAI_DISABLED?.trim();
  const [claude, openai, gemini] = await Promise.all([
    evalClaude(base64, mediaType),
    openaiEnabled ? evalOpenAI(dataUrl) : Promise.resolve(null),
    evalGemini(base64, mediaType),
  ]);

  const results: Record<string, unknown> = { claude, gemini };
  if (openai) results.openai = openai;

  let submissionId: string | null = null;
  if (openai) {
    try {
      submissionId = await createSubmission({
        mediaType,
        sizeBytes,
        claude,
        openai,
        gemini,
      });
    } catch (err) {
      console.error("DB insert failed:", err);
    }
  } else {
    try {
      const placeholder = {
        model: "openai" as const,
        label: "GPT-4o",
        age: null,
        description: "",
        confidence: null,
        raw: "",
        latencyMs: 0,
        error: "disabled",
      };
      submissionId = await createSubmission({
        mediaType,
        sizeBytes,
        claude,
        openai: placeholder,
        gemini,
      });
    } catch (err) {
      console.error("DB insert failed:", err);
    }
  }

  return NextResponse.json({ submissionId, results });
}
