-- Record of a live data change, applied 19 Dec 2026 at Shamar's request.
-- Japanese vols 1-3 (original first edition line) of the 21 series given
-- English runs on 18 Dec, staged for human Catalogue review (pending_review).
-- Volumes already on RAR or already in the queue (any status, incl. earlier
-- rejections) are skipped by the guards.
-- 19 series from the MADB export: per volume, the earliest record of the
-- original tankobon label (no bunko, kanzenban, Jump Remix or other reissues).
-- Where RAR already had Vol 1-3 the ISBNs matched these picks exactly.
-- MADB month-only dates are stored as the 1st of that month, as on 16 Dec.
-- Fullmetal Alchemist 1-3 (MADB holds only the 2009/2011 reissues) and
-- Dandadan 2-3 (MADB starts at Vol 12) from Wikipedia's Japanese ISBN and
-- date, checked on the National Diet Library: FMA 1, Dandadan 2 and 3 exact;
-- FMA 2-3 only via the Gangan Comics series set record. FMA 1-3 published by
-- Enix (pre-2003 merger into Square Enix). Format left unset. No covers.
-- Live result: 62 wanted, 32 staged. 27 were already on RAR; 3 were skipped
-- because a reviewer had rejected them earlier and that decision stands until
-- Shamar says otherwise: Initial D 3, Tokyo Ghoul 1, Fullmetal Alchemist 1.
with madb as (select id from public.sources where name = 'Manga DataBase (MADB export)' limit 1),
wk as (select id from public.sources where name = 'Wikipedia (volume list)' limit 1),
v(series, vol, isbn, madb_id, label, brand, rel, author, publisher) as (values
  ('Assassination Classroom', '1', '9784088705965', 'M390273', '暗殺教室 1', 'JUMP COMICS', '2012-11-07'::date, 'Yusei Matsui', 'Shueisha'),
  ('Assassination Classroom', '2', '9784088706047', 'M390274', '暗殺教室 2', 'ジャンプ・コミックス', '2012-12-31'::date, 'Yusei Matsui', 'Shueisha'),
  ('Assassination Classroom', '3', '9784088706337', 'M390275', '暗殺教室 3', 'ジャンプ・コミックス', '2013-03-09'::date, 'Yusei Matsui', 'Shueisha'),
  ('Bleach', '1', '9784088732138', 'M286512', 'Bleach 1', 'ジャンプ・コミックス', '2002-01-01'::date, 'Tite Kubo', 'Shueisha'),
  ('Bleach', '2', '9784088732374', 'M286513', 'Bleach 2', 'ジャンプ・コミックス', '2002-03-01'::date, 'Tite Kubo', 'Shueisha'),
  ('Bleach', '3', '9784088732756', 'M286514', 'Bleach 3', 'ジャンプ・コミックス', '2002-06-01'::date, 'Tite Kubo', 'Shueisha'),
  ('Demon Slayer: Kimetsu no Yaiba', '1', '9784088807232', 'M464950', '鬼滅の刃 1', 'ジャンプコミックス', '2016-06-08'::date, 'Koyoharu Gotouge', 'Shueisha'),
  ('Demon Slayer: Kimetsu no Yaiba', '2', '9784088807553', 'M470986', '鬼滅の刃 2', 'ジャンプコミックス', '2016-08-09'::date, 'Koyoharu Gotouge', 'Shueisha'),
  ('Demon Slayer: Kimetsu no Yaiba', '3', '9784088807959', 'M473904', '鬼滅の刃 3', 'ジャンプコミックス', '2016-10-09'::date, 'Koyoharu Gotouge', 'Shueisha'),
  ('Fairy Tail', '1', '9784063637717', 'M191486', 'FAIRY TAIL 1', 'SHONEN MAGAZINE COMICS', '2006-12-15'::date, 'Hiro Mashima', 'Kodansha'),
  ('Fairy Tail', '2', '9784063637823', 'M191487', 'FAIRY TAIL 2', 'SHONEN MAGAZINE COMICS', '2007-01-17'::date, 'Hiro Mashima', 'Kodansha'),
  ('Fairy Tail', '3', '9784063638103', 'M191489', 'FAIRY TAIL 3', 'SHONEN MAGAZINE COMICS', '2007-03-16'::date, 'Hiro Mashima', 'Kodansha'),
  ('Gantz', '1', '9784088761053', 'M255168', 'GANTZ 1', 'ヤングジャンプ・コミックス', '2000-12-16'::date, 'Hiroya Oku', 'Shueisha'),
  ('Gantz', '2', '9784088761398', 'M255167', 'GANTZ 2', 'ヤングジャンプ・コミックス', '2001-03-01'::date, 'Hiroya Oku', 'Shueisha'),
  ('Gantz', '3', '9784088761633', 'M255166', 'GANTZ 3', 'ヤングジャンプ・コミックス', '2001-06-01'::date, 'Hiroya Oku', 'Shueisha'),
  ('Hunter × Hunter', '1', '9784088725710', 'M208097', 'Hunter×hunter no.1', 'ジャンプ・コミックス', '1998-06-09'::date, 'Yoshihiro Togashi', 'Shueisha'),
  ('Hunter × Hunter', '2', '9784088726069', 'M208081', 'Hunter×hunter no.2', 'ジャンプ・コミックス', '1998-09-07'::date, 'Yoshihiro Togashi', 'Shueisha'),
  ('Hunter × Hunter', '3', '9784088726304', 'M208080', 'Hunter×hunter no.3', 'ジャンプ・コミックス', '1998-11-01'::date, 'Yoshihiro Togashi', 'Shueisha'),
  ('Initial D', '1', '9784063235678', 'M203395', '頭文字D 1', 'ヤンマガKC', '1995-11-01'::date, 'Shuichi Shigeno', 'Kodansha'),
  ('Initial D', '2', '9784063235838', 'M203422', '頭文字D 2', 'ヤンマガKC', '1996-02-01'::date, 'Shuichi Shigeno', 'Kodansha'),
  ('Initial D', '3', '9784063235982', 'M203416', '頭文字D 3', 'ヤンマガKC', '1996-05-01'::date, 'Shuichi Shigeno', 'Kodansha'),
  ('Inuyasha', '1', '9784091252012', 'M288996', '犬夜叉 1', '少年サンデーコミックス', '1997-05-15'::date, 'Rumiko Takahashi', 'Shogakukan'),
  ('Inuyasha', '2', '9784091252029', 'M306992', '犬夜叉 2', '少年サンデーコミックス', '1997-07-15'::date, 'Rumiko Takahashi', 'Shogakukan'),
  ('Inuyasha', '3', '9784091252036', 'M306985', '犬夜叉 3', '少年サンデーコミックス', '1997-11-15'::date, 'Rumiko Takahashi', 'Shogakukan'),
  ('Jujutsu Kaisen', '1', '9784088815169', 'M532039', '呪術廻戦 1', 'ジャンプコミックス', '2018-07-01'::date, 'Gege Akutami', 'Shueisha'),
  ('Jujutsu Kaisen', '2', '9784088816081', 'M529159', '呪術廻戦 2', 'ジャンプコミックス', '2018-09-01'::date, 'Gege Akutami', 'Shueisha'),
  ('Jujutsu Kaisen', '3', '9784088816661', 'M522881', '呪術廻戦 3', 'ジャンプコミックス', '2018-12-01'::date, 'Gege Akutami', 'Shueisha'),
  ('Monster', '1', '9784091836519', 'M267985', 'MONSTER 1', 'ビッグコミックス', '1995-08-01'::date, 'Naoki Urasawa', 'Shogakukan'),
  ('Monster', '2', '9784091836526', 'M267981', 'Monster 2', 'ビッグコミックス', '1995-11-01'::date, 'Naoki Urasawa', 'Shogakukan'),
  ('Monster', '3', '9784091836533', 'M267975', 'Monster chapter 3', 'ビッグコミックス', '1996-06-01'::date, 'Naoki Urasawa', 'Shogakukan'),
  ('Naruto', '1', '9784088728407', 'M252156', 'NARUTO 巻ノ1', 'ジャンプ・コミックス', '2000-03-01'::date, 'Masashi Kishimoto', 'Shueisha'),
  ('Naruto', '2', '9784088728780', 'M252151', 'NARUTO 巻ノ2', 'ジャンプ・コミックス', '2000-06-01'::date, 'Masashi Kishimoto', 'Shueisha'),
  ('Naruto', '3', '9784088728988', 'M252113', 'NARUTO 巻ノ3', 'ジャンプ・コミックス', '2000-08-01'::date, 'Masashi Kishimoto', 'Shueisha'),
  ('Slam Dunk', '1', '9784088716114', 'M291267', 'SLAM DUNK #1', 'ジャンプ・コミックス', '1991-02-15'::date, 'Takehiko Inoue', 'Shueisha'),
  ('Slam Dunk', '2', '9784088716121', 'M292484', 'SLAM DUNK #2', 'ジャンプ・コミックス', '1991-06-15'::date, 'Takehiko Inoue', 'Shueisha'),
  ('Slam Dunk', '3', '9784088716138', 'M292483', 'SLAM DUNK #3', 'ジャンプ・コミックス', '1991-07-15'::date, 'Takehiko Inoue', 'Shueisha'),
  ('Spy x Family', '1', '9784088820118', 'M808478', 'SPY×FAMILY 1', 'JUMP COMICS+', '2019-07-01'::date, 'Tatsuya Endo', 'Shueisha'),
  ('Spy x Family', '2', '9784088821207', 'M812365', 'SPY×FAMILY 2', 'JUMP COMICS+', '2019-10-01'::date, 'Tatsuya Endo', 'Shueisha'),
  ('Spy x Family', '3', '9784088821832', 'M815815', 'SPY×FAMILY 3', 'JUMP COMICS+', '2020-01-01'::date, 'Tatsuya Endo', 'Shueisha'),
  ('The Promised Neverland', '1', '9784088808727', 'M476729', '約束のネバーランド 1', 'ジャンプコミックス', '2016-12-07'::date, 'Kaiu Shirai, Posuka Demizu', 'Shueisha'),
  ('The Promised Neverland', '2', '9784088810065', 'M478791', '約束のネバーランド 2', 'ジャンプコミックス', '2017-02-08'::date, 'Kaiu Shirai, Posuka Demizu', 'Shueisha'),
  ('The Promised Neverland', '3', '9784088810775', 'M480956', '約束のネバーランド 3', 'ジャンプコミックス', '2017-04-09'::date, 'Kaiu Shirai, Posuka Demizu', 'Shueisha'),
  ('Tokyo Ghoul', '1', '9784088792729', 'M392072', '東京喰種 1', 'ヤングジャンプ・コミックス', '2012-02-01'::date, 'Sui Ishida', 'Shueisha'),
  ('Tokyo Ghoul', '2', '9784088792910', 'M392073', '東京喰種 2', 'ヤングジャンプ・コミックス', '2012-03-01'::date, 'Sui Ishida', 'Shueisha'),
  ('Tokyo Ghoul', '3', '9784088793573', 'M392074', '東京喰種 3', 'ヤングジャンプ・コミックス', '2012-06-01'::date, 'Sui Ishida', 'Shueisha'),
  ('Welcome to Demon School! Iruma-kun', '1', '9784253225168', 'M484991', '魔入りました!入間くん VOL.1', 'SHŌNEN CHAMPION COMICS', '2017-07-01'::date, 'Osamu Nishi', 'Akita Shoten'),
  ('Welcome to Demon School! Iruma-kun', '2', '9784253225175', 'M497831', '魔入りました!入間くん VOL.2', 'SHŌNEN CHAMPION COMICS', '2017-10-01'::date, 'Osamu Nishi', 'Akita Shoten'),
  ('Welcome to Demon School! Iruma-kun', '3', '9784253225182', 'M514362', '魔入りました!入間くん VOL.3', 'SHŌNEN CHAMPION COMICS', '2017-12-01'::date, 'Osamu Nishi', 'Akita Shoten'),
  ('Your Lie in April', '1', '9784063713015', 'M390696', '四月は君の嘘 1', 'KCGM', '2011-09-01'::date, 'Naoshi Arakawa', 'Kodansha'),
  ('Your Lie in April', '2', '9784063713176', 'M390697', '四月は君の嘘 2', 'KCGM', '2012-01-17'::date, 'Naoshi Arakawa', 'Kodansha'),
  ('Your Lie in April', '3', '9784063713275', 'M390698', '四月は君の嘘 3', 'KCGM', '2012-05-17'::date, 'Naoshi Arakawa', 'Kodansha'),
  ('Yu-Gi-Oh!', '1', '9784088723112', 'M304849', '遊・戯・王 1', 'ジャンプ・コミックス', '1997-03-09'::date, 'Kazuki Takahashi', 'Shueisha'),
  ('Yu-Gi-Oh!', '2', '9784088723129', 'M304847', '遊・戯・王 2', 'ジャンプ・コミックス', '1997-05-01'::date, 'Kazuki Takahashi', 'Shueisha'),
  ('Yu-Gi-Oh!', '3', '9784088723136', 'M304846', '遊・戯・王 3', 'ジャンプ・コミックス', '1997-07-01'::date, 'Kazuki Takahashi', 'Shueisha'),
  ('YuYu Hakusho', '1', '9784088712734', 'M222565', '幽☆遊☆白書 第1巻', 'ジャンプ・コミックス', '1991-04-15'::date, 'Yoshihiro Togashi', 'Shueisha'),
  ('YuYu Hakusho', '2', '9784088712741', 'M221750', '幽☆遊☆白書 第2巻', 'ジャンプ・コミックス', '1991-06-01'::date, 'Yoshihiro Togashi', 'Shueisha'),
  ('YuYu Hakusho', '3', '9784088712758', 'M221742', '幽☆遊☆白書 第3巻', 'ジャンプ・コミックス', '1991-09-01'::date, 'Yoshihiro Togashi', 'Shueisha')),
