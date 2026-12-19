-- Record of live data changes, applied 19 Dec 2026 at Shamar's request.
-- A check of the 109 sales verified on 19 Dec flagged 7 whose listing title
-- contradicts the edition they were verified on. All 7 sent back to
-- needs_review via apply_price_review (audit by SP); 5 then moved to the
-- edition the listing names, mirroring lib/editionMove.ts (audit row each).
-- They await a fresh match decision in Decisions -> Sales.
--   88c4cb48 AC Vol.1 w/ OBI Japan Comic   EN Vol 1 -> JP Vol 1
--   7fbd25b4 AC Vol.3 w/ OBI Japan Comic   EN Vol 3 -> JP Vol 3
--   a74d463f AC Vol.5 1st print w/ OBI     EN Vol 5 -> unverified only (no JP Vol 5 on RAR)
--   51902e21 Gantz "Vol. 34", photo Vol 18 EN Vol 18 -> unverified only (volume sold unknown)
--   64dac7ec Slam Dunk "Vol.2" 1991 1st    JP Vol 1 -> JP Vol 2
--   dbe69e4c BGS 8.0 YuYu Vol.1 Jump Comics EN Vol 1 -> JP Vol 1
--   2becde74 Dandadan Vol 1 (1st, English) JP Vol 1 -> EN Vol 1
select public.apply_price_review(v.id, 'needs_review', 'Approval undone at SP''s request (19 Dec 2026): ' || v.n, 'SP')
from (values
  ('88c4cb48-ab54-4052-95a2-b55c494ee919'::uuid, 'Japanese Shueisha copy (w/ OBI, Japan Comic) verified against the English Vol. 1 by mistake.'),
  ('7fbd25b4-56ce-45e6-b475-09b922a28b5e'::uuid, 'Japanese Shueisha copy (w/ OBI, Japan Comic) verified against the English Vol. 3 by mistake.'),
  ('a74d463f-83b3-4ade-ab66-33dde9552bb5'::uuid, 'Japanese Shueisha copy (w/ OBI, Japan Comic) verified against the English Vol. 5 by mistake; RAR has no Japanese Vol. 5 yet.'),
  ('51902e21-dfc5-44c7-a57d-64394f626968'::uuid, 'Title says Vol. 34 but the photo shows Vol. 18 and it was verified as Vol. 18; which volume sold cannot be established.'),
  ('64dac7ec-5447-4b34-9269-26e88dfc1070'::uuid, 'Title says Vol. 2 (1991 1st printing, Japan Comic) but it was verified against the Japanese Vol. 1.'),
  ('dbe69e4c-16ef-4efa-af77-d98def8d189b'::uuid, 'Graded (BGS 8.0) Japanese Jump Comics copy verified against the English Vol. 1 by mistake.'),
  ('2becde74-5157-41b7-b57e-5a5a5a71c2bc'::uuid, 'English 1st-print copy verified against the Japanese Vol. 1 by mistake.')) v(id, n);

with m(id, series, lang, vol, from_label) as (values
  ('88c4cb48-ab54-4052-95a2-b55c494ee919'::uuid, 'Assassination Classroom', 'Japanese', '1', 'Assassination Classroom, Vol. 1 (English)'),
  ('7fbd25b4-56ce-45e6-b475-09b922a28b5e'::uuid, 'Assassination Classroom', 'Japanese', '3', 'Assassination Classroom, Vol. 3 (English)'),
  ('64dac7ec-5447-4b34-9269-26e88dfc1070'::uuid, 'Slam Dunk', 'Japanese', '2', 'Slam Dunk, Vol. 1 (Japanese)'),
  ('dbe69e4c-16ef-4efa-af77-d98def8d189b'::uuid, 'YuYu Hakusho', 'Japanese', '1', 'YuYu Hakusho, Vol. 1 (English)'),
  ('2becde74-5157-41b7-b57e-5a5a5a71c2bc'::uuid, 'Dandadan', 'English', '1', 'Dandadan, Vol. 1 (Japanese)')),
t as (
  select m.*, e.id ed, e.series || ', Vol. ' || e.volume_number || ' (' || e.language || ', ' || e.publisher || ')' to_label
  from m join lateral (select * from public.manga_editions e where e.series = m.series and e.language = m.lang and e.volume_number = m.vol
    and e.is_verified and e.printing_of_edition_id is null order by e.created_at limit 1) e on true
),
mv as (
  update public.price_observations o set edition_id = t.ed, updated_at = now()
  from t where o.id = t.id and o.match_status = 'needs_review' and not o.is_verified
  returning o.id, t.from_label, t.to_label
)
insert into public.price_review_decisions (observation_id, decision, decision_notes, reviewed_by)
select id, 'needs_review', 'Moved from ' || from_label || ' to ' || to_label || ' by SP; still awaiting its match decision.', 'SP'
from mv;
