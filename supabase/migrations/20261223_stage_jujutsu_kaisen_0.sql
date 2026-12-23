-- Record of a live data change, applied 23 Dec 2026 at Shamar's request.
-- Jujutsu Kaisen 0 (the prequel volume) was missing from RAR in both languages.
-- Staged for human Catalogue review (pending_review; nothing published until
-- a person approves). Series "Jujutsu Kaisen", volume "0". No covers.
-- Japanese: 呪術廻戦 0 東京都立呪術高等専門学校, Shueisha Jump Comics, ISBN
--   9784088816722, released 4 Dec 2018 (MADB M522734 gives 2018-12; the day
--   is from Wikipedia's Jujutsu Kaisen 0 volume table).
-- English: VIZ Media, ISBN 9781974720149, released 5 Jan 2021 (Wikipedia;
--   Barnes & Noble and Simon & Schuster agree). Check digits verified.
with madb as (select id from public.sources where name = 'Manga DataBase (MADB export)' limit 1),
wiki as (select id from public.sources where name = 'Wikipedia (volume list)' limit 1),
v(src, ext, rec_url, human_url, human_label, title, publisher, lang, isbn, rel, fmt, note) as (values
  ('madb', 'madb-M522734', 'https://mediaarts-db.artmuseums.go.jp/id/M522734',
   'https://ndlsearch.ndl.go.jp/search?cs=bib&keyword=9784088816722', 'National Diet Library search (exact ISBN)',
   '呪術廻戦 0 東京都立呪術高等専門学校', 'Shueisha', 'Japanese', '9784088816722', date '2018-12-04', null,
   'Jujutsu Kaisen 0, Japanese Jump Comics edition (Dec 2018). SP owns a copy. Cover not set.'),
  ('wiki', 'wikipedia-jjk0-en', 'https://en.wikipedia.org/wiki/Jujutsu_Kaisen_0',
   'https://www.abebooks.com/servlet/SearchResults?isbn=9781974720149', 'AbeBooks search (exact ISBN)',
   'Jujutsu Kaisen 0', 'VIZ Media', 'English', '9781974720149', date '2021-01-05', 'Paperback',
   'Jujutsu Kaisen 0, VIZ Media English edition (Jan 2021). Cover not set.'))
insert into public.catalogue_import_queue (source_id, external_id, source_record_url, raw_payload, candidate_kind, candidate_title, candidate_series, candidate_volume_number, candidate_author, candidate_publisher, candidate_language, candidate_isbn_13, candidate_release_date, candidate_format, status)
select case when v.src = 'madb' then (select id from madb) else (select id from wiki) end,
  v.ext, v.rec_url,
  jsonb_build_object('human_readable_url', v.human_url, 'human_readable_url_label', v.human_label,
    'staff_request', jsonb_build_object('requested_by', 'SP', 'requested_at', now(), 'note', v.note)),
  'edition_candidate', v.title, 'Jujutsu Kaisen', '0', 'Gege Akutami', v.publisher, v.lang, v.isbn, v.rel, v.fmt, 'pending_review'
from v
where not exists (select 1 from public.manga_editions e where e.isbn_13 = v.isbn)
  and not exists (select 1 from public.catalogue_import_queue q where q.candidate_isbn_13 = v.isbn);
