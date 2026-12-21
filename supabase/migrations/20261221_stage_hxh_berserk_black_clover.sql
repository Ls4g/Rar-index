-- Record of a live data change, applied 21 Dec 2026 at Shamar's request.
-- Staged the missing English volumes of three series already on RAR, for
-- human Catalogue review (pending_review; nothing published until a person
-- approves): Hunter x Hunter 21-38 (VIZ Media), Berserk 11-43 (Dark Horse)
-- and Black Clover 3-36 (VIZ Media). 85 rows.
-- ISBN-13 and English release date from each series' Wikipedia volume list
-- (page wikitext); every check digit verified. Cross-checks: RAR's existing
-- HxH 20, Berserk 1/2/10 and Black Clover 1/2 ISBNs match the same lists, and
-- Open Library confirms HxH 38 (9781974758593) and Berserk 43 (9781506757278).
-- Black Clover 37 NOT staged: Wikipedia's ISBN (9781974716722) has no Open
-- Library record and looks out of sequence, so it needs a second source.
-- Format Paperback. Each row links an AbeBooks exact-ISBN search. No covers.
-- Packed rows: <H|B|C><volume>:<ISBN-13 without 978>:<release yyyymmdd>.
with s as (select id from public.sources where name = 'Wikipedia (volume list)' limit 1),
run(k, series, author, publisher, url) as (values
  ('H', 'Hunter × Hunter', 'Yoshihiro Togashi', 'VIZ Media', 'https://en.wikipedia.org/wiki/List_of_Hunter_%C3%97_Hunter_chapters'),
  ('B', 'Berserk', 'Kentaro Miura', 'Dark Horse Comics', 'https://en.wikipedia.org/wiki/List_of_Berserk_chapters'),
  ('C', 'Black Clover', 'Yuki Tabata', 'VIZ Media', 'https://en.wikipedia.org/wiki/List_of_Black_Clover_chapters')),
p as (
  select left(t, 1) as k, substring(split_part(t, ':', 1) from 2) as vol,
    '978' || split_part(t, ':', 2) as isbn, to_date(split_part(t, ':', 3), 'YYYYMMDD') as rel
  from regexp_split_to_table(trim(
    'H21:1421517889:20080701 H22:1421517896:20080902 H23:1421517902:20081104 ' ||
    'H24:1421522166:20090106 H25:1421525884:20090303 H26:1421530680:20100105 ' ||
    'H27:1421538624:20110301 H28:1421542607:20120904 H29:1421542614:20130101 ' ||
    'H30:1421552675:20130507 H31:1421558875:20131203 H32:1421559124:20140401 ' ||
    'H33:1421592640:20170307 H34:1421599489:20180306 H35:1974703067:20190305 ' ||
    'H36:1974708413:20190806 H37:1974715404:20231003 H38:1974758593:20260106 ' ||
    'B11:1593074708:20060412 B12:1593074845:20060712 B13:1593075002:20060927 ' ||
    'B14:1593075019:20061206 B15:1593075774:20070131 B16:1593077068:20070328 ' ||
    'B17:1593077426:20070530 B18:1593077433:20070725 B19:1593077440:20070926 ' ||
    'B20:1593077457:20071128 B21:1593077464:20080123 B22:1593078638:20080326 ' ||
    'B23:1593078645:20080528 B24:1593078652:20080723 B25:1593079215:20080924 ' ||
    'B26:1593079222:20081126 B27:1593079239:20090128 B28:1595822093:20090325 ' ||
    'B29:1595822109:20090527 B30:1595822116:20090729 B31:1595823663:20090930 ' ||
    'B32:1595823670:20091125 B33:1595823724:20100127 B34:1595825322:20100915 ' ||
    'B35:1595826954:20110921 B36:1595829429:20120919 B37:1616552053:20131120 ' ||
    'B38:1506703985:20170705 B39:1506707082:20180711 B40:1506714981:20190925 ' ||
    'B41:1506733777:20221102 B42:1506746418:20250318 B43:1506757278:20261124 ' ||
    'C3:1421587202:20161004 C4:1421590233:20161206 C5:1421591254:20170207 ' ||
    'C6:1421591582:20170404 C7:1421594323:20170606 C8:1421595177:20170801 ' ||
    'C9:1421596464:20171107 C10:1421597638:20180206 C11:1421598185:20180501 ' ||
    'C12:1974700400:20180807 C13:1974701049:20181106 C14:1974702213:20190205 ' ||
    'C15:1974704545:20190507 C16:1974705139:20190702 C17:1974706167:20190903 ' ||
    'C18:1974707416:20191105 C19:1974708789:20200107 C20:1974710171:20200303 ' ||
    'C21:1974714766:20200602 C22:1974715015:20200804 C23:1974718108:20201103 ' ||
    'C24:1974720002:20210105 C25:1974721818:20210504 C26:1974723379:20210803 ' ||
    'C27:1974725144:20211102 C28:1974727186:20220201 C29:1974730025:20220607 ' ||
    'C30:1974732319:20220906 C31:1974734368:20221206 C32:1974736256:20230307 ' ||
    'C33:1974740710:20231107 C34:1974743353:20240305 C35:1974745944:20240507 ' ||
    'C36:1974752683:20250107 '), '\s+') t
),
base as (select p.*, r.series, r.author, r.publisher, r.url from p join run r on r.k = p.k)
insert into public.catalogue_import_queue (source_id, external_id, source_record_url, raw_payload, candidate_kind, candidate_title, candidate_series, candidate_volume_number, candidate_author, candidate_publisher, candidate_language, candidate_isbn_13, candidate_release_date, candidate_format, status)
select (select id from s), 'isbn-' || b.isbn, b.url,
  jsonb_build_object(
    'human_readable_url', 'https://www.abebooks.com/servlet/SearchResults?isbn=' || b.isbn,
    'human_readable_url_label', 'AbeBooks exact-ISBN search',
    'staff_request', jsonb_build_object('requested_by', 'SP', 'requested_at', now(), 'note', 'Missing English volume of a series already on RAR. ISBN and release date from the Wikipedia volume list (check digit verified); existing RAR volumes match the same list. Cover not set.')),
  'edition_candidate', b.series || ', Vol. ' || b.vol, b.series, b.vol, b.author, b.publisher, 'English', b.isbn, b.rel, 'Paperback', 'pending_review'
from base b
where not exists (select 1 from public.manga_editions e where e.isbn_13 = b.isbn)
  and not exists (select 1 from public.catalogue_import_queue q where q.candidate_isbn_13 = b.isbn);
