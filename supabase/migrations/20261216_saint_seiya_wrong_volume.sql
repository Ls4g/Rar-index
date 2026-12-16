-- Record of a live data change, applied 16 Dec 2026 at Shamar's request.
-- Five Saint Seiya listings for Vols 2-6 were confirmed as sales on RAR's only
-- Saint Seiya edition (Japanese Vol 1) by mistake. Each sale was excluded
-- (match_status excluded, not deleted) with a price_review_decisions row, and
-- its listing went back to Fast review as a sold candidate with an audit row.
with t as (
  select o.id oid, o.resulting_observation_id obs, o.sold_price, o.buying_format
  from public.listing_outcomes o join public.manga_editions e on e.id = o.edition_id
  where e.series ilike 'saint seiya%' and e.language = 'Japanese' and e.volume_number = '1'
    and o.reviewed_by = 'SP' and o.reviewed_at between '2026-12-16 11:50+00' and '2026-12-16 12:00+00'
    and o.resulting_observation_id is not null
    and o.listing_title ~* 'vol(ume)?\.? ?[2-6]\M'
), d as (
  insert into public.price_review_decisions (observation_id, decision, decision_notes, reviewed_by)
  select t.obs, 'excluded', 'Wrong volume: listing is Saint Seiya Vol 2-6, confirmed on Vol 1 by mistake (RAR only has Vol 1). Excluded 16 Dec 2026 at Shamar''s request; listing sent back to Fast review.', 'SP'
  from t returning observation_id
), x as (
  update public.price_observations p set match_status = 'excluded', is_verified = false, updated_at = now()
  from t where p.id = t.obs returning p.id
), r as (
  update public.listing_outcomes o set
    resulting_observation_id = null, reviewed_by = null, reviewed_at = null,
    status = case when t.sold_price is not null then 'sold_candidate' when t.buying_format ilike '%offer%' then 'ambiguous' else o.status end,
    outcome_reason = coalesce(o.outcome_reason, '') || ' Reopened 16 Dec 2026: confirmed on Vol 1 by mistake; the listing is a different volume.',
    updated_at = now()
  from t where o.id = t.oid returning o.id
)
insert into public.listing_outcome_checks (outcome_id, provider, attempt_number, listing_state, http_status, detail, checked_at, raw_response)
select r.id, 'human review', 0, null, null, 'Reopened at Shamar''s request: wrong-volume sale on Saint Seiya Vol 1 excluded.', now(), jsonb_build_object('reopened_by','SP','reason','saint seiya wrong volume')
from r;
