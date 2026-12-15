-- Record of a live data change, applied 15 Dec 2026 at Shamar's request.
-- VIZ only publishes JoJo's Bizarre Adventure in English as deluxe hardcovers,
-- so staff-rejected sales of deluxe copies on RAR's JoJo English editions
-- were wrong. Reopened every human-rejected, never-verified JoJo English
-- outcome whose latest eBay GetItem check was completed_sold; each got a
-- 'human review' audit row. Result: 9 sold candidates + 10 Best Offers back
-- in Fast review (19). 12 of the 19 titles don't say deluxe/hardcover, so some
-- may be rejected again (lots, box sets). Nothing verified here.
with t as (
  select o.id, o.sold_price, o.buying_format,
    (select c.listing_state from public.listing_outcome_checks c where c.outcome_id = o.id and c.provider = 'eBay Trading GetItem' order by c.checked_at desc limit 1) as last_state
  from public.listing_outcomes o join public.manga_editions e on e.id = o.edition_id
  where e.series ilike 'jojo%' and e.language = 'English' and o.status = 'review_complete'
    and o.reviewed_by is not null and o.reviewed_by not ilike '%auto%' and o.resulting_observation_id is null
), r as (
  update public.listing_outcomes o set
    status = case when t.sold_price is not null then 'sold_candidate' when t.buying_format ilike '%offer%' then 'ambiguous' else 'ended_pending_check' end,
    reviewed_by = null, reviewed_at = null,
    next_check_at = case when t.sold_price is null and coalesce(t.buying_format, '') not ilike '%offer%' then now() else o.next_check_at end,
    outcome_reason = case when t.sold_price is null and t.buying_format ilike '%offer%'
      then 'Best Offer listing: eBay did not disclose the accepted price, so the amount paid is unknown. Reopened 15 Dec 2026: VIZ JoJo English is the deluxe hardcover edition.'
      else coalesce(o.outcome_reason, '') || ' Reopened 15 Dec 2026: VIZ JoJo English is the deluxe hardcover edition.' end,
    updated_at = now()
  from t where o.id = t.id and t.last_state = 'completed_sold'
  returning o.id
)
insert into public.listing_outcome_checks (outcome_id, provider, attempt_number, listing_state, http_status, detail, checked_at, raw_response)
select r.id, 'human review', 0, 'completed_sold', null,
  'Reopened at Shamar''s request: VIZ only publishes JoJo in English as deluxe hardcovers, so deluxe copies were wrongly rejected.',
  now(), jsonb_build_object('reopened_by', 'SP', 'reason', 'jojo english deluxe')
from r;

-- Second pass, same night: wrong-edition rejections are stored as status
-- 'inaccessible' with a reviewer, so the pass above missed them. Reopened all
-- 22 JoJo English ones (16 rejected by staff, 6 dismissed at Apify intake as
-- provisional title-search leads) by clearing the reviewer; status unchanged,
-- so they return to Fast review. Each got a 'human review' audit row.
with r as (
  update public.listing_outcomes o set
    reviewed_by = null, reviewed_at = null,
    outcome_reason = coalesce(o.outcome_reason, '') || ' Reopened 15 Dec 2026: VIZ JoJo English is the deluxe hardcover edition.',
    updated_at = now()
  from public.manga_editions e
  where e.id = o.edition_id and e.series ilike 'jojo%' and e.language = 'English'
    and o.status = 'inaccessible' and o.reviewed_by is not null and o.resulting_observation_id is null
  returning o.id
)
insert into public.listing_outcome_checks (outcome_id, provider, attempt_number, listing_state, http_status, detail, checked_at, raw_response)
select r.id, 'human review', 0, null, null,
  'Reopened at Shamar''s request: VIZ only publishes JoJo in English as deluxe hardcovers, so wrong-edition rejections of deluxe copies were wrong.',
  now(), jsonb_build_object('reopened_by', 'SP', 'reason', 'jojo english deluxe (wrong edition)')
from r;