w(series, vol, isbn, rel, url, author, publisher, label, ndl_note) as (values
  ('Fullmetal Alchemist', '1', '9784757506206', '2002-01-22'::date, 'https://en.wikipedia.org/wiki/List_of_Fullmetal_Alchemist_chapters', 'Hiromu Arakawa', 'Enix', '鋼の錬金術師 1', 'NDL record matches exactly (Enix, Gangan Comics, 2002.2).'),
  ('Fullmetal Alchemist', '2', '9784757506992', '2002-05-22'::date, 'https://en.wikipedia.org/wiki/List_of_Fullmetal_Alchemist_chapters', 'Hiromu Arakawa', 'Enix', '鋼の錬金術師 2', 'NDL returns only the Gangan Comics series set record (2002-2010) for this ISBN, no single-volume record.'),
  ('Fullmetal Alchemist', '3', '9784757507913', '2002-09-21'::date, 'https://en.wikipedia.org/wiki/List_of_Fullmetal_Alchemist_chapters', 'Hiromu Arakawa', 'Enix', '鋼の錬金術師 3', 'NDL returns only the Gangan Comics series set record (2002-2010) for this ISBN, no single-volume record.'),
  ('Dandadan', '2', '9784088828046', '2021-10-04'::date, 'https://en.wikipedia.org/wiki/List_of_Dandadan_chapters', 'Yukinobu Tatsu', 'Shueisha', 'ダンダダン 2', 'NDL record matches (ダンダダン 2, 集英社, 2021.10).'),
  ('Dandadan', '3', '9784088828541', '2021-12-03'::date, 'https://en.wikipedia.org/wiki/List_of_Dandadan_chapters', 'Yukinobu Tatsu', 'Shueisha', 'ダンダダン 3', 'NDL record matches (ダンダダン 3, 集英社, 2021.12).')),
