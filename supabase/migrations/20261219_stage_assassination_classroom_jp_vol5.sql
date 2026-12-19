-- Record of a live data change, applied 19 Dec 2026 at Shamar's request.
-- Stages the Japanese Assassination Classroom Vol. 5 (Shueisha, JUMP COMICS,
-- ISBN 9784088707693, 9 Jul 2013) for review, so the sold 1st-printing copy
-- with obi (observation a74d463f-...) that was mis-verified against the
-- English Vol. 5 can be moved to it. From the MADB export (M390277), earliest
-- edition of the original label; the 2018 Jump Remix reissue is a different
-- edition and was not used. pending_review; a person approves it.
with madb as (select id from public.sources where name = 'Manga DataBase (MADB export)' limit 1)
insert into public.catalogue_import_queue (source_id, external_id, source_record_url, raw_payload, candidate_kind, candidate_title, candidate_series, candidate_volume_number, candidate_author, candidate_publisher, candidate_language, candidate_isbn_13, candidate_release_date, candidate_format, status)
select (select id from madb), 'madb-M390277', 'https://mediaarts-db.artmuseums.go.jp/id/M390277',
  jsonb_build_object('human_readable_url', 'https://ndlsearch.ndl.go.jp/search?cs=bib&keyword=9784088707693', 'human_readable_url_label', 'National Diet Library search (exact ISBN)',
    'madb_id', 'M390277', 'madb_label', '暗殺教室 5', 'madb_brand', 'JUMP COMICS',
    'staff_request', jsonb_build_object('requested_by', 'SP', 'requested_at', now(), 'note', 'Japanese Vol. 5, needed for a sold 1st-printing copy with obi that was mis-verified against the English Vol. 5. MADB export, original label (JUMP COMICS), earliest edition; the 2018 Jump Remix reissue is a different edition. Cover not set.')),
  'edition_candidate', '暗殺教室 5', 'Assassination Classroom', '5', 'Yusei Matsui', 'Shueisha', 'Japanese', '9784088707693', '2013-07-09'::date, null, 'pending_review'
where not exists (select 1 from public.manga_editions where isbn_13 = '9784088707693')
  and not exists (select 1 from public.catalogue_import_queue where candidate_isbn_13 = '9784088707693');

-- Withdrawn the same day at Shamar's request (not adding Vol. 5 for now):
-- the staged row is marked rejected, with an audit row by SP.
with upd as (
  update public.catalogue_import_queue set status = 'rejected', reviewed_by = 'SP', reviewed_at = now(),
    review_notes = 'Withdrawn at SP''s request (19 Dec 2026): not adding the Japanese Vol. 5 for now.', updated_at = now()
  where candidate_isbn_13 = '9784088707693' and status = 'pending_review'
  returning id
)
insert into public.catalogue_review_decisions (catalogue_import_id, decision, decision_notes, reviewed_by)
select id, 'rejected', 'Withdrawn at SP''s request (19 Dec 2026): not adding the Japanese Vol. 5 for now.', 'SP'
from upd;
