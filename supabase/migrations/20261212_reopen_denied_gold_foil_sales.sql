-- Record of a live data change, applied 12 Dec 2026 at Shamar's request.
-- Gold foil copies now count on the same edition as their own comparison
-- group (lib/fx.ts comparisonGroup), so gold-foil listings staff had denied
-- as "wrong edition" were reopened for review. Only human-denied, never-
-- verified rows whose latest eBay GetItem check was completed_sold; each got
-- a 'human review' audit row. Result: 23 Best Offers (price box) + 1 sold
-- candidate back in Fast review. Nothing verified here.
with t as (
  select o.id, o.sold_price, o.buying_format,
    (select c.listing_state from public.listing_outcome_checks c where c.outcome_id = o.id and c.provider = 'eBay Trading GetItem' order by c.checked_at desc limit 1) as last_state
  from public.listing_outcomes o
  where o.listing_title ~* 'gold(en)?[ -]*foil' and o.status = 'review_complete'
    and o.reviewed_by not ilike '%auto%' and o.resulting_observation_id is null
), r as (
  update public.listing_outcomes o set
    status = case when t.sold_price is not null then 'sold_candidate' when t.buying_format ilike '%offer%' then 'ambiguous' else 'ended_pending_check' end,
    reviewed_by = null, reviewed_at = null,
    next_check_at = case when t.sold_price is null and coalesce(t.buying_format, '') not ilike '%offer%' then now() else o.next_check_at end,
    outcome_reason = case when t.sold_price is null and t.buying_format ilike '%offer%'
      then 'Best Offer listing: eBay did not disclose the accepted price, so the amount paid is unknown. Reopened 12 Dec 2026: gold foil is now its own chart group, not a different edition.'
      else coalesce(o.outcome_reason, '') || ' Reopened 12 Dec 2026: gold foil is now its own chart group, not a different edition.' end,
    updated_at = now()
  from t where o.id = t.id and t.last_state = 'completed_sold'
  returning o.id
)
insert into public.listing_outcome_checks (outcome_id, provider, attempt_number, listing_state, http_status, detail, checked_at, raw_response)
select r.id, 'human review', 0, 'completed_sold', null,
  'Reopened at Shamar''s request: gold foil copies now count on the same edition as their own chart group.',
  now(), jsonb_build_object('reopened_by', 'SP', 'reason', 'gold foil comparison group')
from r;
