-- Record of a live data change, applied 23 Dec 2026 at Shamar's request.
-- Japanese vols 2-3 for the 15 series that only had Japanese vol 1 on RAR,
-- staged for human Catalogue review (pending_review). 30 rows, from the MADB
-- export via scripts/madb-lookup.py next <vol 1 ISBN> 2 3: same title,
-- publisher and label as the vol 1 already on RAR (so City Hunter, Kinnikuman
-- and Saint Seiya are the bunko editions, matching their vol 1s; Rurouni
-- Kenshin is the original 1994-95 Jump Comics printing, not the 2006 reissue).
-- Check digits verified. Where MADB gives only a month, the release date is
-- left empty and the month kept in raw_payload; no day is invented.
-- Series, author and publisher as on the existing vol 1. No covers.
with madb as (select id from public.sources where name = 'Manga DataBase (MADB export)' limit 1),
v(series, author, publisher, vol, isbn, rel, madb_date, label, brand, madb_id) as (values
  ('20th Century Boys', 'Naoki Urasawa', 'Shogakukan', '2', '9784091855329', null::date, '2000-07', '20世紀少年 2', 'ビッグコミックス', 'M267760'),
  ('20th Century Boys', 'Naoki Urasawa', 'Shogakukan', '3', '9784091855336', null::date, '2000-10', '20世紀少年 3', 'ビッグコミックス', 'M267758'),
  ('City Hunter', 'Tsukasa Hojo', 'Shueisha', '2', '9784086171625', date '1996-06-23', '1996-06-23', 'シティーハンター 2', '集英社文庫 コミック版', 'M235439'),
  ('City Hunter', 'Tsukasa Hojo', 'Shueisha', '3', '9784086171632', date '1996-08-18', '1996-08-18', 'シティーハンター 3', '集英社文庫 コミック版', 'M234782'),
  ('Frieren: Beyond Journey''s End', 'Kanehito Yamada, Tsukasa Abe', 'Shogakukan', '2', '9784098501816', null::date, '2020-10', '葬送のフリーレン 2', '少年サンデーコミックス', 'M825822'),
  ('Frieren: Beyond Journey''s End', 'Kanehito Yamada, Tsukasa Abe', 'Shogakukan', '3', '9784098502851', null::date, '2020-12', '葬送のフリーレン 3', '少年サンデーコミックス', 'M828643'),
  ('Great Teacher Onizuka', 'Tooru Fujisawa', 'Kodansha', '2', '9784063124361', null::date, '1997-07', 'GTO 2', '少年マガジンコミックス', 'M364236'),
  ('Great Teacher Onizuka', 'Tooru Fujisawa', 'Kodansha', '3', '9784063124552', date '1997-09-17', '1997-09-17', 'GTO 3', '少年マガジンコミックス', 'M364233'),
  ('Haikyu!!', 'Haruichi Furudate', 'Shueisha', '2', '9784088704821', date '2012-08-08', '2012-08-08', 'ハイキュー!! 2', 'ジャンプ・コミックス', 'M387107'),
  ('Haikyu!!', 'Haruichi Furudate', 'Shueisha', '3', '9784088705217', date '2012-10-09', '2012-10-09', 'ハイキュー!! 3', 'ジャンプ・コミックス', 'M387108'),
  ('Kimi ni Todoke', 'Karuho Shiina', 'Shueisha', '2', '9784088460949', date '2006-09-30', '2006-09-30', '君に届け 2', 'マーガレットコミックス', 'M217984'),
  ('Kimi ni Todoke', 'Karuho Shiina', 'Shueisha', '3', '9784088461342', date '2007-01-30', '2007-01-30', '君に届け 3', 'マーガレットコミックス', 'M218141'),
  ('Kinnikuman', 'Yudetamago', 'Shueisha', '2', '9784086174336', date '1999-01-19', '1999-01-19', 'キン肉マン 2', '集英社文庫 コミック版', 'M293663'),
  ('Kinnikuman', 'Yudetamago', 'Shueisha', '3', '9784086174343', date '1999-03-23', '1999-03-23', 'キン肉マン 3', '集英社文庫 コミック版', 'M293653'),
  ('One-Punch Man', 'ONE, Yusuke Murata', 'Shueisha', '2', '9784088707020', date '2012-12-09', '2012-12-09', 'ワンパンマン 2', 'ジャンプ・コミックス', 'M377661'),
  ('One-Punch Man', 'ONE, Yusuke Murata', 'Shueisha', '3', '9784088707242', date '2013-04-09', '2013-04-09', 'ワンパンマン 3', 'ジャンプ・コミックス', 'M377662'),
  ('Rurouni Kenshin', 'Nobuhiro Watsuki', 'Shueisha', '2', '9784088715001', null::date, '1994-12', 'るろうに剣心 巻之2', 'ジャンプ・コミックス', 'M229883'),
  ('Rurouni Kenshin', 'Nobuhiro Watsuki', 'Shueisha', '3', '9784088715032', date '1995-02-08', '1995-02-08', 'るろうに剣心 巻之3', 'ジャンプ・コミックス', 'M229879'),
  ('Saint Seiya', 'Masami Kurumada', 'Shueisha', '2', '9784086176514', date '2001-01-23', '2001-01-23', '聖闘士星矢 2', '集英社文庫 コミック版', 'M284535'),
  ('Saint Seiya', 'Masami Kurumada', 'Shueisha', '3', '9784086176521', null::date, '2001-03', '聖闘士星矢 3', '集英社文庫 コミック版', 'M284531'),
  ('Salary Man Kintaro', 'Hiroshi Motomiya', 'Shueisha', '2', '9784088752754', null::date, '1995-03', 'サラリーマン金太郎 2', 'ヤングジャンプ・コミックス', 'M347900'),
  ('Salary Man Kintaro', 'Hiroshi Motomiya', 'Shueisha', '3', '9784088752761', null::date, '1995-06', 'サラリーマン金太郎 3', 'ヤングジャンプ・コミックス', 'M347899'),
  ('Space Brothers', 'Chuya Koyama', 'Kodansha', '2', '9784063727111', date '2008-06-23', '2008-06-23', '宇宙兄弟 2', 'モーニングKC', 'M290362'),
  ('Space Brothers', 'Chuya Koyama', 'Kodansha', '3', '9784063727326', date '2008-09-22', '2008-09-22', '宇宙兄弟 3', 'モーニングKC', 'M290361'),
  ('That Time I Got Reincarnated as a Slime', 'Fuse, Taiki Kawakami', 'Kodansha', '2', '9784063906233', date '2016-04-28', '2016-04-28', '転生したらスライムだった件 2', 'シリウスKC', 'M464569'),
  ('That Time I Got Reincarnated as a Slime', 'Fuse, Taiki Kawakami', 'Kodansha', '3', '9784063906660', date '2016-11-30', '2016-11-30', '転生したらスライムだった件 3', 'シリウスKC', 'M475475'),
  ('The Apothecary Diaries', 'Natsu Hyuuga, Nekokurage, Itsuki Nanao', 'Square Enix', '2', '9784757556409', null::date, '2018-02', '薬屋のひとりごと 2', 'ビッグガンガンコミックス', 'M516642'),
  ('The Apothecary Diaries', 'Natsu Hyuuga, Nekokurage, Itsuki Nanao', 'Square Enix', '3', '9784757557949', null::date, '2018-07', '薬屋のひとりごと 3', 'ビッグガンガンコミックス', 'M532855'),
  ('The Seven Deadly Sins', 'Nakaba Suzuki', 'Kodansha', '2', '9784063848526', date '2013-04-17', '2013-04-17', '七つの大罪 2', '講談社コミックスマガジン', 'M397152'),
  ('The Seven Deadly Sins', 'Nakaba Suzuki', 'Kodansha', '3', '9784063848847', date '2013-06-17', '2013-06-17', '七つの大罪 3', '講談社コミックスマガジン', 'M397153'))
