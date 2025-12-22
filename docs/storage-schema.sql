-- Supabase schema for JSONB-first storage (Scheme B)

create table if not exists collections (
  id uuid primary key default gen_random_uuid(),
  user_id uuid references auth.users(id) on delete cascade,
  topic text,
  source text,
  created_at timestamptz not null default now(),
  payload jsonb not null
);

create index if not exists collections_user_created_idx
  on collections (user_id, created_at desc);

create index if not exists collections_payload_gin_idx
  on collections using gin (payload jsonb_path_ops);

create table if not exists video_metrics (
  id uuid primary key default gen_random_uuid(),
  user_id uuid references auth.users(id) on delete cascade,
  video_id text not null,
  fetched_at timestamptz not null default now(),
  source text,
  payload jsonb not null
);

create index if not exists video_metrics_user_video_idx
  on video_metrics (user_id, video_id, fetched_at desc);

create index if not exists video_metrics_payload_gin_idx
  on video_metrics using gin (payload jsonb_path_ops);

alter table collections enable row level security;
create policy "Collections are owner-only" on collections
  for all using (auth.uid() = user_id) with check (auth.uid() = user_id);

alter table video_metrics enable row level security;
create policy "Video metrics are owner-only" on video_metrics
  for all using (auth.uid() = user_id) with check (auth.uid() = user_id);
