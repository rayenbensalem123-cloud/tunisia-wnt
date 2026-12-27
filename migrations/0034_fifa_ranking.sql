-- FIFA women's world ranking snapshot, refreshed automatically by /api/fifa-ranking.
-- One row per ranking ('women'). Everyone active can read; only the server (service
-- role) writes, so there are deliberately no insert/update policies.
create table if not exists public.fifa_ranking (
  id text primary key,
  ranking_date text,
  source text,
  rows jsonb not null default '[]'::jsonb,
  fetched_at timestamptz,
  last_attempt timestamptz,
  last_error text
);

alter table public.fifa_ranking enable row level security;

create policy fifa_ranking_select_active on public.fifa_ranking
  for select using (current_active_user());
