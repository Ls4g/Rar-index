-- Record of a live data change, applied 16 Dec 2026 at Shamar's request.
-- Staged the Japanese vols 2-3 missing from the vols 1-3 pricing checklist for
-- human Catalogue review (pending_review; nothing published until approved),
-- from the MADB export (now kept compact at data/madb/): for each series, the
-- volume with the same title, publisher and label as RAR's Japanese Vol 1,
-- earliest edition (Dragon Ball: the 1986 originals, not the 2002 reissue).
-- 24 staged. Not staged: Doraemon 3 (the 1974 original has no ISBN in MADB;
-- only a 2024 reprint does) and Initial D 3 (that ISBN was already rejected in
-- Catalogue review on 31 Aug 2026). Each row links an Amazon Japan exact-ISBN
-- page (ISBN-10 computed from the ISBN-13) and, where MADB has one, NDL Search.
-- Adds the source 'Manga DataBase (MADB export)' (catalog, trust tier 2).
with src as (
  insert into public.sources (name, base_url, source_type, trust_tier, notes)
  select 'Manga DataBase (MADB export)', 'https://mediaarts-db.artmuseums.go.jp', 'catalog', 2, 'Japan Media Arts Database bulk export (metadata101.json, NDL-sourced), staff-supplied. Kept compact in the repo at data/madb/.'
  where not exists (select 1 from public.sources where name = 'Manga DataBase (MADB export)')
  returning id
), s as (select id from src union all select id from public.sources where name = 'Manga DataBase (MADB export)'),
v(series, vol, isbn, madb_id, label, brand, rel, ndl_url) as (values
  ('Baki the Grappler', '2', '9784253053105', 'M328515', 'グラップラー刃牙 2', '少年チャンピオン・コミックス', '1992-05-01'::date, ''),
  ('Baki the Grappler', '3', '9784253053112', 'M328514', 'グラップラー刃牙 3', '少年チャンピオン・コミックス', '1992-07-01'::date, ''),
  ('Captain Tsubasa', '2', '9784088512822', 'M1079321', 'キャプテン翼 第2巻', 'Jump comics = ジャンプ・コミックス', '1982-05-27'::date, 'https://ndlsearch.ndl.go.jp/books/R100000002-I033813952'),
  ('Captain Tsubasa', '3', '9784088512839', 'M1079269', 'キャプテン翼 第3巻', 'Jump comics = ジャンプ・コミックス', '1982-08-27'::date, 'https://ndlsearch.ndl.go.jp/books/R100000002-I033813953'),
  ('Demon Slayer: Kimetsu no Yaiba', '2', '9784088807553', 'M470986', '鬼滅の刃 2', 'ジャンプコミックス', '2016-08-09'::date, ''),
  ('Demon Slayer: Kimetsu no Yaiba', '3', '9784088807959', 'M473904', '鬼滅の刃 3', 'ジャンプコミックス', '2016-10-09'::date, ''),
  ('Doraemon', '2', '9784091400024', 'M328866', 'ドラえもん 2', 'てんとう虫コミックス', '1974-09-01'::date, ''),
  ('Dragon Ball', '2', '9784088518329', 'M307333', 'ドラゴンボール 巻2', 'ジャンプ・コミックス', '1986-01-15'::date, ''),
  ('Dragon Ball', '3', '9784088518336', 'M307324', 'ドラゴンボール 3', 'ジャンプコミックス', '1986-06-15'::date, ''),
  ('Fist of the North Star', '2', '9784087826029', 'M313600', '北斗の拳 vol.2', '', '1991-09-01'::date, ''),
  ('Fist of the North Star', '3', '9784087826036', 'M810711', '北斗の拳 vol. 3', '', '1991-10-01'::date, ''),
  ('Hajime no Ippo', '2', '9784063115437', 'M521737', 'はじめの一歩 2', '講談社コミックスマガジン', '1990-03-01'::date, ''),
  ('Hajime no Ippo', '3', '9784063115666', 'M521775', 'はじめの一歩 3', '講談社コミックスマガジン', '1990-05-01'::date, ''),
  ('Hunter × Hunter', '2', '9784088726069', 'M208081', 'Hunter×hunter no.2', 'ジャンプ・コミックス', '1998-09-07'::date, ''),
  ('Hunter × Hunter', '3', '9784088726304', 'M208080', 'Hunter×hunter no.3', 'ジャンプ・コミックス', '1998-11-01'::date, ''),
  ('Initial D', '3', '9784063235982', 'M203416', '頭文字D 3', 'ヤンマガKC', '1996-05-01'::date, ''),
  ('JoJo''s Bizarre Adventure', '2', '9784088511276', 'M279331', 'ジョジョの奇妙な冒険 2', 'ジャンプコミックス', '1988-01-15'::date, ''),
  ('JoJo''s Bizarre Adventure', '3', '9784088511283', 'M279322', 'ジョジョの奇妙な冒険 3', 'ジャンプコミックス', '1988-04-15'::date, ''),
  ('Jujutsu Kaisen', '3', '9784088816661', 'M522881', '呪術廻戦 3', 'ジャンプコミックス', '2018-12-01'::date, ''),
  ('Kingdom', '2', '9784088771298', 'M323741', 'キングダム 2', 'ヤングジャンプ・コミックス', '2006-08-23'::date, ''),
  ('Kingdom', '3', '9784088771717', 'M323740', 'キングダム 3', 'ヤングジャンプ・コミックス', '2006-11-22'::date, ''),
  ('One Piece', '2', '9784088725444', 'M189771', 'ONE PIECE 巻2', 'ジャンプ・コミックス', '1998-04-08'::date, ''),
  ('One Piece', '3', '9784088725697', 'M189763', 'ONE PIECE 巻3', 'ジャンプ・コミックス', '1998-06-09'::date, ''),
  ('Slam Dunk', '2', '9784088716121', 'M292484', 'SLAM DUNK #2', 'ジャンプ・コミックス', '1991-06-15'::date, ''),
  ('Slam Dunk', '3', '9784088716138', 'M292483', 'SLAM DUNK #3', 'ジャンプ・コミックス', '1991-07-15'::date, '')),
