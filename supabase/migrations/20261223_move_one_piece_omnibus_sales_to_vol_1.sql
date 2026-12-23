-- Record of a live data change, applied 23 Dec 2026 at Shamar's request.
-- 9 sales of the single English One Piece vol 1 (7 of them gold foil) had been
-- filed under the omnibus (vols 1-3). They are moved to the single volume and
-- sent back to needs_review for him to re-verify, as the Move-edition tool does.
do $$
declare moved integer;
begin
  with m(obs) as (values
    ('661a87ce-b877-45e5-8601-625efe634846'::uuid), ('609f3e37-66c2-46d7-941c-6fc87d421db8'),
    ('3a95edb1-ed48-4e45-b7ff-d96a1fa0de7a'), ('84ff39f0-ef6e-4bd9-94ee-955a28fa62ee'),
    ('09a42bbf-a82d-4d07-8582-6de92d1fd567'), ('a4761581-10c1-4a7e-9c1a-ea99fbd1578f'),
    ('60bde7e7-ec18-4abd-a70f-80004dcad4ef'), ('93e3e3bb-77cd-4ead-a736-a2f7a24a9827'),
    ('cddbde0c-8f34-495b-ac7a-d52d5a80f4f0')),
  d as (
    insert into public.price_review_decisions (observation_id, decision, decision_notes, reviewed_by)
    select m.obs, 'needs_review', 'Moved from the One Piece omnibus (vols 1-3) to the single English vol 1 at Shamar''s request: the listing is for the single volume. Awaiting re-verification. 23 Dec 2026.', 'SP' from m
    returning observation_id
  )
  update public.price_observations p
  set edition_id = '816516fa-d79d-4e02-ba24-d32e9d75dd31', match_status = 'needs_review', is_verified = false, updated_at = now()
  from m where p.id = m.obs and p.edition_id = 'e4e12823-d3a9-4f53-bc27-afc119575500' and p.match_status = 'verified_match';
  get diagnostics moved = row_count;
  if moved <> 9 then raise exception 'Expected 9 sales, found %; nothing changed.', moved; end if;
end $$;
