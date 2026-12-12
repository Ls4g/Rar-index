-- Record of a live correction, applied 12 Dec 2026 at Shamar's request:
-- three Berserk sales typed in Fast review from ebay.co.uk sold pages were
-- saved as USD because the currency box defaulted to USD. Corrected to GBP,
-- with a price_review_decisions audit row each. Prices unchanged.
with ids(id) as (values ('0279fd9d-07ca-4a35-ba9a-58a922cc45f3'::uuid), ('3bf4324a-e404-4f4c-be2e-4052f1bcb9f5'::uuid), ('3e85baf9-2461-4114-8293-171a88f6fa93'::uuid)),
p as (update public.price_observations p set currency = 'GBP' from ids where p.id = ids.id and p.currency = 'USD' returning p.id),
o as (update public.listing_outcomes o set sold_currency = 'GBP', updated_at = now() from p where o.resulting_observation_id = p.id returning o.id)
insert into public.price_review_decisions (observation_id, decision, decision_notes, reviewed_by)
select p.id, 'verified_match', 'Currency corrected USD to GBP at Shamar''s request: the price was typed from the ebay.co.uk sold page in pounds; the currency box had been left on USD.', 'SP' from p;
