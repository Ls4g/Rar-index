-- Record of a live data change, applied 23 Dec 2026 at Shamar's request.
-- Follow-up to 20261223_jump_comics_city_hunter_saint_seiya_hide_kinnikuman:
-- Shamar approved the Jump Comics vol 1s, and confirmed every sale he logs is
-- the Jump Comics edition. The 3 sales on the bunko vol 1s (City Hunter 2,
-- Saint Seiya 1) are moved to the Jump Comics vol 1 and sent back to
-- needs_review for him to re-verify (price_review_decisions row each), as the
-- Move-edition tool does. Then the two bunko vol 1s are hidden
-- (is_verified=false), as RAR tracks the Jump Comics edition for both series.
with m(obs, to_isbn) as (values
  ('a48fc993-7dd2-4ff6-8f84-bfdbf078788d'::uuid, '9784088523811'),
  ('03c503a2-f274-4565-b398-552ea672e3f3'::uuid, '9784088523811'),
  ('bc8b8413-f850-44fb-9ab4-176a8127e6d9'::uuid, '9784088517544')),
t as (
  select m.obs, e.id as to_id from m join public.manga_editions e on e.isbn_13 = m.to_isbn
), d as (
  insert into public.price_review_decisions (observation_id, decision, decision_notes, reviewed_by)
  select t.obs, 'needs_review', 'Moved from the bunko vol 1 to the Jump Comics vol 1 (Shamar: every sale he logs is the Jump Comics edition); awaiting re-verification. 23 Dec 2026.', 'SP'
  from t returning observation_id
)
update public.price_observations p set edition_id = t.to_id, match_status = 'needs_review', is_verified = false, updated_at = now()
from t where p.id = t.obs;

update public.manga_editions set is_verified = false, updated_at = now()
where isbn_13 in ('9784086171618', '9784086176507') and is_verified;