base as (
  select v.*, e.publisher, e.author, e.format, e.isbn_13 vol1_isbn
  from v join public.manga_editions e on e.series = v.series and e.language = 'Japanese' and e.volume_number = '1' and e.is_verified and e.printing_of_edition_id is null
), ins as (
  insert into public.catalogue_import_queue (source_id, external_id, source_record_url, raw_payload, candidate_kind, candidate_title, candidate_series, candidate_volume_number, candidate_author, candidate_publisher, candidate_language, candidate_isbn_13, candidate_release_date, candidate_format, status)
  select (select id from s limit 1), 'madb-' || b.madb_id, 'https://mediaarts-db.artmuseums.go.jp/id/' || b.madb_id,
    jsonb_strip_nulls(jsonb_build_object(
      'human_readable_url', 'https://www.amazon.co.jp/dp/' || substring(b.isbn, 4, 9) || (select case when c = 10 then 'X' else c::text end from (select (11 - (sum((11 - i) * substring(b.isbn, 3 + i, 1)::int) % 11)) % 11 c from generate_series(1, 9) i) t),
      'human_readable_url_label', 'Amazon Japan exact-ISBN page',
      'ndl_search_url', nullif(b.ndl_url, ''),
      'madb_id', b.madb_id, 'madb_label', b.label, 'madb_brand', b.brand,
      'staff_request', jsonb_build_object('requested_by', 'SP', 'requested_at', now(), 'note', 'Missing Japanese vol 2-3 from the vols 1-3 pricing checklist. From the MADB export: same title, publisher and label (' || b.brand || ') as RAR''s Vol 1 (ISBN ' || b.vol1_isbn || '), earliest edition. Series, publisher, author and format copied from that Vol 1. Cover not set.'))),
    'edition_candidate', b.label, b.series, b.vol, b.author, b.publisher, 'Japanese', b.isbn, b.rel, b.format, 'pending_review'
  from base b
  where not exists (select 1 from public.manga_editions e where e.isbn_13 = b.isbn)
    and not exists (select 1 from public.catalogue_import_queue q where q.candidate_isbn_13 = b.isbn)
  returning candidate_series
)
select (select count(*) from v) wanted, (select count(*) from base) with_vol1, (select count(*) from ins) staged;
