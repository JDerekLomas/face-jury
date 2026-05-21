-- Run once in the codevibing2 Supabase SQL editor:
-- https://supabase.com/dashboard/project/vexesfijormuasquctiz/sql/new

create table if not exists public.face_jury_submissions (
  id uuid primary key,
  created_at timestamptz not null default now(),
  media_type text not null,
  size_bytes integer not null,

  claude_age integer,
  claude_description text,
  claude_confidence text,
  claude_latency_ms integer,
  claude_error text,

  openai_age integer,
  openai_description text,
  openai_confidence text,
  openai_latency_ms integer,
  openai_error text,

  gemini_age integer,
  gemini_description text,
  gemini_confidence text,
  gemini_latency_ms integer,
  gemini_error text,

  rated_at timestamptz,
  real_age integer,
  comment text,
  rating_claude smallint,
  rating_openai smallint,
  rating_gemini smallint
);

-- RLS off: only the server with the service-role key writes here.
alter table public.face_jury_submissions disable row level security;
