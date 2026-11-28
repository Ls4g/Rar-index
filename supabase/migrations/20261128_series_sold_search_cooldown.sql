-- Cost guard for the staff "Find sales for this series" search on
-- /price-coverage. Same shape as price_coverage_search_cooldowns (claimed per
-- ISBN), keyed on series + language instead. A search log, not sale evidence.
-- Additive only.
create table if not exists public.series_sold_search_cooldowns (
  series_key text not null check (length(trim(series_key)) > 0),
  language text not null check (language in ('English', 'Japanese')),
  search_query text not null,
  last_started_at timestamptz not null default now(),
  last_finished_at timestamptz,
  last_status text not null default 'running'
    check (last_status in ('running', 'succeeded', 'failed')),
  last_result_count integer check (last_result_count is null or last_result_count >= 0),
  last_queued_count integer check (last_queued_count is null or last_queued_count >= 0),
  last_error text,
  primary key (series_key, language)
);

alter table public.series_sold_search_cooldowns enable row level security;

comment on table public.series_sold_search_cooldowns is
  'Cost guard for staff-triggered Apify series searches. This is a search log, not sale evidence.';

-- Atomic: only one of two simultaneous clicks can pass the timestamp test.
-- A failed or empty run still uses its cooldown, since Apify may have charged.
create or replace function public.claim_series_sold_search(
  p_series_key text,
  p_language text,
  p_search_query text,
  p_cooldown_hours integer default 12
)
returns boolean
language plpgsql
security invoker
set search_path = public
as $$
declare
  v_claimed text;
  v_hours integer := greatest(1, least(coalesce(p_cooldown_hours, 12), 168));
begin
  insert into public.series_sold_search_cooldowns (series_key, language, search_query, last_started_at, last_status)
  values (p_series_key, p_language, p_search_query, now(), 'running')
  on conflict (series_key, language) do update
    set search_query = excluded.search_query,
        last_started_at = excluded.last_started_at,
        last_finished_at = null,
        last_status = 'running',
        last_result_count = null,
        last_queued_count = null,
        last_error = null
    where series_sold_search_cooldowns.last_started_at
      <= now() - make_interval(hours => v_hours)
  returning series_key into v_claimed;

  return v_claimed is not null;
end;
$$;

revoke all on function public.claim_series_sold_search(text, text, text, integer)
  from public, anon, authenticated;
grant execute on function public.claim_series_sold_search(text, text, text, integer)
  to service_role;