insert into public.catalogue_import_queue (source_id, external_id, source_record_url, raw_payload, candidate_kind, candidate_title, candidate_series, candidate_volume_number, candidate_author, candidate_publisher, candidate_language, candidate_isbn_13, candidate_release_date, candidate_format, status)
select (select id from madb), 'madb-' || v.madb_id, 'https://mediaarts-db.artmuseums.go.jp/id/' || v.madb_id,
  jsonb_build_object('human_readable_url', 'https://ndlsearch.ndl.go.jp/search?cs=bib&keyword=' || v.isbn, 'human_readable_url_label', 'National Diet Library search (exact ISBN)',
    'madb_id', v.madb_id, 'madb_label', v.label, 'madb_brand', v.brand, 'madb_date', v.madb_date,
    'staff_request', jsonb_build_object('requested_by', 'SP', 'requested_at', now(), 'note', 'Japanese vols 2-3 for series with only vol 1 on RAR; same label as the vol 1. Cover not set.')),
  'edition_candidate', v.label, v.series, v.vol, v.author, v.publisher, 'Japanese', v.isbn, v.rel, null, 'pending_review'
from v
where not exists (select 1 from public.manga_editions e where e.isbn_13 = v.isbn)
  and not exists (select 1 from public.catalogue_import_queue q where q.candidate_isbn_13 = v.isbn)
;
