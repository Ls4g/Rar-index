-- Record of a live data change, applied 21 Dec 2026 at Shamar's request.
-- Staged Sailor Moon's original English release (Mixx Entertainment /
-- Tokyopop, 1998-2001) for Catalogue review: Sailor Moon 1-11, Sailor Moon
-- SuperS 1-4 and Sailor Moon StarS 1-3 (Japanese volumes 1-18). 18 rows.
-- ISBNs and dates from Wikipedia's volume list, check digits verified; Open
-- Library confirms Sailor Moon 1 (9781892213013), SuperS 1 (9781892213129,
-- Pocket Mixx) and StarS 1 (9781892213488). Open Library dates vol 1 to April
-- 1998 where Wikipedia says 1 Dec 1998: Wikipedia's date is staged; check it.
-- Kodansha 2011 edition not staged yet (ISBNs still to be sourced).
with s as (select id from public.sources where name = 'Wikipedia (volume list)' limit 1),
base(series, vol, isbn, rel) as (values
  ('Sailor Moon', '1', '9781892213013', date '1998-12-01'),
  ('Sailor Moon', '2', '9781892213051', date '1998-12-24'),
  ('Sailor Moon', '3', '9781892213068', date '1999-05-21'),
  ('Sailor Moon', '4', '9781892213150', date '1999-09-14'),
  ('Sailor Moon', '5', '9781892213204', date '1999-09-28'),
  ('Sailor Moon', '6', '9781892213358', date '2000-02-08'),
  ('Sailor Moon', '7', '9781892213426', date '2000-06-06'),
  ('Sailor Moon', '8', '9781892213471', date '2000-12-05'),
  ('Sailor Moon', '9', '9781892213686', date '2001-04-17'),
  ('Sailor Moon', '10', '9781892213983', date '2001-07-10'),
  ('Sailor Moon', '11', '9781892213990', date '2001-10-15'),
  ('Sailor Moon SuperS', '1', '9781892213129', date '1999-03-16'),
  ('Sailor Moon SuperS', '2', '9781892213242', date '1999-09-21'),
  ('Sailor Moon SuperS', '3', '9781892213266', date '2000-01-11'),
  ('Sailor Moon SuperS', '4', '9781892213396', date '2000-08-15'),
  ('Sailor Moon StarS', '1', '9781892213488', date '2001-03-13'),
  ('Sailor Moon StarS', '2', '9781892213709', date '2001-06-19'),
  ('Sailor Moon StarS', '3', '9781892213976', date '2001-09-18'))
insert into public.catalogue_import_queue (source_id, external_id, source_record_url, raw_payload, candidate_kind, candidate_title, candidate_series, candidate_volume_number, candidate_author, candidate_publisher, candidate_language, candidate_isbn_13, candidate_release_date, candidate_format, status)
select (select id from s), 'isbn-' || b.isbn, 'https://en.wikipedia.org/wiki/List_of_Sailor_Moon_chapters',
  jsonb_build_object(
    'human_readable_url', 'https://www.abebooks.com/servlet/SearchResults?isbn=' || b.isbn,
    'human_readable_url_label', 'AbeBooks exact-ISBN search',
    'staff_request', jsonb_build_object('requested_by', 'SP', 'requested_at', now(), 'note', 'Original English release (Mixx Entertainment / Tokyopop, 1998-2001). ISBN and release date from the Wikipedia volume list (check digit verified); Sailor Moon 1, SuperS 1 and StarS 1 confirmed on Open Library. Cover not set.')),
  'edition_candidate', b.series || ', Vol. ' || b.vol, b.series, b.vol, 'Naoko Takeuchi', 'Tokyopop (Mixx)', 'English', b.isbn, b.rel, 'Paperback', 'pending_review'
from base b
where not exists (select 1 from public.manga_editions e where e.isbn_13 = b.isbn)
  and not exists (select 1 from public.catalogue_import_queue q where q.candidate_isbn_13 = b.isbn);

-- Kodansha Comics 2011-2013 edition (Pretty Guardian Sailor Moon, 12 vols),
-- same series name as the Tokyopop run, told apart by publisher and title.
-- ISBN and print release date from each volume's page on kodansha.us (the
-- publisher), check digits verified. The 2 Short Stories volumes not staged.
with s as (select id from public.sources where name = 'Kodansha USA' limit 1),
base(vol, isbn, rel) as (values
  ('1', '9781935429746', date '2011-09-13'),
  ('2', '9781935429753', date '2011-11-15'),
  ('3', '9781935429760', date '2012-01-17'),
  ('4', '9781612620008', date '2012-03-13'),
  ('5', '9781612620015', date '2012-05-08'),
  ('6', '9781612620022', date '2012-07-10'),
  ('7', '9781612620039', date '2012-09-11'),
  ('8', '9781612620046', date '2012-10-30'),
  ('9', '9781612620053', date '2013-01-29'),
  ('10', '9781612620060', date '2013-03-26'),
  ('11', '9781612620077', date '2013-05-21'),
  ('12', '9781612620084', date '2013-07-16'))
insert into public.catalogue_import_queue (source_id, external_id, source_record_url, raw_payload, candidate_kind, candidate_title, candidate_series, candidate_volume_number, candidate_author, candidate_publisher, candidate_language, candidate_isbn_13, candidate_release_date, candidate_format, status)
select (select id from s), 'isbn-' || b.isbn, 'https://kodansha.us/series/pretty-guardian-sailor-moon/volume-' || b.vol || '/',
  jsonb_build_object(
    'human_readable_url', 'https://www.abebooks.com/servlet/SearchResults?isbn=' || b.isbn,
    'human_readable_url_label', 'AbeBooks exact-ISBN search',
    'staff_request', jsonb_build_object('requested_by', 'SP', 'requested_at', now(), 'note', 'Kodansha Comics 2011-2013 edition (Pretty Guardian Sailor Moon, 12 volumes). ISBN, print release date and format from each volume page on kodansha.us (check digit verified). Cover not set.')),
  'edition_candidate', 'Pretty Guardian Sailor Moon, Vol. ' || b.vol, 'Sailor Moon', b.vol, 'Naoko Takeuchi', 'Kodansha Comics', 'English', b.isbn, b.rel, 'Paperback', 'pending_review'
from base b
where not exists (select 1 from public.manga_editions e where e.isbn_13 = b.isbn)
  and not exists (select 1 from public.catalogue_import_queue q where q.candidate_isbn_13 = b.isbn);
