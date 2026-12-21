-- Record of a live data change (applied in the Supabase SQL editor, 21 Dec 2026).
-- Dragon Ball, Vol. 1: The Monkey King, VIZ 2000 1st edition (ISBN 9781569314951)
-- showed the 2003 Shonen Jump Graphic Novel (2nd edition, ISBN 9781569319208)
-- cover from Open Library. Removed at SP's request, audited, and set back to
-- "missing" so the cover scan looks for the real first-edition cover.
with prev as (
  select id, cover_verification_status s, cover_image_url u, cover_source_url su, cover_source_name sn
  from manga_editions where id = '854f3761-0958-43cd-a24b-e517793c1e6e' and cover_verification_status = 'verified'
), ins as (
  insert into cover_review_decisions (edition_id, previous_status, decision, cover_image_url, cover_source_url, cover_source_name,
    decision_notes, reviewed_by, previous_cover_image_url, previous_cover_source_url, previous_cover_source_name)
  select id, s, 'rejected', null, null, null,
    'Wrong edition: Open Library image shows the 2003 Shonen Jump Graphic Novel (2nd edition) cover, not the 2000 VIZ 1st edition. Removed at SP''s request; back to missing so the cover scan looks again.',
    'SP', u, su, sn from prev returning 1
)
update manga_editions set cover_verification_status = 'missing', cover_image_url = null, cover_source_url = null,
  cover_source_name = null, cover_verified_at = null, updated_at = now()
where id in (select id from prev);
