-- Record of a live data change, applied 18 Dec 2026 at Shamar's request.
-- Staged two finished English runs new to RAR for human Catalogue review
-- (pending_review; nothing published until a person approves):
-- Inuyasha 1-56 (VIZ Media original release, not VIZBIG) and Fairy Tail 1-63
-- (1-12 Del Rey first printings, 13-63 Kodansha Comics). 119 rows.
-- ISBN-13 and English release date from Wikipedia's volume lists (page
-- wikitext; Inuyasha and Fairy Tail are each split over several list pages);
-- every check digit verified, ISBN-10s converted. RAR had no English volume
-- of these to check against, so Inuyasha 1 and 56 and Fairy Tail 1, 13 and 63
-- were confirmed on Open Library's ISBN records (5/5 title and ISBN match).
-- Publisher follows the ISBN: 978-0-345 = Del Rey, 978-1-935429/1-61262/
-- 1-63236 = Kodansha Comics. Format Paperback. Each row links an AbeBooks
-- exact-ISBN search. No covers set.
-- Sailor Moon (Kodansha 2011, 12 vols) NOT staged: Wikipedia lists only the
-- Tokyopop ISBNs and Open Library's Kodansha records are incomplete/ambiguous.
-- Packed rows: <I|D|F><volume>:<ISBN-13 without 978>:<release yyyymmdd>.
with s as (select id from public.sources where name = 'Wikipedia (volume list)' limit 1),
run(k, series, author, publisher, url) as (values
  ('I', 'Inuyasha', 'Rumiko Takahashi', 'VIZ Media', 'https://en.wikipedia.org/wiki/List_of_Inuyasha_chapters_(1%E2%80%93198)'),
  ('D', 'Fairy Tail', 'Hiro Mashima', 'Del Rey', 'https://en.wikipedia.org/wiki/List_of_Fairy_Tail_chapters_(volumes_1%E2%80%9315)'),
  ('F', 'Fairy Tail', 'Hiro Mashima', 'Kodansha Comics', 'https://en.wikipedia.org/wiki/List_of_Fairy_Tail_chapters_(volumes_1%E2%80%9315)')),
