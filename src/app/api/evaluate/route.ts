import { NextRequest, NextResponse } from "next/server";
import { evalGemini, MODEL_KEYS, type ModelKey, type ModelResult } from "../../../lib/models";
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

  const settled = await Promise.all(
    MODEL_KEYS.map((k) => evalGemini(k, base64, mediaType)),
  );
  const results: Record<ModelKey, ModelResult> = Object.fromEntries(
    MODEL_KEYS.map((k, i) => [k, settled[i]]),
  ) as Record<ModelKey, ModelResult>;

  let submissionId: string | null = null;
  try {
    submissionId = await createSubmission({ mediaType, sizeBytes, results });
  } catch (err) {
    console.error("DB insert failed:", err);
  }

  return NextResponse.json({ submissionId, results });
}
