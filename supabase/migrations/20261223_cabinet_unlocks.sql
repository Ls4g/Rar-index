-- Earning the three unlockable gallery cabinets (22 Dec 2026).
--
--   Vault    20 books on your shelf
--   Lacquer  3 complete series
--   Tokyo    10 Japanese editions, at least one marked as a first print
--
-- A book is one edition: a quantity of 20 is still one book. An earned cabinet
-- is kept for good, even if books are later removed. Nothing here depends on
-- money, and an unlock is not a verification of anyone's collection.
-- Additive, and safe to run twice. Apply BEFORE deploying the matching site.
begin;

-- The collector's own statement about their copy. Private like every other
-- holding field, and never used as sale or pricing evidence.
alter table public.portfolio_holdings
  add column if not exists is_first_print boolean not null default false;

create table if not exists public.collector_cabinet_unlocks (
  user_id uuid not null references auth.users(id) on delete cascade,
  theme text not null check (theme in ('vault', 'lacquer', 'tokyo')),
  unlocked_at timestamptz not null default now(),
  primary key (user_id, theme)
);
alter table public.collector_cabinet_unlocks enable row level security;
-- Visitors need this to see a public gallery in its cabinet. Nobody can write
-- to it directly: only the function below grants an unlock.
drop policy if exists "Read own or public collectors' cabinet unlocks" on public.collector_cabinet_unlocks;
create policy "Read own or public collectors' cabinet unlocks"
  on public.collector_cabinet_unlocks for select
  using (auth.uid() = user_id or exists (
    select 1 from public.collector_profiles profile
    where profile.user_id = collector_cabinet_unlocks.user_id and profile.shelf_is_public
  ));
revoke all on public.collector_cabinet_unlocks from anon, authenticated;
grant select on public.collector_cabinet_unlocks to anon, authenticated;

-- Counts the signed-in collector's own shelf, records anything newly earned,
-- and returns the counts for the progress lines.
create or replace function public.my_cabinet_progress()
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  me uuid := auth.uid();
  books integer;
  japanese integer;
  japanese_first_prints integer;
  complete_series integer;
begin
  if me is null then
    raise exception 'Sign in to see your cabinet progress.';
  end if;

  select count(*),
         count(*) filter (where edition.language = 'Japanese'),
         count(*) filter (where edition.language = 'Japanese'
           and (holding.is_first_print or edition.printing_number = 1))
    into books, japanese, japanese_first_prints
  from portfolio_holdings holding
  join manga_editions edition on edition.id = holding.edition_id
  where holding.user_id = me;

  -- Complete = every volume RAR lists, in one language. RAR lists only the
  -- first few volumes of many Japanese series, so a run counts only when it is
  -- as long as RAR's longest list for that series and has 6 volumes or more.
  with volumes as (
    select distinct
      regexp_replace(lower(series), '[^[:alnum:]]', '', 'g') as series_key,
      language,
      trim(volume_number) as volume
    from manga_editions
    where is_verified and record_kind = 'publication'
      and series is not null and language is not null and trim(volume_number) <> ''
  ), listed as (
    select series_key, language, count(*) as total,
           max(count(*)) over (partition by series_key) as longest
    from volumes group by series_key, language
  ), owned as (
    select regexp_replace(lower(edition.series), '[^[:alnum:]]', '', 'g') as series_key,
           edition.language, count(distinct trim(edition.volume_number)) as total
    from portfolio_holdings holding
    join manga_editions held on held.id = holding.edition_id
    join manga_editions edition on edition.id = coalesce(held.printing_of_edition_id, held.id)
    where holding.user_id = me and edition.is_verified and edition.record_kind = 'publication'
      and trim(edition.volume_number) <> ''
    group by 1, 2
  )
  select count(*) into complete_series
  from listed join owned using (series_key, language)
  where listed.total >= 6 and listed.total = listed.longest and owned.total = listed.total;

  insert into collector_cabinet_unlocks (user_id, theme)
  select me, earned.theme
  from (values
    ('vault', books >= 20),
    ('lacquer', complete_series >= 3),
    ('tokyo', japanese >= 10 and japanese_first_prints >= 1)
  ) as earned(theme, done)
  where earned.done
  on conflict do nothing;

  return jsonb_build_object(
    'books', books,
    'completeSeries', complete_series,
    'japanese', japanese,
    'japaneseFirstPrints', japanese_first_prints,
    'unlocked', (select coalesce(jsonb_agg(theme order by theme), '[]'::jsonb)
                 from collector_cabinet_unlocks where user_id = me)
  );
end;
$$;
revoke all on function public.my_cabinet_progress() from public, anon;
grant execute on function public.my_cabinet_progress() to authenticated;

-- A cabinet needs to be earned (or preview access); the badge is unchanged.
create or replace function public.validate_collector_premium_gallery()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if exists (select 1 from public.collector_premium_access access where access.user_id = new.user_id) then
    return new;
  end if;
  if new.show_premium_badge then
    raise exception 'Premium gallery options require preview access.';
  end if;
  if new.gallery_theme not in ('studio', 'walnut', 'museum') and not exists (
    select 1 from public.collector_cabinet_unlocks earned
    where earned.user_id = new.user_id and earned.theme = new.gallery_theme
  ) then
    raise exception 'This cabinet has not been unlocked yet.';
  end if;
  return new;
end;
$$;

commit;
