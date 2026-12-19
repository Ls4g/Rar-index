-- Record of live data changes, applied 19 Dec 2026 at Shamar's request.
-- Two English VIZ Dandadan Vol. 2 sales (observations 1b44aa2c-... and
-- 1da2fcf0-...) were verified in fast review against the Japanese Shueisha
-- Vol. 2 by mistake. Sent back to needs_review via apply_price_review (audit
-- by SP), then moved to the English VIZ Vol. 2 (16a4b059-...) with an audit
-- row, mirroring lib/editionMove.ts. They await a fresh match decision.
select public.apply_price_review(id, 'needs_review', 'Approval undone at SP''s request (19 Dec 2026): English VIZ copy verified against the Japanese Vol. 2 by mistake in fast review.', 'SP')
from unnest(array['1b44aa2c-d30e-4da6-90d9-37c8c6042692', '1da2fcf0-1826-4d79-91e1-6220ef8db360']::uuid[]) id;

with mv as (
  update public.price_observations o set edition_id = '16a4b059-67ba-4968-adc7-61e6f6e562d6', updated_at = now()
  where o.id in ('1b44aa2c-d30e-4da6-90d9-37c8c6042692', '1da2fcf0-1826-4d79-91e1-6220ef8db360')
    and o.match_status = 'needs_review' and not o.is_verified
  returning o.id
)
insert into public.price_review_decisions (observation_id, decision, decision_notes, reviewed_by)
select id, 'needs_review', 'Moved from Dandadan, Vol. 2 (Japanese, Shueisha) to Dandadan, Vol. 2 (English, VIZ Media) by SP; still awaiting its match decision.', 'SP'
from mv;
