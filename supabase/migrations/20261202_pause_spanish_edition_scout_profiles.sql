-- Pause the Market Scout profiles of RAR's 7 Spanish editions
-- (Assassination Classroom 1-3, Panini; Fire Force 1-3, Norma; Deadman
-- Wonderland 1, Ivrea). Added 5-9 Oct 2026 while the catalogue curator still
-- chose books itself; no sales, no portfolio holdings, and their searches
-- kept attaching English listings to the Spanish edition (19 such watched
-- leads were dismissed on 28 Nov). Owner-approved 2 Dec 2026.
--
-- Uses the audited profile editor, so each profile keeps a revision row.
-- Reversible through the same function. Leads already collected untouched.
do $$
declare
  p public.marketplace_search_profiles;
  n integer := 0;
begin
  for p in
    select msp.* from public.marketplace_search_profiles msp
    join public.manga_editions e on e.id = msp.edition_id
    where e.language = 'Spanish' and msp.is_active
  loop
    perform public.update_marketplace_search_profile(
      p.id,
      p.search_query,
      case when length(trim(coalesce(p.scope_notes, ''))) >= 20 then p.scope_notes
        else trim(coalesce(p.scope_notes, '') || ' Paused 2 Dec 2026: Spanish edition.') end,
      p.collection_interval_days,
      false,
      'RAR staff (owner-approved 2 Dec 2026)',
      'Paused: Spanish edition added by the old curator; its searches attached English listings to it.'
    );
    n := n + 1;
  end loop;
  raise notice 'Paused % Spanish-edition profiles.', n;
end $$;
