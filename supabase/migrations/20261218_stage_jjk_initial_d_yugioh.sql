-- Record of a live data change, applied 18 Dec 2026 at Shamar's request.
-- Staged the rest of three finished English runs for human Catalogue review
-- (pending_review; nothing is published until a person approves):
-- Jujutsu Kaisen (VIZ) 4-30, Initial D (TokyoPop, which stopped at 33) 4-33,
-- Yu-Gi-Oh! (VIZ, original 7-volume line) 2-7. 63 rows.
-- ISBN-13 and English release date per volume from Wikipedia's volume lists
-- (page wikitext). Every check digit verified, and the lists match all 7 ISBNs
-- RAR already had for these runs exactly. Series, publisher and format are
-- copied from RAR's verified Vol 1 of the same run; author too, falling back
-- to the creator's name where Vol 1 has none. Each row links a labelled
-- exact-ISBN AbeBooks search. No covers set.
-- Packed rows: <J|I|Y><volume>:<ISBN-13 without 978>:<release yyyymmdd>.
with s as (select id from public.sources where name = 'Wikipedia (volume list)' limit 1),
run(k, series_like, publisher, author, url) as (values
  ('J', 'Jujutsu Kaisen', 'VIZ Media', 'Gege Akutami', 'https://en.wikipedia.org/wiki/List_of_Jujutsu_Kaisen_chapters'),
  ('I', 'Initial D', 'TokyoPop', 'Shuichi Shigeno', 'https://en.wikipedia.org/wiki/List_of_Initial_D_chapters'),
  ('Y', 'Yu-Gi-Oh!', 'VIZ Media', 'Kazuki Takahashi', 'https://en.wikipedia.org/wiki/List_of_Yu-Gi-Oh!_chapters')),
p as (
  select left(t, 1) as k, substring(split_part(t, ':', 1) from 2) as vol,
    '978' || split_part(t, ':', 2) as isbn, to_date(split_part(t, ':', 3), 'YYYYMMDD') as rel
  from regexp_split_to_table(trim(
    'J4:1974714803:20200602 J5:1974714810:20200804 J6:1974714827:20201006 ' ||
    'J7:1974717118:20201201 J8:1974718719:20210202 J9:1974718726:20210406 ' ||
    'J10:1974720750:20210601 J11:1974722846:20210803 J12:1974722853:20211005 ' ||
    'J13:1974723423:20211207 J14:1974725328:20220201 J15:1974727100:20220405 ' ||
    'J16:1974728985:20220621 J17:1974732333:20220816 J18:1974734399:20221220 ' ||
    'J19:1974736270:20230321 J20:1974738748:20230815 J21:1974741229:20231121 ' ||
    'J22:1974743414:20240416 J23:1974746293:20240820 J24:1974749485:20241210 ' ||
    'J25:1974751884:20250311 J26:1974754977:20250520 J27:1974755592:20250819 ' ||
    'J28:1974758906:20251104 J29:1974762019:20260217 J30:1974763405:20260512 ' ||
    'I4:1591820376:20030114 I5:1591820383:20030415 I6:1591820390:20030617 ' ||
    'I7:1591820406:20030805 I8:1591820413:20031007 I9:1591821090:20031209 ' ||
    'I10:1591821106:20040204 I11:1591821748:20040406 I12:1591824626:20040601 ' ||
    'I13:1591824633:20040803 I14:1591824640:20041012 I15:1591824657:20041214 ' ||
    'I16:1591829928:20050208 I17:1591829935:20050412 I18:1591829942:20050607 ' ||
    'I19:1591829959:20050809 I20:1591829966:20051108 I21:1591829973:20060207 ' ||
    'I22:1591829980:20060509 I23:1595320001:20060801 I24:1595320018:20061031 ' ||
    'I25:1595320025:20070130 I26:1595320032:20070501 I27:1595328007:20070814 ' ||
    'I28:1595328014:20071106 I29:1595328021:20080205 I30:1598168990:20080506 ' ||
    'I31:1598169003:20080805 I32:1598169010:20081012 I33:1427807724:20090113 ' ||
    'Y2:1591160816:20030818 Y3:1591161790:20031119 Y4:1591161851:20040218 ' ||
    'Y5:1591163244:20040519 Y6:1591164715:20040907 Y7:1591166139:20041207 '), '\s+') t
),
base as (
  select distinct on (p.isbn) p.*, r.author, r.url, e.series, e.publisher, nullif(e.author, '') as e_author, nullif(e.format, '') as e_format
  from p join run r on r.k = p.k
  join public.manga_editions e on e.series = r.series_like and e.publisher = r.publisher and e.language = 'English' and e.volume_number = '1'
    and e.is_verified and e.printing_of_edition_id is null
  order by p.isbn, e.created_at
)
insert into public.catalogue_import_queue (source_id, external_id, source_record_url, raw_payload, candidate_kind, candidate_title, candidate_series, candidate_volume_number, candidate_author, candidate_publisher, candidate_language, candidate_isbn_13, candidate_release_date, candidate_format, status)
select (select id from s), 'isbn-' || b.isbn, b.url,
  jsonb_build_object(
    'human_readable_url', 'https://www.abebooks.com/servlet/SearchResults?isbn=' || b.isbn,
    'human_readable_url_label', 'AbeBooks exact-ISBN search',
    'staff_request', jsonb_build_object('requested_by', 'SP', 'requested_at', now(), 'note', 'Completing a finished English run. ISBN and release date from the Wikipedia volume list (check digit verified; the list matches every ISBN RAR already has for this run). Series, publisher and format copied from the RAR Vol 1. Cover not set.')),
  'edition_candidate', b.series || ', Vol. ' || b.vol, b.series, b.vol, coalesce(b.e_author, b.author), b.publisher, 'English', b.isbn, b.rel, coalesce(b.e_format, 'Paperback'), 'pending_review'
from base b
where not exists (select 1 from public.manga_editions e where e.isbn_13 = b.isbn)
  and not exists (select 1 from public.catalogue_import_queue q where q.candidate_isbn_13 = b.isbn);
