-- Record of a live data change, applied 21 Dec 2026 at Shamar's request.
-- Staged the English (VIZ Media) runs of three series RAR had only in
-- Japanese, for human Catalogue review (pending_review): Haikyu!! 1-45
-- (complete), One-Punch Man 1-34 and Frieren 1-15 (every volume released by
-- today; One-Punch Man 35 is out 19 Jan 2027 and is not staged). 94 rows.
-- ISBN-13 and English release date from each Wikipedia volume list (page
-- wikitext); every check digit verified. Open Library confirms vol 1 of all
-- three (Haikyu!! 9781421587660, One-Punch Man 9781421585642, Frieren
-- 9781974725762). One-Punch Man is credited to ONE and Yusuke Murata, as VIZ
-- prints it. Format Paperback; AbeBooks exact-ISBN link per row; no covers.
-- Packed rows: <K|O|F><volume>:<ISBN-13 without 978>:<release yyyymmdd>.
with s as (select id from public.sources where name = 'Wikipedia (volume list)' limit 1),
run(k, series, author, publisher, url) as (values
  ('K', 'Haikyu!!', 'Haruichi Furudate', 'VIZ Media', 'https://en.wikipedia.org/wiki/List_of_Haikyu!!_chapters'),
  ('O', 'One-Punch Man', 'ONE, Yusuke Murata', 'VIZ Media', 'https://en.wikipedia.org/wiki/List_of_One-Punch_Man_chapters'),
  ('F', 'Frieren: Beyond Journey''s End', 'Kanehito Yamada, Tsukasa Abe', 'VIZ Media', 'https://en.wikipedia.org/wiki/List_of_Frieren_chapters')),
p as (
  select left(t, 1) as k, substring(split_part(t, ':', 1) from 2) as vol,
    '978' || split_part(t, ':', 2) as isbn, to_date(split_part(t, ':', 3), 'YYYYMMDD') as rel
  from regexp_split_to_table(trim(
    'K1:1421587660:20160705 K2:1421587677:20160802 K3:1421587684:20160906 ' ||
    'K4:1421587691:20161004 K5:1421587707:20161101 K6:1421588582:20161206 ' ||
    'K7:1421590622:20170103 K8:1421590981:20170207 K9:1421590998:20170307 ' ||
    'K10:1421591001:20170404 K11:1421591018:20170502 K12:1421591025:20170606 ' ||
    'K13:1421591032:20170704 K14:1421591049:20170801 K15:1421591056:20170905 ' ||
    'K16:1421591063:20171003 K17:1421591070:20171107 K18:1421591087:20171205 ' ||
    'K19:1421591094:20180102 K20:1421596075:20180206 K21:1421596082:20180306 ' ||
    'K22:1421596099:20180403 K23:1421596105:20180501 K24:1421596112:20180605 ' ||
    'K25:1421598079:20180703 K26:1421598178:20180807 K27:1974700417:20180904 ' ||
    'K28:1974701056:20181002 K29:1974702206:20181106 K30:1974702589:20190101 ' ||
    'K31:1974703951:20190305 K32:1974705054:20190507 K33:1974707430:20190702 ' ||
    'K34:1974707805:20190903 K35:1974709458:20191105 K36:1974710720:20200107 ' ||
    'K37:1974711697:20200303 K38:1974712571:20200505 K39:1974715275:20200707 ' ||
    'K40:1974717309:20200901 K41:1974718122:20201103 K42:1974719754:20210105 ' ||
    'K43:1974720989:20210302 K44:1974722839:20210504 K45:1974723645:20210803 ' ||
    'O1:1421585642:20150901 O2:1421585659:20150901 O3:1421564616:20151103 ' ||
    'O4:1421569208:20160105 O5:1421569543:20160301 O6:1421585277:20160503 ' ||
    'O7:1421585284:20160705 O8:1421586564:20160906 O9:1421586571:20161101 ' ||
    'O10:1421590158:20170103 O11:1421592268:20170307 O12:1421596204:20170905 ' ||
    'O13:1421598062:20180306 O14:1974700431:20180703 O15:1974702237:20190101 ' ||
    'O16:1974704613:20190507 O17:1974707454:20190806 O18:1974709465:20191203 ' ||
    'O19:1974711703:20200303 O20:1974714742:20200707 O21:1974717644:20201006 ' ||
    'O22:1974722907:20210601 O23:1974725120:20211005 O24:1974734405:20221101 ' ||
    'O25:1974736669:20230502 O26:1974740482:20230919 O27:1974742943:20240116 ' ||
    'O28:1974745654:20240521 O29:1974748877:20241105 O30:1974752508:20250318 ' ||
    'O31:1974755394:20250715 O32:1974758166:20251216 O33:1974763382:20260519 ' ||
    'O34:1974766529:20260915 F1:1974725762:20211109 F2:1974727230:20220111 ' ||
    'F3:1974727247:20220308 F4:1974727254:20220517 F5:1974730070:20220719 ' ||
    'F6:1974734009:20221018 F7:1974736201:20230117 F8:1974738601:20230620 ' ||
    'F9:1974740604:20231017 F10:1974743612:20240220 F11:1974748983:20240910 ' ||
    'F12:1974751815:20250211 F13:1974752911:20250513 F14:1974761586:20260210 ' ||
    'F15:1974769148:20261208 '), '\s+') t
),
base as (select p.*, r.series, r.author, r.publisher, r.url from p join run r on r.k = p.k)
insert into public.catalogue_import_queue (source_id, external_id, source_record_url, raw_payload, candidate_kind, candidate_title, candidate_series, candidate_volume_number, candidate_author, candidate_publisher, candidate_language, candidate_isbn_13, candidate_release_date, candidate_format, status)
select (select id from s), 'isbn-' || b.isbn, b.url,
  jsonb_build_object(
    'human_readable_url', 'https://www.abebooks.com/servlet/SearchResults?isbn=' || b.isbn,
    'human_readable_url_label', 'AbeBooks exact-ISBN search',
    'staff_request', jsonb_build_object('requested_by', 'SP', 'requested_at', now(), 'note', 'English run of a series RAR has in Japanese. ISBN and release date from the Wikipedia volume list (check digit verified); volume 1 confirmed on Open Library. Cover not set.')),
  'edition_candidate', b.series || ', Vol. ' || b.vol, b.series, b.vol, b.author, b.publisher, 'English', b.isbn, b.rel, 'Paperback', 'pending_review'
from base b
where not exists (select 1 from public.manga_editions e where e.isbn_13 = b.isbn)
  and not exists (select 1 from public.catalogue_import_queue q where q.candidate_isbn_13 = b.isbn);
