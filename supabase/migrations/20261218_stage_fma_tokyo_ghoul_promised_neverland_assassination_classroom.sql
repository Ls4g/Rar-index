-- Record of a live data change, applied 18 Dec 2026 at Shamar's request.
-- Staged four finished VIZ Media English runs new to RAR for human Catalogue
-- review (pending_review; nothing published until a person approves):
-- Fullmetal Alchemist 1-27, Tokyo Ghoul 1-14, The Promised Neverland 1-20,
-- Assassination Classroom 1-21. 82 rows.
-- ISBN-13 and English release date from Wikipedia's volume lists (page
-- wikitext); every check digit verified. RAR had no English volume of these
-- to check against, so the first and last volume of each run were confirmed
-- on Simon & Schuster's own product page (title and ISBN-13 match, 8/8).
-- Publisher VIZ Media, format Paperback. Each row links an AbeBooks
-- exact-ISBN search. No covers set.
-- Packed rows: <F|T|P|A><volume>:<ISBN-13 without 978>:<release yyyymmdd>.
with s as (select id from public.sources where name = 'Wikipedia (volume list)' limit 1),
run(k, series, author, url) as (values
  ('F', 'Fullmetal Alchemist', 'Hiromu Arakawa', 'https://en.wikipedia.org/wiki/List_of_Fullmetal_Alchemist_chapters'),
  ('T', 'Tokyo Ghoul', 'Sui Ishida', 'https://en.wikipedia.org/wiki/List_of_Tokyo_Ghoul_chapters'),
  ('P', 'The Promised Neverland', 'Kaiu Shirai, Posuka Demizu', 'https://en.wikipedia.org/wiki/List_of_The_Promised_Neverland_chapters'),
  ('A', 'Assassination Classroom', 'Yusei Matsui', 'https://en.wikipedia.org/wiki/List_of_Assassination_Classroom_chapters')),
p as (
  select left(t, 1) as k, substring(split_part(t, ':', 1) from 2) as vol,
    '978' || split_part(t, ':', 2) as isbn, to_date(split_part(t, ':', 3), 'YYYYMMDD') as rel
  from regexp_split_to_table(trim(
    'F1:1591169208:20050503 F2:1591169239:20050705 F3:1591169253:20050906 ' ||
    'F4:1591169291:20051108 F5:1421501758:20060110 F6:1421503196:20060321 ' ||
    'F7:1421504582:20060516 F8:1421504599:20060718 F9:1421504605:20060919 ' ||
    'F10:1421504612:20061121 F11:1421508382:20070116 F12:1421508399:20070320 ' ||
    'F13:1421511580:20070515 F14:1421513799:20070814 F15:1421513805:20071218 ' ||
    'F16:1421513812:20080318 F17:1421521619:20081021 F18:1421525365:20090519 ' ||
    'F19:1421525686:20090721 F20:1421530345:20090915 F21:1421532325:20091117 ' ||
    'F22:1421534138:20100119 F23:1421536309:20100720 F24:1421538129:20110118 ' ||
    'F25:1421539249:20110607 F26:1421539621:20110920 F27:1421539843:20111220 ' ||
    'T1:1421580364:20150616 T2:1421580371:20150818 T3:1421580388:20151020 ' ||
    'T4:1421580395:20151215 T5:1421580401:20160216 T6:1421580418:20160419 ' ||
    'T7:1421580425:20160621 T8:1421580432:20160816 T9:1421580449:20161018 ' ||
    'T10:1421580456:20161220 T11:1421580463:20170221 T12:1421580470:20170418 ' ||
    'T13:1421590424:20170620 T14:1421590431:20170815 P1:1421597126:20171205 ' ||
    'P2:1421597133:20180206 P3:1421597140:20180403 P4:1421597157:20180605 ' ||
    'P5:1421597164:20180807 P6:1974701476:20181002 P7:1974702244:20181204 ' ||
    'P8:1974702299:20190205 P9:1974704873:20190402 P10:1974704989:20190604 ' ||
    'P11:1974708383:20190806 P12:1974708888:20191001 P13:1974708895:20200107 ' ||
    'P14:1974710164:20200303 P15:1974714995:20200602 P16:1974717019:20200804 ' ||
    'P17:1974718146:20201103 P18:1974719785:20210105 P19:1974721832:20210504 ' ||
    'P20:1974721863:20210803 A1:1421576077:20141202 A2:1421576084:20150203 ' ||
    'A3:1421576091:20150407 A4:1421576107:20150602 A5:1421576114:20150804 ' ||
    'A6:1421576121:20151006 A7:1421576138:20151208 A8:1421582801:20160202 ' ||
    'A9:1421582818:20160405 A10:1421583228:20160607 A11:1421583235:20160802 ' ||
    'A12:1421583242:20161004 A13:1421584447:20161206 A14:1421585055:20170207 ' ||
    'A15:1421586410:20170404 A16:1421590912:20170606 A17:1421590929:20170801 ' ||
    'A18:1421590936:20171003 A19:1421593371:20171205 A20:1421593388:20180206 ' ||
    'A21:1421593395:20180403 '), '\s+') t
),
base as (select p.*, r.series, r.author, r.url from p join run r on r.k = p.k)
insert into public.catalogue_import_queue (source_id, external_id, source_record_url, raw_payload, candidate_kind, candidate_title, candidate_series, candidate_volume_number, candidate_author, candidate_publisher, candidate_language, candidate_isbn_13, candidate_release_date, candidate_format, status)
select (select id from s), 'isbn-' || b.isbn, b.url,
  jsonb_build_object(
    'human_readable_url', 'https://www.abebooks.com/servlet/SearchResults?isbn=' || b.isbn,
    'human_readable_url_label', 'AbeBooks exact-ISBN search',
    'staff_request', jsonb_build_object('requested_by', 'SP', 'requested_at', now(), 'note', 'New finished VIZ English run. ISBN and release date from the Wikipedia volume list (check digit verified); first and last volume of the run confirmed on Simon & Schuster''s own product page. Cover not set.')),
  'edition_candidate', b.series || ', Vol. ' || b.vol, b.series, b.vol, b.author, 'VIZ Media', 'English', b.isbn, b.rel, 'Paperback', 'pending_review'
from base b
where not exists (select 1 from public.manga_editions e where e.isbn_13 = b.isbn)
  and not exists (select 1 from public.catalogue_import_queue q where q.candidate_isbn_13 = b.isbn);