rows as (
  select (select id from madb) source_id, 'madb-' || madb_id external_id, 'https://mediaarts-db.artmuseums.go.jp/id/' || madb_id source_url,
    jsonb_build_object('human_readable_url', 'https://ndlsearch.ndl.go.jp/search?cs=bib&keyword=' || isbn, 'human_readable_url_label', 'National Diet Library search (exact ISBN)',
      'madb_id', madb_id, 'madb_label', label, 'madb_brand', brand,
      'staff_request', jsonb_build_object('requested_by', 'SP', 'requested_at', now(), 'note', 'Japanese vols 1-3 for a series given an English run on 18 Dec. MADB export, original label (' || brand || '), earliest edition. Cover not set.')) payload,
    label, series, vol, author, publisher, isbn, rel
  from v
  union all
  select (select id from wk), 'isbn-' || isbn, url,
    jsonb_build_object('human_readable_url', 'https://ndlsearch.ndl.go.jp/search?cs=bib&keyword=' || isbn, 'human_readable_url_label', 'National Diet Library search (exact ISBN)',
      'staff_request', jsonb_build_object('requested_by', 'SP', 'requested_at', now(), 'note', 'Japanese vols 1-3; not in the MADB export. ISBN and date from the Wikipedia volume list. ' || ndl_note || ' Cover not set.')),
    label, series, vol, author, publisher, isbn, rel
  from w
)
insert into public.catalogue_import_queue (source_id, external_id, source_record_url, raw_payload, candidate_kind, candidate_title, candidate_series, candidate_volume_number, candidate_author, candidate_publisher, candidate_language, candidate_isbn_13, candidate_release_date, candidate_format, status)
select r.source_id, r.external_id, r.source_url, r.payload, 'edition_candidate', r.label, r.series, r.vol, r.author, r.publisher, 'Japanese', r.isbn, r.rel, null, 'pending_review'
from rows r
where not exists (select 1 from public.manga_editions e where e.isbn_13 = r.isbn)
  and not exists (select 1 from public.catalogue_import_queue q where q.candidate_isbn_13 = r.isbn);
