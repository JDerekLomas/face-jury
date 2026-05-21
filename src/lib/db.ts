import { createClient, SupabaseClient } from "@supabase/supabase-js";
import { randomUUID } from "crypto";
import type { ModelResult } from "./models";

export function isDbConfigured(): boolean {
  return Boolean(process.env.SUPABASE_URL && process.env.SUPABASE_SERVICE_ROLE_KEY);
}

let cachedClient: SupabaseClient | null = null;
function client(): SupabaseClient {
  if (!cachedClient) {
    cachedClient = createClient(
      process.env.SUPABASE_URL!,
      process.env.SUPABASE_SERVICE_ROLE_KEY!,
      { auth: { persistSession: false } },
    );
  }
  return cachedClient;
}

export type CreateSubmissionInput = {
  mediaType: string;
  sizeBytes: number;
  claude: ModelResult;
  openai: ModelResult;
  gemini: ModelResult;
};

export async function createSubmission(input: CreateSubmissionInput): Promise<string | null> {
  if (!isDbConfigured()) return null;
  const id = randomUUID();
  const { claude, openai, gemini } = input;

  const { error } = await client()
    .from("face_jury_submissions")
    .insert({
      id,
      media_type: input.mediaType,
      size_bytes: input.sizeBytes,
      claude_age: claude.age,
      claude_description: claude.description,
      claude_confidence: claude.confidence,
      claude_latency_ms: claude.latencyMs,
      claude_error: claude.error ?? null,
      openai_age: openai.age,
      openai_description: openai.description,
      openai_confidence: openai.confidence,
      openai_latency_ms: openai.latencyMs,
      openai_error: openai.error ?? null,
      gemini_age: gemini.age,
      gemini_description: gemini.description,
      gemini_confidence: gemini.confidence,
      gemini_latency_ms: gemini.latencyMs,
      gemini_error: gemini.error ?? null,
    });

  if (error) throw error;
  return id;
}

export type RateInput = {
  submissionId: string;
  realAge: number | null;
  comment: string | null;
  ratingClaude: number | null;
  ratingOpenAI: number | null;
  ratingGemini: number | null;
};

export async function recordRating(input: RateInput): Promise<void> {
  if (!isDbConfigured()) return;

  const { error } = await client()
    .from("face_jury_submissions")
    .update({
      rated_at: new Date().toISOString(),
      real_age: input.realAge,
      comment: input.comment,
      rating_claude: input.ratingClaude,
      rating_openai: input.ratingOpenAI,
      rating_gemini: input.ratingGemini,
    })
    .eq("id", input.submissionId);

  if (error) throw error;
}
