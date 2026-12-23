-- Record of a live data change, applied 23 Dec 2026 at Shamar's request.
-- The rest of four English runs, up to date, staged for human Catalogue
-- review (pending_review). Vols 1-3 of each were staged earlier today.
-- The Seven Deadly Sins 4-41 (Kodansha Comics, complete), Great Teacher
-- Onizuka 4-25 (TokyoPop, complete), Saint Seiya / Knights of the Zodiac
-- 4-28 (VIZ Media, complete), The Apothecary Diaries manga 4-16 (Square Enix
-- Manga & Books, Nekokurage version; vol 17 has no ISBN yet, not staged).
-- 98 rows. ISBN and English release date from each series' Wikipedia volume
-- list (page wikitext); Saint Seiya ISBN-10s converted to ISBN-13; every
-- check digit verified and each run checked for gaps and duplicates. No covers.
-- Packed rows: <S|G|K|A><volume>:<ISBN-13>:<yyyymmdd>.
with s as (select id from public.sources where name = 'Wikipedia (volume list)' limit 1),
run(k, series, author, publisher, url) as (values
  ('S', 'The Seven Deadly Sins', 'Nakaba Suzuki', 'Kodansha Comics', 'https://en.wikipedia.org/wiki/List_of_The_Seven_Deadly_Sins_chapters'),
  ('G', 'Great Teacher Onizuka', 'Tooru Fujisawa', 'TokyoPop', 'https://en.wikipedia.org/wiki/List_of_Great_Teacher_Onizuka_chapters'),
  ('K', 'Saint Seiya', 'Masami Kurumada', 'VIZ Media', 'https://en.wikipedia.org/wiki/List_of_Saint_Seiya_chapters_(series)'),
  ('A', 'The Apothecary Diaries', 'Natsu Hyuuga, Nekokurage, Itsuki Nanao', 'Square Enix Manga & Books', 'https://en.wikipedia.org/wiki/List_of_The_Apothecary_Diaries_volumes')),
p as (
  select left(t, 1) as k, substring(split_part(t, ':', 1) from 2) as vol,
    split_part(t, ':', 2) as isbn, to_date(split_part(t, ':', 3), 'YYYYMMDD') as rel
  from regexp_split_to_table(trim(
    'S4:9781612629278:20140909 S5:9781612629292:20141111 ' ||
    'S6:9781612629315:20150113 S7:9781612625836:20150317 ' ||
    'S8:9781612628295:20150512 S9:9781612628301:20150728 ' ||
    'S10:9781612628318:20150908 S11:9781632361172:20151117 ' ||
    'S12:9781632361295:20160126 S13:9781632362162:20160329 ' ||
    'S14:9781632362179:20160510 S15:9781632362704:20160712 ' ||
    'S16:9781632362926:20160906 S17:9781632362933:20161129 ' ||
    'S18:9781632363480:20170117 S19:9781632363497:20170307 ' ||
    'S20:9781632363503:20170509 S21:9781632364425:20170711 ' ||
    'S22:9781632365132:20170919 S23:9781632365149:20171114 ' ||
    'S24:9781632365668:20180123 S25:9781632365675:20180313 ' ||
    'S26:9781632365682:20180501 S27:9781632366283:20180703 ' ||
    'S28:9781632366818:20180925 S29:9781632366825:20181127 ' ||
    'S30:9781632367419:20190108 S31:9781632367310:20190305 ' ||
    'S32:9781632367327:20190514 S33:9781632367976:20190723 ' ||
    'S34:9781632368720:20190917 S35:9781632368737:20191119 ' ||
    'S36:9781632368744:20200121 S37:9781632369215:20200324 ' ||
    'S38:9781632369222:20200721 S39:9781646510030:20200908 ' ||
    'S40:9781646510658:20201117 S41:9781646510665:20210126 ' ||
    'G4:9781591820284:20020820 G5:9781591820291:20020924 ' ||
    'G6:9781591820307:20021022 G7:9781591820314:20021112 ' ||
    'G8:9781591820321:20021210 G9:9781591820703:20030107 ' ||
    'G10:9781591821069:20030311 G11:9781591821359:20030513 ' ||
    'G12:9781591821366:20030617 G13:9781591821373:20030812 ' ||
    'G14:9781591821380:20030916 G15:9781591821397:20031111 ' ||
    'G16:9781591821403:20040113 G17:9781591821410:20040309 ' ||
    'G18:9781591821427:20040504 G19:9781591821434:20040706 ' ||
    'G20:9781591821441:20040914 G21:9781591824558:20041109 ' ||
    'G22:9781595324108:20050111 G23:9781595324115:20050308 ' ||
    'G24:9781595324122:20050510 G25:9781595324139:20050809 ' ||
    'K4:9781591163350:20040714 K5:9781591164708:20040907 ' ||
    'K6:9781591165255:20041115 K7:9781591166160:20050104 ' ||
    'K8:9781591167150:20050301 K9:9781591167860:20050503 ' ||
    'K10:9781591168515:20050705 K11:9781591169932:20050906 ' ||
    'K12:9781421501178:20051108 K13:9781421502366:20060103 ' ||
    'K14:9781421504186:20060307 K15:9781421506562:20060602 ' ||
    'K16:9781421506593:20060705 K17:9781421506609:20060905 ' ||
    'K18:9781421506616:20061107 K19:9781421506623:20070206 ' ||
    'K20:9781421510828:20070605 K21:9781421510835:20071002 ' ||
    'K22:9781421510842:20080205 K23:9781421510859:20080603 ' ||
    'K24:9781421510866:20081007 K25:9781421524092:20090203 ' ||
    'K26:9781421524108:20090602 K27:9781421524115:20091006 ' ||
    'K28:9781421524122:20100202 A4:9781646090730:20211228 ' ||
    'A5:9781646090747:20220712 A6:9781646090860:20220913 ' ||
    'A7:9781646091201:20221213 A8:9781646091348:20230711 ' ||
    'A9:9781646091355:20230815 A10:9781646091362:20231128 ' ||
    'A11:9781646092529:20240305 A12:9781646092963:20240903 ' ||
    'A13:9781646093472:20250304 A14:9781646094226:20251007 ' ||
    'A15:9781646094561:20260317 A16:9798899100208:20261103'), '\s+') t
)
insert into public.catalogue_import_queue (source_id, external_id, source_record_url, raw_payload, candidate_kind, candidate_title, candidate_series, candidate_volume_number, candidate_author, candidate_publisher, candidate_language, candidate_isbn_13, candidate_release_date, candidate_format, status)
select (select id from s), 'wikipedia-' || p.isbn, run.url,
  jsonb_build_object('human_readable_url', 'https://www.abebooks.com/servlet/SearchResults?isbn=' || p.isbn, 'human_readable_url_label', 'AbeBooks search (exact ISBN)',
    'staff_request', jsonb_build_object('requested_by', 'SP', 'requested_at', now(), 'note', 'Rest of the English run, up to date. Cover not set.')),
  'edition_candidate', run.series || ', Vol. ' || p.vol, run.series, p.vol, run.author, run.publisher, 'English', p.isbn, p.rel, 'Paperback', 'pending_review'
from p join run using (k)
where not exists (select 1 from public.manga_editions e where e.isbn_13 = p.isbn)
  and not exists (select 1 from public.catalogue_import_queue q where q.candidate_isbn_13 = p.isbn);
