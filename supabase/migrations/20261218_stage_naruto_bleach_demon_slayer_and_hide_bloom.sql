-- Record of a live data change, applied 18 Dec 2026 at Shamar's request.
-- Staged the rest of three finished VIZ Media English runs for human Catalogue
-- review (pending_review; nothing is published until a person approves):
-- Naruto 18-72, Bleach 14-74, Demon Slayer: Kimetsu no Yaiba 4-23 (136 rows).
-- ISBN-13 and English release date per volume from Wikipedia's volume lists
-- (Graphic novel list templates, read from the page wikitext). Every check
-- digit verified, and the lists match all 33 ISBNs RAR already had for
-- Naruto 1-17, Bleach 1-13 and Demon Slayer 1-3 exactly. Series, publisher
-- and format are copied from RAR's verified VIZ Vol 1 of the same run; author
-- too, falling back to the creator's name where Vol 1 has none. Each row
-- links a labelled exact-ISBN AbeBooks search. No covers set.
-- Packed rows: <N|B|D><volume>:<ISBN-13 without 978>:<release yyyymmdd>.
-- Also hides the English Bloom Into You Vol 1 (is_verified=false), as asked.
update public.manga_editions set is_verified = false, updated_at = now()
where id = '1779935f-aee7-4900-b2ce-fe23652e244c' and is_verified;

with s as (select id from public.sources where name = 'Wikipedia (volume list)' limit 1),
run(k, series_like, author, wiki) as (values
  ('N', 'Naruto', 'Masashi Kishimoto', 'List_of_Naruto_chapters_(Part_I)'),
  ('B', 'Bleach', 'Tite Kubo', 'List_of_Bleach_chapters_(1%E2%80%93187)'),
  ('D', 'Demon Slayer%', 'Koyoharu Gotouge', 'List_of_Demon_Slayer:_Kimetsu_no_Yaiba_chapters')),