p as (
  select left(t, 1) as k, substring(split_part(t, ':', 1) from 2) as vol,
    '978' || split_part(t, ':', 2) as isbn, to_date(split_part(t, ':', 3), 'YYYYMMDD') as rel
  from regexp_split_to_table(trim(
    'I1:1569312629:19980706 I2:1569312988:19981206 I3:1569313404:19990506 ' ||
    'I4:1569313688:19990506 I5:1569314333:20000105 I6:1569314913:20000501 ' ||
    'I7:1569315392:20001030 I8:1569315538:20010706 I9:1569316436:20011010 ' ||
    'I10:1569317037:20020109 I11:1591160229:20020706 I12:1591160236:20021006 ' ||
    'I13:1569318089:20030409 I14:1569318867:20030611 I15:1569319994:20031015 ' ||
    'I16:1591161134:20031231 I17:1591162384:20040407 I18:1591163312:20040707 ' ||
    'I19:1591166788:20040907 I20:1591166269:20050104 I21:1591167402:20050412 ' ||
    'I22:1591168409:20050712 I23:1421500249:20050904 I24:1421501864:20060117 ' ||
    'I25:1421503837:20060418 I26:1421504667:20060718 I27:1421504674:20061017 ' ||
    'I28:1421504681:20070109 I29:1421509006:20070410 I30:1421509013:20070710 ' ||
    'I31:1421509020:20071009 I32:1421515229:20080108 I33:1421518282:20080408 ' ||
    'I34:1421518299:20080708 I35:1421518305:20081014 I36:1421522180:20090113 ' ||
    'I37:1421522197:20090414 I38:1421522203:20090714 I39:1421522210:20090811 ' ||
    'I40:1421528908:20090908 I41:1421528915:20091013 I42:1421528922:20091110 ' ||
    'I43:1421528939:20091208 I44:1421529943:20100112 I45:1421529950:20100209 ' ||
    'I46:1421529967:20100309 I47:1421529974:20100413 I48:1421529981:20100511 ' ||
    'I49:1421529998:20100608 I50:1421530000:20100713 I51:1421530017:20100810 ' ||
    'I52:1421530024:20100914 I53:1421530031:20101012 I54:1421530048:20101109 ' ||
    'I55:1421530055:20101214 I56:1421532998:20110111 D1:0345501332:20080325 ' ||
    'D2:0345503305:20080325 D3:0345505569:20080624 D4:0345505576:20080916 ' ||
    'D5:0345505583:20090127 D6:0345506818:20090428 D7:0345510396:20090707 ' ||
    'D8:0345510402:20091027 D9:0345512338:20091229 D10:0345514578:20100323 ' ||
    'D11:0345519924:20100622 D12:0345519931:20100928 F13:1935429326:20110510 ' ||
    'F14:1935429333:20110712 F15:1935429340:20110927 F16:1935429357:20111108 ' ||
    'F17:1612620541:20120124 F18:1612620558:20120306 F19:1612620565:20120529 ' ||
    'F20:1612620572:20120710 F21:1612620589:20120925 F22:1612620596:20121127 ' ||
    'F23:1612620602:20130129 F24:1612622668:20130326 F25:1612622675:20130423 ' ||
    'F26:1612622682:20130528 F27:1612622699:20130625 F28:1612622705:20130730 ' ||
    'F29:1612624068:20130827 F30:1612624075:20130924 F31:1612624082:20131029 ' ||
    'F32:1612624099:20131119 F33:1612624105:20131203 F34:1612624112:20140107 ' ||
    'F35:1612624129:20140225 F36:1612624327:20140325 F37:1612624334:20140415 ' ||
    'F38:1612624341:20140513 F39:1612624358:20140604 F40:1612624174:20140715 ' ||
    'F41:1612624372:20140812 F42:1612625614:20140930 F43:1612625621:20141028 ' ||
    'F44:1612625638:20141125 F45:1612625645:20141230 F46:1612627977:20150127 ' ||
    'F47:1612627984:20150331 F48:1612628196:20150526 F49:1612629858:20150728 ' ||
    'F50:1612629865:20150929 F51:1632361141:20151124 F52:1632361158:20160126 ' ||
    'F53:1632361264:20160412 F54:1632362155:20160621 F55:1632362629:20160809 ' ||
    'F56:1632362902:20160927 F57:1632362919:20161129 F58:1632363343:20170228 ' ||
    'F59:1632363350:20170328 F60:1632363367:20170530 F61:1632364302:20170725 ' ||
    'F62:1632364753:20171114 F63:1632364760:20180123 '), '\s+') t
),
base as (select p.*, r.series, r.author, r.publisher, r.url from p join run r on r.k = p.k)
insert into public.catalogue_import_queue (source_id, external_id, source_record_url, raw_payload, candidate_kind, candidate_title, candidate_series, candidate_volume_number, candidate_author, candidate_publisher, candidate_language, candidate_isbn_13, candidate_release_date, candidate_format, status)
select (select id from s), 'isbn-' || b.isbn, b.url,
  jsonb_build_object(
    'human_readable_url', 'https://www.abebooks.com/servlet/SearchResults?isbn=' || b.isbn,
    'human_readable_url_label', 'AbeBooks exact-ISBN search',
    'staff_request', jsonb_build_object('requested_by', 'SP', 'requested_at', now(), 'note', 'New finished English run. ISBN and release date from the Wikipedia volume list (check digit verified); first and last volume of the run confirmed on Open Library. Cover not set.')),
  'edition_candidate', b.series || ', Vol. ' || b.vol, b.series, b.vol, b.author, b.publisher, 'English', b.isbn, b.rel, 'Paperback', 'pending_review'
from base b
where not exists (select 1 from public.manga_editions e where e.isbn_13 = b.isbn)
  and not exists (select 1 from public.catalogue_import_queue q where q.candidate_isbn_13 = b.isbn);
