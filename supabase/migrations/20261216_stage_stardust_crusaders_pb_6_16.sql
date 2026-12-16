-- Record of a live data change, applied 16 Dec 2026 at Shamar's request.
--
-- Staged VIZ's 2005-10 JoJo Part 3: Stardust Crusaders paperbacks, vols 6-16,
-- for human Catalogue review (status pending_review). Nothing is published
-- until staff approve. RAR already had vols 1-5.
-- ISBNs and release dates come from the English Wikipedia volume table; its
-- vols 1-5 match RAR's existing records exactly, vol 6 was cross-checked on
-- AbeBooks/Amazon, and every ISBN-13 check digit was verified. Each row links a
-- labelled exact-ISBN AbeBooks search for reviewers. No cover is set.
-- Adds the source 'Wikipedia (volume list)' (community, trust tier 4).
with src as (
  insert into public.sources (name, base_url, source_type, trust_tier, notes)
  select 'Wikipedia (volume list)', 'https://en.wikipedia.org', 'community', 4, 'Volume tables with ISBNs. Community-edited: a lead for staff, cross-check before approving.'
  where not exists (select 1 from public.sources where name = 'Wikipedia (volume list)')
  returning id
), s as (select id from src union all select id from public.sources where name = 'Wikipedia (volume list)'),
v(vol, isbn, rel) as (values (6,'9781421506555','2006-12-05'::date),(7,'9781421510781','2007-04-03'::date),(8,'9781421510798','2007-08-07'::date),(9,'9781421510804','2007-12-04'::date),(10,'9781421510811','2008-04-01'::date),(11,'9781421516325','2009-04-07'::date),(12,'9781421516332','2009-08-04'::date),(13,'9781421524061','2009-12-01'::date),(14,'9781421524078','2010-04-06'::date),(15,'9781421524085','2010-08-03'::date),(16,'9781421530840','2010-12-07'::date))
insert into public.catalogue_import_queue (source_id, external_id, source_record_url, raw_payload, candidate_kind, candidate_title, candidate_series, candidate_volume_number, candidate_author, candidate_publisher, candidate_language, candidate_isbn_13, candidate_release_date, candidate_format, status)
select (select id from s limit 1), 'wikipedia-stardust-crusaders-en-pb-' || v.vol, 'https://en.wikipedia.org/wiki/Stardust_Crusaders',
  jsonb_build_object(
    'human_readable_url', 'https://www.abebooks.com/servlet/SearchResults?isbn=' || v.isbn,
    'human_readable_url_label', 'AbeBooks exact-ISBN search',
    'imprint', 'Shonen Jump Advanced',
    'japanese_volume', v.vol + 12,
    'staff_request', jsonb_build_object('requested_by', 'SP', 'requested_at', now(), 'note', 'Completes VIZ 2005-10 Part 3 paperback run (RAR has vols 1-5). ISBN from Wikipedia volume table; vols 1-5 there match RAR records exactly; vol 6 cross-checked on AbeBooks/Amazon. Cover not set: source one in cover review.')),
  'edition_candidate',
  'JoJo''s Bizarre Adventure Part 3: Stardust Crusaders, Vol. ' || v.vol,
  'JoJo''s Bizarre Adventure: Stardust Crusaders', v.vol::text, 'Hirohiko Araki', 'VIZ Media', 'English', v.isbn, v.rel, 'Paperback', 'pending_review'
from v
where not exists (select 1 from public.manga_editions e where e.isbn_13 = v.isbn)
  and not exists (select 1 from public.catalogue_import_queue q where q.candidate_isbn_13 = v.isbn);
