import { NextRequest, NextResponse } from "next/server";
import { recordRating } from "../../../lib/db";
import { MODEL_KEYS, type ModelKey } from "../../../lib/models";

export const runtime = "nodejs";

export async function POST(request: NextRequest) {
  const body = (await request.json()) as {
    submissionId?: string;
    realAge?: number | null;
    comment?: string | null;
    ratings?: Partial<Record<string, number | null>>;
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

  const ratings: Partial<Record<ModelKey, number | null>> = {};
  for (const k of MODEL_KEYS) {
    ratings[k] = clampRating(body.ratings?.[k]);
  }

  try {
    await recordRating({
      submissionId: body.submissionId,
      realAge: clampAge(body.realAge),
      comment,
      ratings,
    });
  } catch (err) {
    console.error("Rating insert failed:", err);
    return NextResponse.json({ error: "Failed to save rating" }, { status: 500 });
  }

  return NextResponse.json({ ok: true });
}
