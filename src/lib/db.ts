import { sql } from "@vercel/postgres";
import { randomUUID } from "crypto";
import type { ModelResult } from "./models";

export function isDbConfigured(): boolean {
  return Boolean(
    process.env.POSTGRES_URL ||
      process.env.POSTGRES_PRISMA_URL ||
      process.env.DATABASE_URL,
  );
}

let schemaInitialized: Promise<void> | null = null;

async function ensureSchema(): Promise<void> {
  if (!schemaInitialized) {
    schemaInitialized = (async () => {
      await sql`
        CREATE TABLE IF NOT EXISTS submissions (
          id UUID PRIMARY KEY,
          created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
          media_type TEXT NOT NULL,
          size_bytes INTEGER NOT NULL,
          claude_age INTEGER,
          claude_description TEXT,
          claude_confidence TEXT,
          claude_latency_ms INTEGER,
          claude_error TEXT,
          openai_age INTEGER,
          openai_description TEXT,
          openai_confidence TEXT,
          openai_latency_ms INTEGER,
          openai_error TEXT,
          gemini_age INTEGER,
          gemini_description TEXT,
          gemini_confidence TEXT,
          gemini_latency_ms INTEGER,
          gemini_error TEXT,
          rated_at TIMESTAMPTZ,
          real_age INTEGER,
          comment TEXT,
          rating_claude SMALLINT,
          rating_openai SMALLINT,
          rating_gemini SMALLINT
        )
      `;
    })();
  }
  return schemaInitialized;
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
  await ensureSchema();
  const id = randomUUID();
  const { claude, openai, gemini } = input;
  await sql`
    INSERT INTO submissions (
      id, media_type, size_bytes,
      claude_age, claude_description, claude_confidence, claude_latency_ms, claude_error,
      openai_age, openai_description, openai_confidence, openai_latency_ms, openai_error,
      gemini_age, gemini_description, gemini_confidence, gemini_latency_ms, gemini_error
    ) VALUES (
      ${id}, ${input.mediaType}, ${input.sizeBytes},
      ${claude.age}, ${claude.description}, ${claude.confidence}, ${claude.latencyMs}, ${claude.error ?? null},
      ${openai.age}, ${openai.description}, ${openai.confidence}, ${openai.latencyMs}, ${openai.error ?? null},
      ${gemini.age}, ${gemini.description}, ${gemini.confidence}, ${gemini.latencyMs}, ${gemini.error ?? null}
    )
  `;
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
  await ensureSchema();
  await sql`
    UPDATE submissions
    SET
      rated_at = NOW(),
      real_age = ${input.realAge},
      comment = ${input.comment},
      rating_claude = ${input.ratingClaude},
      rating_openai = ${input.ratingOpenAI},
      rating_gemini = ${input.ratingGemini}
    WHERE id = ${input.submissionId}
  `;
}
