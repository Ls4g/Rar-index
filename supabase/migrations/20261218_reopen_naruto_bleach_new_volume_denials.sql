-- Record of a live data change, applied 18 Dec 2026 at Shamar's request.
-- Naruto 18-72, Bleach 14-74 and Demon Slayer 4-23 were added to RAR today,
-- so sales of those volumes that were denied earlier (RAR had no edition for
-- them) can now be logged. Reopened every human-denied, never-verified
-- English Naruto/Bleach/Demon Slayer listing whose title names exactly one
-- volume that is newly on RAR, and is not a lot, set, box set, omnibus,
-- graded copy, other language or volume range. Dismissed ones only if eBay's
-- last check said completed_sold.
-- Result: 26 reopened (16 Naruto, 10 Bleach, 0 Demon Slayer): 6 sold
-- candidates, 3 Best Offers, 17 former wrong-edition rejections.
-- Each was moved to the edition its title names, with match confidence
-- 'partial' (so Fast review never presents it as "looks right"), and got a
-- 'human review' audit row. Nothing is verified here.
with d as (
  select o.id, o.edition_id old_ed, o.check_attempts, o.status, o.listing_title t, o.sold_price, o.buying_format, e.series, e.volume_number::int att,
    case when e.series='Naruto' then 17 when e.series='Bleach' then 13 else 3 end oldmax,
    (select array_agg(distinct m[1]::int) from regexp_matches(o.listing_title, '(?:\mvol(?:ume)?\.?|#|\mv\.?|\mbook)\s*0*([0-9]{1,2})\M', 'gi') m) vols,
    (select c.listing_state from listing_outcome_checks c where c.outcome_id=o.id and c.provider='eBay Trading GetItem' order by c.checked_at desc limit 1) last_state
  from listing_outcomes o join manga_editions e on e.id=o.edition_id
  where e.language='English' and (e.series in ('Naruto','Bleach') or e.series ilike 'Demon Slayer%')
    and o.reviewed_by is not null and o.resulting_observation_id is null and o.status in ('inaccessible','review_complete')
), c as (
  select d.*, case
    when vols is null then 'no vol in title'
    when array_length(vols,1) > 1 then 'several vols'
    when t ~* '(\mlot\M|\mset\M|bundle|collection|\mvols\M|volumes|box|omnibus|3[- ]?in[- ]?1|\mcgc\M|\mpsa\M|cbcs|graded|japanese|french|german|spanish|italian|espa|deutsch|[0-9]+ ?- ?[0-9]+)' then 'excluded word'
    when vols[1] = att then 'same vol as before'
    when vols[1] <= oldmax then 'vol already on RAR before'
    when status='review_complete' and coalesce(last_state,'')<>'completed_sold' then 'not confirmed sold'
    else 'REOPEN' end bucket
  from d
),
r as (select c.* from c where bucket = 'REOPEN'),
tgt as (
  select distinct on (r.id) r.*, e.id new_ed, e.title new_title
  from r join manga_editions e on e.series = r.series and e.language = 'English' and e.publisher = 'VIZ Media'
    and e.is_verified and e.printing_of_edition_id is null and e.volume_number = r.vols[1]::text
  order by r.id, e.created_at
),
u as (
  update listing_outcomes o set
    edition_id = tgt.new_ed,
    reviewed_by = null, reviewed_at = null,
    status = case when o.status = 'review_complete' then
      (case when tgt.sold_price is not null then 'sold_candidate' when tgt.buying_format ilike '%offer%' then 'ambiguous' else 'ended_pending_check' end)
      else o.status end,
    next_check_at = case when o.status = 'review_complete' and tgt.sold_price is null and coalesce(tgt.buying_format, '') not ilike '%offer%' then now() else o.next_check_at end,
    match_assessment = jsonb_build_object('score', null, 'confidence', 'partial', 'conflicts', '[]'::jsonb,
      'reasons', jsonb_build_array('Listing title names Vol. ' || tgt.vols[1] || '; moved to that edition when it was added to RAR (18 Dec 2026). Check before approving.'),
      'staff_edition_choice', jsonb_build_object('by', 'SP (requested; moved by Claude)', 'from_edition_id', tgt.old_ed, 'at', now())),
    outcome_reason = coalesce(o.outcome_reason, '') || ' Reopened 18 Dec 2026: denied earlier because RAR did not have Vol. ' || tgt.vols[1] || ' yet; moved to it now it exists.',
    updated_at = now()
  from tgt
  where o.id = tgt.id and o.reviewed_by is not null and o.resulting_observation_id is null
  returning o.id, o.status, tgt.old_ed, tgt.new_ed, tgt.new_title, tgt.att, tgt.vols[1] v, tgt.check_attempts
)
insert into listing_outcome_checks (outcome_id, provider, attempt_number, listing_state, http_status, resulting_status, detail, checked_at, raw_response)
select u.id, 'human review', coalesce(u.check_attempts, 0), null, null, u.status,
  'Reopened at Shamar''s request and moved from Vol. ' || u.att || ' to ' || u.new_title || ': it was denied because RAR did not have that volume yet. Not a sale decision: it still needs approval.',
  now(), jsonb_build_object('decision', 'move_edition', 'reopened_by', 'SP', 'moved_by', 'Claude at SP request', 'from_edition_id', u.old_ed, 'to_edition_id', u.new_ed, 'reason', 'volume now on RAR')
from u;
