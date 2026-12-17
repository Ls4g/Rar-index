-- Record of a live data change, applied 16 Dec 2026 at Shamar's request.
-- Staged the 7 English vols 2-3 missing from the vols 1-3 pricing checklist for
-- human Catalogue review (pending_review; nothing published until approved):
-- Demon Slayer 2-3, Jujutsu Kaisen 3, Slam Dunk 2-3 (VIZ), Initial D 2-3
-- (TokyoPop). ISBN, publisher and date from Anime News Network's release
-- database or a bookshop listing; each is the same original run as RAR's Vol 1
-- edition, whose series, publisher, author and format are copied. Each row
-- links a labelled exact-ISBN AbeBooks search. No covers set.
-- Adds the source 'Anime News Network (releases)' (catalog, trust tier 3).
with src as (
  insert into public.sources (name, base_url, source_type, trust_tier, notes)
  select 'Anime News Network (releases)', 'https://www.animenewsnetwork.com', 'catalog', 3, 'Release database with ISBN-13, distributor and date per volume. Cross-checked against bookshop listings.'
  where not exists (select 1 from public.sources where name = 'Anime News Network (releases)')
  returning id
), s as (select id from src union all select id from public.sources where name = 'Anime News Network (releases)'),
v(series_like, vol, title, isbn, rel, url) as (values
  ('Demon Slayer%', '2', 'Demon Slayer: Kimetsu no Yaiba, Vol. 2', '9781974700530', '2018-09-04'::date, 'https://www.tatteredcover.com/products/9781974700530'),
  ('Demon Slayer%', '3', 'Demon Slayer: Kimetsu no Yaiba, Vol. 3', '9781974700547', '2018-11-06'::date, 'https://www.animenewsnetwork.com/encyclopedia/releases.php?id=35584'),
  ('Jujutsu Kaisen%', '3', 'Jujutsu Kaisen, Vol. 3', '9781974710041', '2020-04-07'::date, 'https://www.animenewsnetwork.com/encyclopedia/releases.php?id=38692'),
  ('Slam Dunk%', '2', 'Slam Dunk, Vol. 2', '9781421519845', '2009-02-03'::date, 'https://animenewsnetwork.com/encyclopedia/releases.php?id=12547'),
  ('Slam Dunk%', '3', 'Slam Dunk, Vol. 3', '9781421519852', '2009-04-07'::date, 'https://animenewsnetwork.com/encyclopedia/releases.php?id=13561'),
  ('Initial D%', '2', 'Initial D, Vol. 2', '9781591820352', '2002-07-16'::date, 'https://www.animenewsnetwork.com/encyclopedia/releases.php?id=6682'),
  ('Initial D%', '3', 'Initial D, Vol. 3', '9781591820369', '2002-10-22'::date, 'https://www.animenewsnetwork.com/encyclopedia/releases.php?id=6683')),
base as (
  select distinct on (v.isbn) v.*, e.series, e.publisher, e.author, e.format
  from v join public.manga_editions e on e.series ilike v.series_like and e.language = 'English' and e.volume_number = '1' and e.is_verified and e.printing_of_edition_id is null
  order by v.isbn, e.created_at
)
insert into public.catalogue_import_queue (source_id, external_id, source_record_url, raw_payload, candidate_kind, candidate_title, candidate_series, candidate_volume_number, candidate_author, candidate_publisher, candidate_language, candidate_isbn_13, candidate_release_date, candidate_format, status)
select (select id from s limit 1), 'isbn-' || b.isbn, b.url,
  jsonb_build_object(
    'human_readable_url', 'https://www.abebooks.com/servlet/SearchResults?isbn=' || b.isbn,
    'human_readable_url_label', 'AbeBooks exact-ISBN search',
    'staff_request', jsonb_build_object('requested_by', 'SP', 'requested_at', now(), 'note', 'Missing English vol 2-3 from the vols 1-3 pricing checklist. ISBN, publisher and date from Anime News Network releases / bookshop listings; same original run as the RAR Vol 1 edition. Series, publisher and author copied from that Vol 1. Cover not set.')),
  'edition_candidate', b.title, b.series, b.vol, b.author, b.publisher, 'English', b.isbn, b.rel, coalesce(b.format, 'Paperback'), 'pending_review'
from base b
where not exists (select 1 from public.manga_editions e where e.isbn_13 = b.isbn)
  and not exists (select 1 from public.catalogue_import_queue q where q.candidate_isbn_13 = b.isbn);
