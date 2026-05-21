import { NextRequest, NextResponse } from "next/server";
import { recordRating } from "../../../lib/db";

export const runtime = "nodejs";

export async function POST(request: NextRequest) {
  const body = (await request.json()) as {
    submissionId?: string;
    realAge?: number | null;
    comment?: string | null;
    ratingClaude?: number | null;
    ratingOpenAI?: number | null;
    ratingGemini?: number | null;
  };

  if (!body.submissionId || typeof body.submissionId !== "string") {
    return NextResponse.json({ error: "submissionId required" }, { status: 400 });
  }

  const clampRating = (v: unknown): number | null => {
    if (typeof v !== "number" || !Number.isFinite(v)) return null;
    const r = Math.round(v);
    if (r < 1 || r > 5) return null;
    return r;
  };

  const clampAge = (v: unknown): number | null => {
    if (typeof v !== "number" || !Number.isFinite(v)) return null;
    const r = Math.round(v);
    if (r < 0 || r > 130) return null;
    return r;
  };

  const comment = typeof body.comment === "string" ? body.comment.slice(0, 1000).trim() || null : null;

  try {
    await recordRating({
      submissionId: body.submissionId,
      realAge: clampAge(body.realAge),
      comment,
      ratingClaude: clampRating(body.ratingClaude),
      ratingOpenAI: clampRating(body.ratingOpenAI),
      ratingGemini: clampRating(body.ratingGemini),
    });
  } catch (err) {
    console.error("Rating insert failed:", err);
    return NextResponse.json({ error: "Failed to save rating" }, { status: 500 });
  }

  return NextResponse.json({ ok: true });
}
