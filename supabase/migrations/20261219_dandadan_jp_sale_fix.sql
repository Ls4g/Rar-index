-- Record of live data changes, applied 19 Dec 2026 at Shamar's request.
-- 1) A sold "Dandadan Vol.1 1st Printing Edition w/ OBI Manga Japan Comic 2021"
--    (observation e42d47f4-b210-4ced-bf1a-f45bc6061567) was verified by mistake
--    against the English VIZ Vol. 1. Sent back to needs_review through the
--    same apply_price_review function the review page uses (audit row by SP),
--    so it no longer counts toward the English edition's price.
-- 2) RAR had no Japanese Dandadan Vol. 1 to move it to, so one is staged for
--    review: Shueisha, Jump Comics+, ISBN 9784088825991, 4 Aug 2021 (Wikipedia
--    volume list; title, volume, publisher, imprint and 2021.8 date confirmed
--    on the National Diet Library record). The MADB export has no Dandadan
--    record before Vol. 12. Once approved, the sale is moved to it and its
--    match decided again by a person.
select public.apply_price_review('e42d47f4-b210-4ced-bf1a-f45bc6061567'::uuid, 'needs_review',
  'Undone at SP''s request (19 Dec 2026): verified by mistake against the English VIZ Vol. 1, but the listing is the Japanese Shueisha 1st printing with obi. To be moved to Dandadan Vol. 1 (Japanese, ISBN 9784088825991) once that edition is approved.', 'SP');

with s as (select id from public.sources where name = 'Wikipedia (volume list)' limit 1)
insert into public.catalogue_import_queue (source_id, external_id, source_record_url, raw_payload, candidate_kind, candidate_title, candidate_series, candidate_volume_number, candidate_author, candidate_publisher, candidate_language, candidate_isbn_13, candidate_release_date, candidate_format, status)
select (select id from s), 'isbn-9784088825991', 'https://en.wikipedia.org/wiki/List_of_Dandadan_chapters',
  jsonb_build_object('human_readable_url', 'https://ndlsearch.ndl.go.jp/search?cs=bib&keyword=9784088825991', 'human_readable_url_label', 'National Diet Library record (exact ISBN)',
    'staff_request', jsonb_build_object('requested_by', 'SP', 'requested_at', now(), 'note', 'Japanese Vol. 1 (Shueisha, Jump Comics+), needed for a sold 1st printing that was mis-verified against the English VIZ Vol. 1. ISBN and 4 Aug 2021 release from the Wikipedia volume list; title, volume, publisher, imprint and 2021.8 date confirmed on the NDL record. Cover not set.')),
  'edition_candidate', 'Dandadan, Vol. 1', 'Dandadan', '1', 'Yukinobu Tatsu', 'Shueisha', 'Japanese', '9784088825991', '2021-08-04', '新書判', 'pending_review'
where not exists (select 1 from public.manga_editions e where e.isbn_13 = '9784088825991')
  and not exists (select 1 from public.catalogue_import_queue q where q.candidate_isbn_13 = '9784088825991');
