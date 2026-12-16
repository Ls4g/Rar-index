-- Record of a live data change, applied 16 Dec 2026 at Shamar's request.
--
-- 1. A Bleach EN Vol 1 Best Offer sale ("Issue 1 English Trade Paperback",
--    USD 3.00, from a pasted link) was logged with the wrong sold date
--    (15 Nov). Its sale was excluded (not deleted) with a price_review_decisions
--    row, and the listing went back to Fast review (ambiguous, price and date
--    cleared) with an audit row, so the right price and date can be entered.
with t as (
  select o.id oid, o.resulting_observation_id obs, o.buying_format
  from public.listing_outcomes o join public.price_observations p on p.id = o.resulting_observation_id
  where p.id::text like '76b66194%' and p.sold_date = '2026-11-15' and p.sale_price = 3.00
), d as (
  insert into public.price_review_decisions (observation_id, decision, decision_notes, reviewed_by)
  select t.obs, 'excluded', 'Wrong sold date entered (15 Nov). Excluded 16 Dec 2026 at Shamar''s request; listing sent back to Fast review to re-enter the date.', 'SP' from t returning 1
), x as (
  update public.price_observations p set match_status = 'excluded', is_verified = false, updated_at = now() from t where p.id = t.obs returning 1
), r as (
  update public.listing_outcomes o set resulting_observation_id = null, reviewed_by = null, reviewed_at = null,
    sold_price = null, sold_at = null,
    status = case when t.buying_format ilike '%offer%' then 'ambiguous' else 'sold_candidate' end,
    outcome_reason = coalesce(o.outcome_reason, '') || ' Reopened 16 Dec 2026: wrong sold date entered; re-enter price and date.',
    updated_at = now()
  from t where o.id = t.oid returning o.id
)
insert into public.listing_outcome_checks (outcome_id, provider, attempt_number, listing_state, http_status, detail, checked_at, raw_response)
select r.id, 'human review', 0, null, null, 'Reopened at Shamar''s request: wrong sold date entered.', now(), jsonb_build_object('reopened_by','SP','reason','bleach wrong date') from r;

-- 2. price_observations is unique on (source_id, external_id), so an excluded
--    sale would block re-confirming its listing. The six sales excluded today
--    (5 Saint Seiya wrong-volume, this Bleach one) had ':excluded-20261216'
--    appended to external_id; source_listing_url is unchanged for audit.
with ids as (
  select d.observation_id from public.price_review_decisions d
  where d.decision = 'excluded' and d.reviewed_by = 'SP' and d.created_at::date = '2026-12-16'
    and (d.decision_notes like 'Wrong volume: listing is Saint Seiya%' or d.decision_notes like 'Wrong sold date entered (15 Nov)%')
)
update public.price_observations p set external_id = p.external_id || ':excluded-20261216', updated_at = now()
from ids where p.id = ids.observation_id and p.match_status = 'excluded' and p.external_id not like '%:excluded-%';
