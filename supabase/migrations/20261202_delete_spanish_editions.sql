-- DESTRUCTIVE, owner-confirmed 2 Dec 2026: delete RAR's 7 Spanish editions
-- (Assassination Classroom 1-3, Panini; Fire Force 1-3, Norma; Deadman
-- Wonderland 1, Ivrea), added 5-9 Oct 2026 by the old curator. No sales, no
-- portfolio holdings; their Scout profiles were paused earlier the same day.
--
-- Cascades (by existing foreign keys): sources, cover candidates/scans/review
-- decisions, Scout profiles -> 380 leads -> 367 lead decisions and labels,
-- profile revisions, 72 listing outcomes and their checks.
-- Restrict/no-action references are handled first: cover candidate
-- decisions and collection runs are deleted; catalogue import-queue rows and
-- catalogue review decisions are kept with their edition link cleared.
-- Every step checks its expected count and the whole thing rolls back on a
-- mismatch.
do $$
declare
  v_ids uuid[];
  v_profiles uuid[];
  n integer;
begin
  select array_agg(id) into v_ids from public.manga_editions where language = 'Spanish';
  if coalesce(array_length(v_ids, 1), 0) <> 7 then
    raise exception 'Expected 7 Spanish editions, found %; nothing deleted.', coalesce(array_length(v_ids, 1), 0);
  end if;
  if exists (select 1 from public.price_observations where edition_id = any(v_ids))
     or exists (select 1 from public.portfolio_holdings where edition_id = any(v_ids)) then
    raise exception 'A Spanish edition now has a sale or a holding; nothing deleted.';
  end if;
  select array_agg(id) into v_profiles from public.marketplace_search_profiles where edition_id = any(v_ids);

  delete from public.cover_candidate_decisions where edition_id = any(v_ids);
  if v_profiles is not null then
    delete from public.marketplace_collection_runs where profile_id = any(v_profiles);
  end if;
  update public.catalogue_import_queue set matched_edition_id = null where matched_edition_id = any(v_ids);
  update public.catalogue_review_decisions set resulting_edition_id = null where resulting_edition_id = any(v_ids);

  delete from public.manga_editions where id = any(v_ids);
  get diagnostics n = row_count;
  if n <> 7 then raise exception 'Deleted % editions, expected 7; rolled back.', n; end if;
  raise notice 'Deleted 7 Spanish editions and their dependent records.';
end $$;
