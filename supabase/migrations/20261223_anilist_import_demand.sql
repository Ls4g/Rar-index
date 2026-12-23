-- AniList import: which manga collectors read that RAR doesn't catalogue yet.
-- Additive. One row per (AniList work, collector) so a title's demand counts
-- distinct collectors, not repeated imports. The collector is stored only as
-- a one-way hash of their RAR user id with the AniList work id; no AniList
-- username, RAR user id, email or list is kept. Written by the server with
-- the service role only (RLS on, no policies), read by staff.
create table if not exists public.anilist_import_demand (
  anilist_id integer not null,
  collector_hash text not null,
  title text not null,
  anilist_url text,
  anilist_status text,
  first_seen_at timestamptz not null default now(),
  last_seen_at timestamptz not null default now(),
  primary key (anilist_id, collector_hash)
);
alter table public.anilist_import_demand enable row level security;

create or replace view public.anilist_import_demand_summary with (security_invoker = true) as
select anilist_id, max(title) as title, max(anilist_url) as anilist_url,
  count(*)::integer as collectors, max(last_seen_at) as last_seen_at
from public.anilist_import_demand
group by anilist_id;
revoke all on public.anilist_import_demand_summary from anon, authenticated;
revoke all on public.anilist_import_demand from anon, authenticated;
