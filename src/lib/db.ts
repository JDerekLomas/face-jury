import { createClient, SupabaseClient } from "@supabase/supabase-js";
import { randomUUID } from "crypto";
import type { ModelKey, ModelResult } from "./models";
import { MODEL_KEYS } from "./models";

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
  results: Record<ModelKey, ModelResult>;
};

function modelColumns(r: ModelResult): Record<string, unknown> {
  const k = r.model;
  return {
    [`${k}_age`]: r.age,
    [`${k}_age_min`]: r.ageRange ? r.ageRange[0] : null,
    [`${k}_age_max`]: r.ageRange ? r.ageRange[1] : null,
    [`${k}_description`]: r.description,
    [`${k}_confidence`]: r.confidence,
    [`${k}_facets`]: r.facets,
    [`${k}_latency_ms`]: r.latencyMs,
    [`${k}_error`]: r.error ?? null,
  };
}

export async function createSubmission(input: CreateSubmissionInput): Promise<string | null> {
  if (!isDbConfigured()) return null;
  const id = randomUUID();

  const row: Record<string, unknown> = {
    id,
    media_type: input.mediaType,
    size_bytes: input.sizeBytes,
  };
  for (const k of MODEL_KEYS) Object.assign(row, modelColumns(input.results[k]));

  const { error } = await client().from("face_jury_submissions").insert(row);
  if (error) throw error;
  return id;
}

export type RateInput = {
  submissionId: string;
  realAge: number | null;
  comment: string | null;
  ratings: Partial<Record<ModelKey, number | null>>;
};

export async function recordRating(input: RateInput): Promise<void> {
  if (!isDbConfigured()) return;

  const update: Record<string, unknown> = {
    rated_at: new Date().toISOString(),
    real_age: input.realAge,
    comment: input.comment,
  };
  for (const k of MODEL_KEYS) {
    update[`rating_${k}`] = input.ratings[k] ?? null;
  }

  const { error } = await client()
    .from("face_jury_submissions")
    .update(update)
    .eq("id", input.submissionId);

  if (error) throw error;
}