p as (
  select left(t, 1) as k, substring(split_part(t, ':', 1) from 2) as vol,
    '978' || split_part(t, ':', 2) as isbn, to_date(split_part(t, ':', 3), 'YYYYMMDD') as rel
  from regexp_split_to_table(trim(
    'N18:1421516530:20070904 N19:1421516547:20071002 N20:1421516554:20071002 ' ||
    'N21:1421518558:20071002 N22:1421518589:20071106 N23:1421518596:20071106 ' ||
    'N24:1421518602:20071106 N25:1421518619:20071204 N26:1421518626:20071204 ' ||
    'N27:1421518633:20071204 N28:1421518640:20080304 N29:1421518657:20080506 ' ||
    'N30:1421519425:20080701 N31:1421519432:20080902 N32:1421519449:20081104 ' ||
    'N33:1421520018:20081216 N34:1421520025:20090203 N35:1421520032:20090203 ' ||
    'N36:1421521725:20090203 N37:1421521732:20090203 N38:1421521749:20090303 ' ||
    'N39:1421521756:20090303 N40:1421528410:20090303 N41:1421528427:20090303 ' ||
    'N42:1421528434:20090407 N43:1421529295:20090407 N44:1421531342:20090407 ' ||
    'N45:1421531359:20090707 N46:1421533049:20091006 N47:1421533056:20100202 ' ||
    'N48:1421534749:20100601 N49:1421534756:20101005 N50:1421534978:20110201 ' ||
    'N51:1421534985:20110607 N52:1421539577:20110906 N53:1421540498:20111206 ' ||
    'N54:1421541020:20120103 N55:1421541525:20120306 N56:1421542072:20120508 ' ||
    'N57:1421543062:20120710 N58:1421543284:20120911 N59:1421549422:20121106 ' ||
    'N60:1421549439:20130205 N61:1421552484:20130507 N62:1421556192:20130806 ' ||
    'N63:1421558851:20131105 N64:1421561394:20140107 N65:1421564555:20140401 ' ||
    'N66:1421569482:20140701 N67:1421573847:20141007 N68:1421576824:20141202 ' ||
    'N69:1421578569:20150303 N70:1421579757:20150602 N71:1421581767:20150804 ' ||
    'N72:1421582849:20151006 B14:1421506128:20060801 B15:1421506135:20061003 ' ||
    'B16:1421506142:20061205 B17:1421510415:20070206 B18:1421510422:20070403 ' ||
    'B19:1421510439:20070605 B20:1421510446:20070807 B21:1421511658:20071002 ' ||
    'B22:1421511795:20080205 B23:1421515410:20080603 B24:1421516035:20080902 ' ||
    'B25:1421517964:20081202 B26:1421523842:20090303 B27:1421523859:20090602 ' ||
    'B28:1421523866:20090901 B29:1421523873:20091201 B30:1421523880:20100302 ' ||
    'B31:1421528090:20100601 B32:1421528106:20100907 B33:1421528113:20101207 ' ||
    'B34:1421528120:20110301 B35:1421533124:20110607 B36:1421533131:20110906 ' ||
    'B37:1421533148:20111206 B38:1421535975:20120207 B39:1421535982:20120403 ' ||
    'B40:1421541372:20120605 B41:1421541389:20120605 B42:1421541396:20120703 ' ||
    'B43:1421542966:20120703 B44:1421542973:20120807 B45:1421542980:20120807 ' ||
    'B46:1421542997:20120904 B47:1421543000:20120904 B48:1421543017:20121002 ' ||
    'B49:1421543024:20121018 B50:1421543031:20121106 B51:1421543048:20121118 ' ||
    'B52:1421543055:20121204 B53:1421549491:20121226 B54:1421551388:20130101 ' ||
    'B55:1421552361:20130205 B56:1421554761:20130402 B57:1421558820:20130702 ' ||
    'B58:1421561356:20131001 B59:1421562377:20140204 B60:1421564586:20140401 ' ||
    'B61:1421573830:20140805 B62:1421576817:20141104 B63:1421578552:20150203 ' ||
    'B64:1421579733:20150707 B65:1421580845:20151103 B66:1421582627:20160301 ' ||
    'B67:1421585062:20160705 B68:1421585833:20161101 B69:1421587011:20170307 ' ||
    'B70:1421588674:20170704 B71:1421590950:20171107 B72:1421591667:20180306 ' ||
    'B73:1421594347:20180703 B74:1421596020:20181002 D4:1974700554:20190101 ' ||
    'D5:1974700561:20190305 D6:1974700578:20190507 D7:1974704415:20190702 ' ||
    'D8:1974704422:20190903 D9:1974704439:20191105 D10:1974704552:20200107 ' ||
    'D11:1974706488:20200303 D12:1974711123:20200505 D13:1974711130:20200602 ' ||
    'D14:1974711147:20200707 D15:1974714780:20200804 D16:1974714773:20200901 ' ||
    'D17:1974710614:20201006 D18:1974717606:20201103 D19:1974718115:20201201 ' ||
    'D20:1974720972:20210202 D21:1974721207:20210406 D22:1974723416:20210601 ' ||
    'D23:1974723638:20210803 '), '\s+') t
),
v as (
  select p.*, r.series_like, r.author,
    'https://en.wikipedia.org/wiki/' || case
      when p.k = 'N' and p.vol::int between 28 and 48 then 'List_of_Naruto_chapters_(Part_II,_volumes_28%E2%80%9348)'
      when p.k = 'N' and p.vol::int >= 49 then 'List_of_Naruto_chapters_(Part_II,_volumes_49%E2%80%9372)'
      when p.k = 'B' and p.vol::int between 22 and 48 then 'List_of_Bleach_chapters_(188%E2%80%93423)'
      when p.k = 'B' and p.vol::int >= 49 then 'List_of_Bleach_chapters_(424%E2%80%93686)'
      else r.wiki end as url
  from p join run r on r.k = p.k
),
base as (
  select distinct on (v.isbn) v.*, e.series, e.publisher, nullif(e.author, '') as e_author, nullif(e.format, '') as e_format
  from v join public.manga_editions e on e.series ilike v.series_like and e.language = 'English' and e.volume_number = '1'
    and e.is_verified and e.printing_of_edition_id is null and e.publisher = 'VIZ Media'
  order by v.isbn, e.created_at
)
insert into public.catalogue_import_queue (source_id, external_id, source_record_url, raw_payload, candidate_kind, candidate_title, candidate_series, candidate_volume_number, candidate_author, candidate_publisher, candidate_language, candidate_isbn_13, candidate_release_date, candidate_format, status)
select (select id from s), 'isbn-' || b.isbn, b.url,
  jsonb_build_object(
    'human_readable_url', 'https://www.abebooks.com/servlet/SearchResults?isbn=' || b.isbn,
    'human_readable_url_label', 'AbeBooks exact-ISBN search',
    'staff_request', jsonb_build_object('requested_by', 'SP', 'requested_at', now(), 'note', 'Completing a finished VIZ English run. ISBN and release date from the Wikipedia volume list (check digit verified; the list matches every ISBN RAR already has for this run). Series, publisher and format copied from the RAR Vol 1. Cover not set.')),
  'edition_candidate', b.series || ', Vol. ' || b.vol, b.series, b.vol, coalesce(b.e_author, b.author), b.publisher, 'English', b.isbn, b.rel, coalesce(b.e_format, 'Paperback'), 'pending_review'
from base b
where not exists (select 1 from public.manga_editions e where e.isbn_13 = b.isbn)
  and not exists (select 1 from public.catalogue_import_queue q where q.candidate_isbn_13 = b.isbn);
