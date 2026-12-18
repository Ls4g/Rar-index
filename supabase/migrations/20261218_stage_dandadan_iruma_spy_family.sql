-- Record of a live data change, applied 18 Dec 2026 at Shamar's request.
-- Staged three ongoing English runs for human Catalogue review (pending_review;
-- nothing published until a person approves), released volumes only (on or
-- before 18 Dec 2026; announced future volumes left out):
-- Dandadan 1-22 (VIZ Media), Welcome to Demon School! Iruma-kun 1-23 (Vertical),
-- Spy x Family 1-16 (VIZ Media). Vol. 1 of Iruma-kun and Spy x Family were
-- already on RAR with the same ISBNs, so the guard skips them. Iruma-kun 2 was
-- also skipped: an earlier queue row for that ISBN had been rejected by a
-- reviewer, and that decision is left alone. Live result: 58 new rows
-- (Dandadan 1-22, Iruma-kun 3-23, Spy x Family 2-16).
-- ISBN-13 and English release date from Wikipedia's volume lists; every check
-- digit verified. Confirmed on the distributor's own page: Dandadan 1, 20
-- (out-of-sequence ISBN, real) and 22, Spy x Family 1 and 16 on Simon &
-- Schuster; Iruma-kun 23 on Penguin Random House, Iruma-kun 1 on Open Library.
-- Format Paperback. Each row links an AbeBooks exact-ISBN search. No covers.
-- Packed rows: <D|W|S><volume>:<ISBN-13 without 978>:<release yyyymmdd>.
with s as (select id from public.sources where name = 'Wikipedia (volume list)' limit 1),
run(k, series, author, publisher, url) as (values
  ('D', 'Dandadan', 'Yukinobu Tatsu', 'VIZ Media', 'https://en.wikipedia.org/wiki/List_of_Dandadan_chapters'),
  ('W', 'Welcome to Demon School! Iruma-kun', 'Osamu Nishi', 'Vertical', 'https://en.wikipedia.org/wiki/List_of_Welcome_to_Demon_School!_Iruma-kun_chapters'),
  ('S', 'Spy x Family', 'Tatsuya Endo', 'VIZ Media', 'https://en.wikipedia.org/wiki/List_of_Spy_%C3%97_Family_chapters')),
p as (
  select left(t, 1) as k, substring(split_part(t, ':', 1) from 2) as vol,
    '978' || split_part(t, ':', 2) as isbn, to_date(split_part(t, ':', 3), 'YYYYMMDD') as rel
  from regexp_split_to_table(trim(
    'D1:1974734634:20221011 D2:1974735303:20230110 D3:1974735310:20230411 ' ||
    'D4:1974737444:20230711 D5:1974740598:20231010 D6:1974742837:20240109 ' ||
    'D7:1974743391:20240409 D8:1974746019:20240716 D9:1974748976:20241015 ' ||
    'D10:1974749843:20241217 D11:1974751808:20250204 D12:1974752270:20250401 ' ||
    'D13:1974755110:20250603 D14:1974755752:20250805 D15:1974757923:20251007 ' ||
    'D16:1974757930:20251209 D17:1974761982:20260203 D18:1974761999:20260407 ' ||
    'D19:1974763672:20260609 D20:1974716470:20260811 D21:1974768417:20261006 ' ||
    'D22:1974769094:20261201 W1:1647292423:20230502 W2:1647292430:20230613 ' ||
    'W3:1647292539:20230815 W4:1647292546:20231107 W5:1647292553:20231226 ' ||
    'W6:1647292560:20240220 W7:1647292577:20240402 W8:1647292584:20240604 ' ||
    'W9:1647292591:20240813 W10:1647292607:20241008 W11:1647292614:20241203 ' ||
    'W12:1647294137:20250204 W13:1647294144:20250401 W14:1647294151:20250603 ' ||
    'W15:1647294168:20250805 W16:1647294175:20251007 W17:1647294182:20251202 ' ||
    'W18:1647294199:20260203 W19:1647294205:20260407 W20:1647294212:20260602 ' ||
    'W21:1647294229:20260804 W22:1647294236:20261006 W23:1647294243:20261208 ' ||
    'S1:1974715466:20200602 S2:1974717248:20200901 S3:1974718160:20201201 ' ||
    'S4:1974721030:20210302 S5:1974722945:20210601 S6:1974725137:20211005 ' ||
    'S7:1974728480:20220405 S8:1974734276:20220920 S9:1974736287:20230321 ' ||
    'S10:1974740673:20231017 S11:1974743292:20240319 S12:1974747054:20240806 ' ||
    'S13:1974751983:20250114 S14:1974756001:20250805 S15:1974759170:20251202 ' ||
    'S16:1974768523:20260901 '), '\s+') t
),
base as (select p.*, r.series, r.author, r.publisher, r.url from p join run r on r.k = p.k)
insert into public.catalogue_import_queue (source_id, external_id, source_record_url, raw_payload, candidate_kind, candidate_title, candidate_series, candidate_volume_number, candidate_author, candidate_publisher, candidate_language, candidate_isbn_13, candidate_release_date, candidate_format, status)
select (select id from s), 'isbn-' || b.isbn, b.url,
  jsonb_build_object(
    'human_readable_url', 'https://www.abebooks.com/servlet/SearchResults?isbn=' || b.isbn,
    'human_readable_url_label', 'AbeBooks exact-ISBN search',
    'staff_request', jsonb_build_object('requested_by', 'SP', 'requested_at', now(), 'note', 'Ongoing English run, released volumes only. ISBN and release date from the Wikipedia volume list (check digit verified); spot-checked on the distributor''s own page. Cover not set.')),
  'edition_candidate', b.series || ', Vol. ' || b.vol, b.series, b.vol, b.author, b.publisher, 'English', b.isbn, b.rel, 'Paperback', 'pending_review'
from base b
where not exists (select 1 from public.manga_editions e where e.isbn_13 = b.isbn)
  and not exists (select 1 from public.catalogue_import_queue q where q.candidate_isbn_13 = b.isbn);
