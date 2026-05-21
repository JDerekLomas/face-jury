-- Run in the codevibing2 Supabase SQL editor:
-- https://supabase.com/dashboard/project/vexesfijormuasquctiz/sql/new

drop table if exists public.face_jury_submissions;

create table public.face_jury_submissions (
  id uuid primary key,
  created_at timestamptz not null default now(),
  media_type text not null,
  size_bytes integer not null,

  -- Gemini 3.1 Flash Lite
  g31lite_age integer,
  g31lite_age_min integer,
  g31lite_age_max integer,
  g31lite_description text,
  g31lite_confidence text,
  g31lite_facets jsonb,
  g31lite_latency_ms integer,
  g31lite_error text,

  -- Gemini 3 Flash (preview)
  g3flash_age integer,
  g3flash_age_min integer,
  g3flash_age_max integer,
  g3flash_description text,
  g3flash_confidence text,
  g3flash_facets jsonb,
  g3flash_latency_ms integer,
  g3flash_error text,

  -- Gemini 2.5 Flash
  g25flash_age integer,
  g25flash_age_min integer,
  g25flash_age_max integer,
  g25flash_description text,
  g25flash_confidence text,
  g25flash_facets jsonb,
  g25flash_latency_ms integer,
  g25flash_error text,

  rated_at timestamptz,
  real_age integer,
  comment text,
  rating_g31lite smallint,
  rating_g3flash smallint,
  rating_g25flash smallint
);

alter table public.face_jury_submissions disable row level security;
