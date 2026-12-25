-- Record of a live data change, applied 25 Dec 2026 at Shamar's request.
-- 20th Century Boys, VIZ Media English singles, vols 4-22 (complete; vols 1-3
-- were staged on 23 Dec). Pending Catalogue review. ISBN and English release
-- date from Wikipedia's 20th Century Boys volume list (page wikitext); check
-- digits verified, no gaps or duplicates. The two-volume sequel 21st Century
-- Boys is a separate series and is not staged here. No covers.
with s as (select id from public.sources where name = 'Wikipedia (volume list)' limit 1),
v(vol, isbn, rel) as (values
  ('4', '9781421519234', date '2009-08-18'),
  ('5', '9781421523408', date '2009-10-20'),
  ('6', '9781421523415', date '2009-12-15'),
  ('7', '9781421523422', date '2010-02-16'),
  ('8', '9781421523439', date '2010-05-25'),
  ('9', '9781421523446', date '2010-06-15'),
  ('10', '9781421523453', date '2010-08-17'),
  ('11', '9781421523460', date '2010-10-19'),
  ('12', '9781421523651', date '2010-12-21'),
  ('13', '9781421535319', date '2011-02-15'),
  ('14', '9781421535326', date '2011-04-19'),
  ('15', '9781421535333', date '2011-06-21'),
  ('16', '9781421535340', date '2011-08-09'),
  ('17', '9781421535357', date '2011-10-11'),
  ('18', '9781421535364', date '2011-12-20'),
  ('19', '9781421535371', date '2012-02-21'),
  ('20', '9781421535388', date '2012-04-17'),
  ('21', '9781421535395', date '2012-07-17'),
  ('22', '9781421542775', date '2012-09-18'))
insert into public.catalogue_import_queue (source_id, external_id, source_record_url, raw_payload, candidate_kind, candidate_title, candidate_series, candidate_volume_number, candidate_author, candidate_publisher, candidate_language, candidate_isbn_13, candidate_release_date, candidate_format, status)
select (select id from s), 'wikipedia-' || v.isbn, 'https://en.wikipedia.org/wiki/List_of_20th_Century_Boys_chapters',
  jsonb_build_object('human_readable_url', 'https://www.abebooks.com/servlet/SearchResults?isbn=' || v.isbn, 'human_readable_url_label', 'AbeBooks search (exact ISBN)',
    'staff_request', jsonb_build_object('requested_by', 'SP', 'requested_at', now(), 'note', 'Rest of the English run, complete. Cover not set.')),
  'edition_candidate', '20th Century Boys, Vol. ' || v.vol, '20th Century Boys', v.vol, 'Naoki Urasawa', 'VIZ Media', 'English', v.isbn, v.rel, 'Paperback', 'pending_review'
from v
where not exists (select 1 from public.manga_editions e where e.isbn_13 = v.isbn)
  and not exists (select 1 from public.catalogue_import_queue q where q.candidate_isbn_13 = v.isbn);

-- Also at Shamar's request: the two-volume sequel 21st Century Boys (VIZ Media,
-- 2013), which finishes the story, as its own series. Same source; check
-- digits verified.
with s as (select id from public.sources where name = 'Wikipedia (volume list)' limit 1),
v(vol, isbn, rel) as (values ('1', '9781421543260', date '2013-01-15'), ('2', '9781421543277', date '2013-03-19'))
insert into public.catalogue_import_queue (source_id, external_id, source_record_url, raw_payload, candidate_kind, candidate_title, candidate_series, candidate_volume_number, candidate_author, candidate_publisher, candidate_language, candidate_isbn_13, candidate_release_date, candidate_format, status)
select (select id from s), 'wikipedia-' || v.isbn, 'https://en.wikipedia.org/wiki/List_of_20th_Century_Boys_chapters',
  jsonb_build_object('human_readable_url', 'https://www.abebooks.com/servlet/SearchResults?isbn=' || v.isbn, 'human_readable_url_label', 'AbeBooks search (exact ISBN)',
    'staff_request', jsonb_build_object('requested_by', 'SP', 'requested_at', now(), 'note', 'Two-volume sequel that finishes 20th Century Boys. Cover not set.')),
  'edition_candidate', '21st Century Boys, Vol. ' || v.vol, '21st Century Boys', v.vol, 'Naoki Urasawa', 'VIZ Media', 'English', v.isbn, v.rel, 'Paperback', 'pending_review'
from v
where not exists (select 1 from public.manga_editions e where e.isbn_13 = v.isbn)
  and not exists (select 1 from public.catalogue_import_queue q where q.candidate_isbn_13 = v.isbn);
