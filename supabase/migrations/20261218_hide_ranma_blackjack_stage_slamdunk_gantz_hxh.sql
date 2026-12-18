-- Record of a live data change, applied 18 Dec 2026 at Shamar's request.
-- 1) Hid Ranma 1/2 (English and Japanese Vol 1) and Black Jack (English 1-2)
--    for now (is_verified=false).
-- 2) Staged for human Catalogue review (pending_review; nothing published
--    until a person approves): Slam Dunk (VIZ) 4-31, Gantz (Dark Horse) 2-37,
--    Hunter x Hunter (VIZ) 16-20. 69 rows.
-- ISBN-13 and English release date from Wikipedia's volume lists (page
-- wikitext); every check digit verified, and the lists match every ISBN RAR
-- already had for these runs. Slam Dunk 4-5 release dates left empty: the
-- list only dates the earlier Gutsoon printing, not VIZ's. Series, publisher
-- and format copied from RAR's verified Vol 1; author too, falling back to
-- the creator's name. Each row links an AbeBooks exact-ISBN search.
-- Packed rows: <S|G|H><volume>:<ISBN-13 without 978>:<yyyymmdd or 0>.
update public.manga_editions set is_verified = false, updated_at = now()
where (series ilike 'Ranma%' or series ilike 'Black Jack%') and is_verified;

with s as (select id from public.sources where name = 'Wikipedia (volume list)' limit 1),
run(k, series_like, publisher, author, url) as (values
  ('S', 'Slam Dunk', 'VIZ Media', 'Takehiko Inoue', 'https://en.wikipedia.org/wiki/List_of_Slam_Dunk_chapters'),
  ('G', 'Gantz', 'Dark Horse Comics', 'Hiroya Oku', 'https://en.wikipedia.org/wiki/List_of_Gantz_chapters'),
  ('H', 'Hunter × Hunter', 'VIZ Media', 'Yoshihiro Togashi', 'https://en.wikipedia.org/wiki/List_of_Hunter_%C3%97_Hunter_chapters')),
p as (
  select left(t, 1) as k, substring(split_part(t, ':', 1) from 2) as vol,
    '978' || split_part(t, ':', 2) as isbn,
    case when split_part(t, ':', 3) = '0' then null else to_date(split_part(t, ':', 3), 'YYYYMMDD') end as rel
  from regexp_split_to_table(trim(
    'S4:1421519869:0 S5:1421519876:0 S6:1421519883:20091006 ' ||
    'S7:1421528625:20091201 S8:1421528632:20100202 S9:1421528649:20100406 ' ||
    'S10:1421528656:20100601 S11:1421528663:20100803 S12:1421528670:20101005 ' ||
    'S13:1421528687:20101207 S14:1421533216:20110201 S15:1421533223:20110405 ' ||
    'S16:1421533230:20110607 S17:1421533247:20110802 S18:1421533254:20111004 ' ||
    'S19:1421533261:20111206 S20:1421533278:20120207 S21:1421533285:20120403 ' ||
    'S22:1421533292:20120605 S23:1421533308:20120807 S24:1421533315:20121002 ' ||
    'S25:1421533322:20121204 S26:1421533339:20130205 S27:1421533346:20130402 ' ||
    'S28:1421533353:20130604 S29:1421533360:20130806 S30:1421533377:20131001 ' ||
    'S31:1421533384:20131203 G2:1595821881:20081001 G3:1595822321:20090121 ' ||
    'G4:1595822505:20090408 G5:1595823014:20090624 G6:1595823205:20090826 ' ||
    'G7:1595823731:20091014 G8:1595823830:20091224 G9:1595824523:20100303 ' ||
    'G10:1595824592:20100331 G11:1595825186:20100526 G12:1595825261:20100728 ' ||
    'G13:1595825872:20100929 G14:1595825988:20101124 G15:1595826626:20110105 ' ||
    'G16:1595826633:20110316 G17:1595826640:20110518 G18:1595827760:20110803 ' ||
    'G19:1595828132:20111019 G20:1595828460:20111221 G21:1595828477:20120222 ' ||
    'G22:1595828484:20120418 G23:1595828491:20120620 G24:1595829078:20120815 ' ||
    'G25:1595829085:20121024 G26:1616550486:20130123 G27:1616550493:20130417 ' ||
    'G28:1616550509:20130724 G29:1616551506:20131023 G30:1616551513:20140129 ' ||
    'G31:1616551520:20140423 G32:1616554286:20140723 G33:1616554293:20141022 ' ||
    'G34:1616555733:20150204 G35:1616555863:20150422 G36:1616555870:20150722 ' ||
    'G37:1616555887:20151028 H16:1421510729:20070904 H17:1421510736:20071106 ' ||
    'H18:1421514710:20080101 H19:1421517865:20080304 H20:1421517872:20080506 '), '\s+') t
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
    'staff_request', jsonb_build_object('requested_by', 'SP', 'requested_at', now(), 'note', 'Completing an English run. ISBN and release date from the Wikipedia volume list (check digit verified; the list matches every ISBN RAR already has for this run). Series, publisher and format copied from the RAR Vol 1. Cover not set.')),
  'edition_candidate', b.series || ', Vol. ' || b.vol, b.series, b.vol, coalesce(b.e_author, b.author), b.publisher, 'English', b.isbn, b.rel, coalesce(b.e_format, 'Paperback'), 'pending_review'
from base b
where not exists (select 1 from public.manga_editions e where e.isbn_13 = b.isbn)
  and not exists (select 1 from public.catalogue_import_queue q where q.candidate_isbn_13 = b.isbn);
