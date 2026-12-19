-- Record of a live data change, applied 19 Dec 2026 at Shamar's request.
-- Moves the Japanese Dandadan 1st-printing sale (observation e42d47f4-...)
-- from the English VIZ Vol. 1 to the newly approved Japanese Shueisha Vol. 1
-- (ISBN 9784088825991), mirroring lib/editionMove.ts: only while still
-- needs_review and unverified, with an audit row by SP. The sale still needs
-- its own match decision on the new edition.
with mv as (
  update public.price_observations set edition_id = '4a54d631-734c-46af-8b0e-a85b100dc8a6', updated_at = now()
  where id = 'e42d47f4-b210-4ced-bf1a-f45bc6061567' and edition_id = '569df7b4-ea29-4c54-a7c7-a72602ec8f50'
    and match_status = 'needs_review' and not is_verified
  returning id
)
insert into public.price_review_decisions (observation_id, decision, decision_notes, reviewed_by)
select id, 'needs_review', 'Moved from Dandadan, Vol. 1 (English, VIZ Media) to Dandadan, Vol. 1 (Japanese, Shueisha, ISBN 9784088825991) by SP; still awaiting its match decision.', 'SP'
from mv;
