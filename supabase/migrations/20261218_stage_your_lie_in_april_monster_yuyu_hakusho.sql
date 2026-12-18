-- Record of a live data change, applied 18 Dec 2026 at Shamar's request.
-- Staged three finished English runs new to RAR for human Catalogue review
-- (pending_review; nothing published until a person approves):
-- Your Lie in April 1-11 (Kodansha Comics), Monster 1-18 (VIZ Media original
-- release, not the Perfect Edition), YuYu Hakusho 1-19 (VIZ Media). 48 rows.
-- ISBN-13 and English release date from Wikipedia's volume lists (page
-- wikitext); every check digit verified (Monster/YuYu ISBN-10s converted).
-- RAR had no English volume of these to check against, so the first and last
-- volume of each run were confirmed: YuYu Hakusho on Simon & Schuster's own
-- product page; Monster and Your Lie in April (out of print / not on S&S) on
-- Open Library's ISBN record. 6/6 title and ISBN match. Format Paperback.
-- Each row links an AbeBooks exact-ISBN search. No covers set.
-- Packed rows: <L|M|Y><volume>:<ISBN-13 without 978>:<release yyyymmdd>.
with s as (select id from public.sources where name = 'Wikipedia (volume list)' limit 1),
run(k, series, author, publisher, url) as (values
  ('L', 'Your Lie in April', 'Naoshi Arakawa', 'Kodansha Comics', 'https://en.wikipedia.org/wiki/List_of_Your_Lie_in_April_chapters'),
  ('M', 'Monster', 'Naoki Urasawa', 'VIZ Media', 'https://en.wikipedia.org/wiki/List_of_Monster_chapters'),
  ('Y', 'YuYu Hakusho', 'Yoshihiro Togashi', 'VIZ Media', 'https://en.wikipedia.org/wiki/List_of_YuYu_Hakusho_chapters')),
p as (
  select left(t, 1) as k, substring(split_part(t, ':', 1) from 2) as vol,
    '978' || split_part(t, ':', 2) as isbn, to_date(split_part(t, ':', 3), 'YYYYMMDD') as rel
  from regexp_split_to_table(trim(
    'L1:1632361714:20150505 L2:1632361721:20150901 L3:1632361738:20150901 ' ||
    'L4:1632361745:20151027 L5:1632361752:20151229 L6:1632361769:20160329 ' ||
    'L7:1632361776:20160426 L8:1632361783:20160705 L9:1632361790:20160830 ' ||
    'L10:1632361806:20161101 L11:1632363121:20161227 M1:1591166412:20060221 ' ||
    'M2:1421501123:20060418 M3:1421502557:20060620 M4:1421503851:20060815 ' ||
    'M5:1421504988:20061017 M6:1421504995:20061219 M7:1421505008:20070220 ' ||
    'M8:1421505015:20070417 M9:1421509686:20070619 M10:1421509693:20070821 ' ||
    'M11:1421509709:20071016 M12:1421509716:20071218 M13:1421515328:20080219 ' ||
    'M14:1421518367:20080415 M15:1421518374:20080617 M16:1421518381:20080819 ' ||
    'M17:1421518398:20081021 M18:1421518404:20081216 Y1:1569319048:20030501 ' ||
    'Y2:1591160823:20031022 Y3:1591161837:20040121 Y4:1591163251:20040519 ' ||
    'Y5:1591165217:20041012 Y6:1591166689:20050201 Y7:1591168126:20050608 ' ||
    'Y8:1421500263:20051010 Y9:1421502786:20060404 Y10:1421506951:20060801 ' ||
    'Y11:1421506968:20061205 Y12:1421511184:20070501 Y13:1421511191:20071007 ' ||
    'Y14:1421511207:20080205 Y15:1421515168:20080701 Y16:1421515175:20081202 ' ||
    'Y17:1421524481:20090505 Y18:1421524498:20091006 Y19:1421524504:20100302 '), '\s+') t
),
base as (select p.*, r.series, r.author, r.publisher, r.url from p join run r on r.k = p.k)
insert into public.catalogue_import_queue (source_id, external_id, source_record_url, raw_payload, candidate_kind, candidate_title, candidate_series, candidate_volume_number, candidate_author, candidate_publisher, candidate_language, candidate_isbn_13, candidate_release_date, candidate_format, status)
select (select id from s), 'isbn-' || b.isbn, b.url,
  jsonb_build_object(
    'human_readable_url', 'https://www.abebooks.com/servlet/SearchResults?isbn=' || b.isbn,
    'human_readable_url_label', 'AbeBooks exact-ISBN search',
    'staff_request', jsonb_build_object('requested_by', 'SP', 'requested_at', now(), 'note', 'New finished English run. ISBN and release date from the Wikipedia volume list (check digit verified); first and last volume of the run confirmed on the publisher''s distributor page or Open Library. Cover not set.')),
  'edition_candidate', b.series || ', Vol. ' || b.vol, b.series, b.vol, b.author, b.publisher, 'English', b.isbn, b.rel, 'Paperback', 'pending_review'
from base b
where not exists (select 1 from public.manga_editions e where e.isbn_13 = b.isbn)
  and not exists (select 1 from public.catalogue_import_queue q where q.candidate_isbn_13 = b.isbn)
;
