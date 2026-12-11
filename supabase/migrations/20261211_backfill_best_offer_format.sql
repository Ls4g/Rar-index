-- 26 CompSniper-queued leads were classified by eBay's GetItem check as Best
-- Offer sales with a hidden accepted price, but were queued with no
-- buying_format, so Fast review (which looks for ambiguous + *OFFER*) never
-- showed them. The "Best Offer listing:" reason is only ever written when
-- eBay itself reported a Best Offer format (lib/listingOutcome.ts), so this
-- copies eBay's own answer onto the row. Nothing is verified or priced;
-- reviewed rows are untouched.
update public.listing_outcomes
   set buying_format = 'BEST_OFFER', updated_at = now()
 where status = 'ambiguous'
   and buying_format is null
   and outcome_reason like 'Best Offer listing:%'
   and reviewed_by is null
   and resulting_observation_id is null;
