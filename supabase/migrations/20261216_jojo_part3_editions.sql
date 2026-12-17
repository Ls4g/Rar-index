-- Record of a live data change, applied 16 Dec 2026 at Shamar's request.
--
-- Correction to 20261215_reopen_jojo_english_deluxe.sql. RAR's five JoJo
-- English editions are VIZ's 2005-06 Shonen Jump Advanced paperbacks of
-- Part 3, Stardust Crusaders, numbered 1-5 (Japanese tankobon 13-17), not the
-- 2015+ hardcover ("deluxe") editions. So hardcover copies were rightly
-- rejected the first time.
--
-- 1. The five editions get their own series and a Part 3 title, so they stop
--    pairing with Japanese Vol 1 (Part 1, Phantom Blood) under "same story,
--    different books"; imprint set to Shonen Jump Advanced (publisher stays
--    VIZ Media). Previous: series "JoJo's Bizarre Adventure", titles
--    "JoJo's Bizarre Adventure, Volume N (Jo Joo's/Jojo's Bizarre Adventure)",
--    imprint null.
update public.manga_editions set
  series = 'JoJo''s Bizarre Adventure: Stardust Crusaders',
  title = 'JoJo''s Bizarre Adventure Part 3: Stardust Crusaders, Vol. ' || volume_number,
  imprint = 'Shonen Jump Advanced',
  updated_at = now()
where id in ('16258dc3-6d6e-4dda-b5b8-a41ce4685005','bfdede07-ab83-47f7-a2bd-1ecd96f2afc9',
  'e837812b-3491-416a-b472-3452b76529e5','bb315c0d-69b0-4d5e-b8f4-8c6e7cfbd959','5bda35dc-8dbf-4d0f-8d43-a714b5130915');

-- 2. The 18 reopened outcomes whose title says hardcover/deluxe got Shamar's
--    original rejection back (dismissals to review_complete, wrong-edition ones
--    stay inaccessible), with an audit row each. The other 22 stay in review.
with re as (
  select distinct on (c.outcome_id) c.outcome_id, c.raw_response->>'reason' reason
  from public.listing_outcome_checks c
  where c.provider = 'human review' and c.raw_response->>'reason' like 'jojo english deluxe%'
  order by c.outcome_id, c.checked_at desc
), r as (
  update public.listing_outcomes o set
    status = case when re.reason = 'jojo english deluxe' then 'review_complete' else o.status end,
    reviewed_by = 'SP', reviewed_at = now(),
    outcome_reason = coalesce(o.outcome_reason, '') || ' Rejected again 16 Dec 2026: hardcover/deluxe copy; RAR''s JoJo English editions are the 2005-06 VIZ Shonen Jump Advanced paperbacks.',
    updated_at = now()
  from re
  where o.id = re.outcome_id and o.reviewed_by is null and o.resulting_observation_id is null
    and o.listing_title ~* 'deluxe|hard ?cover|hardback|\mHC\M'
  returning o.id
)
insert into public.listing_outcome_checks (outcome_id, provider, attempt_number, listing_state, http_status, detail, checked_at, raw_response)
select r.id, 'human review', 0, null, null,
  'Original rejection restored at Shamar''s request: hardcover/deluxe copy, not RAR''s 2005-06 VIZ paperback edition.',
  now(), jsonb_build_object('reviewed_by', 'SP', 'reason', 'jojo english hardcover re-rejected')
from r;
