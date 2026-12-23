-- Record of a live data change, applied 23 Dec 2026 at Shamar's request.
-- English vols 1-3 for series whose Japanese vols were just staged and that
-- had no English edition on RAR. 21 rows, pending Catalogue review.
-- ISBN-13 and English release date from each series' Wikipedia volume list
-- (page wikitext); ISBN-10s (Kimi ni Todoke 1, Saint Seiya 1-3) converted,
-- every check digit verified. First English edition of each run: VIZ Media
-- (20th Century Boys 2009, Kimi ni Todoke 2009 singles, not the 2024
-- 2-in-1s; Saint Seiya / Knights of the Zodiac 2004), TokyoPop (GTO 2002),
-- Kodansha Comics (Slime manga 2017, not the Yen Press light novels; Seven
-- Deadly Sins 2014), Square Enix Manga & Books (Apothecary Diaries manga,
-- the Nekokurage version matching RAR's Japanese edition, 2020-21).
-- Not staged: Space Brothers (English is digital-only) and Salary Man
-- Kintaro (no English release). City Hunter, Frieren, Haikyu!!, One-Punch
-- Man and Rurouni Kenshin already have English vols 1-3. No covers.
with s as (select id from public.sources where name = 'Wikipedia (volume list)' limit 1),
v(series, author, publisher, url, vol, isbn, rel) as (values
  ('20th Century Boys', 'Naoki Urasawa', 'VIZ Media', 'https://en.wikipedia.org/wiki/List_of_20th_Century_Boys_chapters', '1', '9781591169222', date '2009-02-17'),
  ('20th Century Boys', 'Naoki Urasawa', 'VIZ Media', 'https://en.wikipedia.org/wiki/List_of_20th_Century_Boys_chapters', '2', '9781591169260', date '2009-04-21'),
  ('20th Century Boys', 'Naoki Urasawa', 'VIZ Media', 'https://en.wikipedia.org/wiki/List_of_20th_Century_Boys_chapters', '3', '9781421519227', date '2009-06-16'),
  ('Great Teacher Onizuka', 'Tooru Fujisawa', 'TokyoPop', 'https://en.wikipedia.org/wiki/List_of_Great_Teacher_Onizuka_chapters', '1', '9781931514934', date '2002-04-23'),
  ('Great Teacher Onizuka', 'Tooru Fujisawa', 'TokyoPop', 'https://en.wikipedia.org/wiki/List_of_Great_Teacher_Onizuka_chapters', '2', '9781931514965', date '2002-06-25'),
  ('Great Teacher Onizuka', 'Tooru Fujisawa', 'TokyoPop', 'https://en.wikipedia.org/wiki/List_of_Great_Teacher_Onizuka_chapters', '3', '9781931514491', date '2002-07-23'),
  ('Kimi ni Todoke', 'Karuho Shiina', 'VIZ Media', 'https://en.wikipedia.org/wiki/List_of_Kimi_ni_Todoke_chapters', '1', '9781421527550', date '2009-08-04'),
  ('Kimi ni Todoke', 'Karuho Shiina', 'VIZ Media', 'https://en.wikipedia.org/wiki/List_of_Kimi_ni_Todoke_chapters', '2', '9781421527567', date '2009-10-06'),
  ('Kimi ni Todoke', 'Karuho Shiina', 'VIZ Media', 'https://en.wikipedia.org/wiki/List_of_Kimi_ni_Todoke_chapters', '3', '9781421527574', date '2010-02-02'),
  ('Saint Seiya', 'Masami Kurumada', 'VIZ Media', 'https://en.wikipedia.org/wiki/List_of_Saint_Seiya_chapters_(series)', '1', '9781591162254', date '2004-01-21'),
  ('Saint Seiya', 'Masami Kurumada', 'VIZ Media', 'https://en.wikipedia.org/wiki/List_of_Saint_Seiya_chapters_(series)', '2', '9781591162261', date '2004-03-24'),
  ('Saint Seiya', 'Masami Kurumada', 'VIZ Media', 'https://en.wikipedia.org/wiki/List_of_Saint_Seiya_chapters_(series)', '3', '9781591162995', date '2004-05-19'),
  ('That Time I Got Reincarnated as a Slime', 'Fuse, Taiki Kawakami', 'Kodansha Comics', 'https://en.wikipedia.org/wiki/List_of_That_Time_I_Got_Reincarnated_as_a_Slime_volumes', '1', '9781632365064', date '2017-08-22'),
  ('That Time I Got Reincarnated as a Slime', 'Fuse, Taiki Kawakami', 'Kodansha Comics', 'https://en.wikipedia.org/wiki/List_of_That_Time_I_Got_Reincarnated_as_a_Slime_volumes', '2', '9781632365071', date '2017-10-31'),
  ('That Time I Got Reincarnated as a Slime', 'Fuse, Taiki Kawakami', 'Kodansha Comics', 'https://en.wikipedia.org/wiki/List_of_That_Time_I_Got_Reincarnated_as_a_Slime_volumes', '3', '9781632365088', date '2017-12-26'),
  ('The Apothecary Diaries', 'Natsu Hyuuga, Nekokurage, Itsuki Nanao', 'Square Enix Manga & Books', 'https://en.wikipedia.org/wiki/List_of_The_Apothecary_Diaries_volumes', '1', '9781646090709', date '2020-12-08'),
  ('The Apothecary Diaries', 'Natsu Hyuuga, Nekokurage, Itsuki Nanao', 'Square Enix Manga & Books', 'https://en.wikipedia.org/wiki/List_of_The_Apothecary_Diaries_volumes', '2', '9781646090716', date '2021-02-09'),
  ('The Apothecary Diaries', 'Natsu Hyuuga, Nekokurage, Itsuki Nanao', 'Square Enix Manga & Books', 'https://en.wikipedia.org/wiki/List_of_The_Apothecary_Diaries_volumes', '3', '9781646090723', date '2021-09-21'),
  ('The Seven Deadly Sins', 'Nakaba Suzuki', 'Kodansha Comics', 'https://en.wikipedia.org/wiki/List_of_The_Seven_Deadly_Sins_chapters', '1', '9781612629216', date '2014-03-25'),
  ('The Seven Deadly Sins', 'Nakaba Suzuki', 'Kodansha Comics', 'https://en.wikipedia.org/wiki/List_of_The_Seven_Deadly_Sins_chapters', '2', '9781612629230', date '2014-05-13'),
  ('The Seven Deadly Sins', 'Nakaba Suzuki', 'Kodansha Comics', 'https://en.wikipedia.org/wiki/List_of_The_Seven_Deadly_Sins_chapters', '3', '9781612629254', date '2014-07-08'))
insert into public.catalogue_import_queue (source_id, external_id, source_record_url, raw_payload, candidate_kind, candidate_title, candidate_series, candidate_volume_number, candidate_author, candidate_publisher, candidate_language, candidate_isbn_13, candidate_release_date, candidate_format, status)
select (select id from s), 'wikipedia-' || v.isbn, v.url,
  jsonb_build_object('human_readable_url', 'https://www.abebooks.com/servlet/SearchResults?isbn=' || v.isbn, 'human_readable_url_label', 'AbeBooks search (exact ISBN)',
    'staff_request', jsonb_build_object('requested_by', 'SP', 'requested_at', now(), 'note', 'English vols 1-3 to pair with the Japanese editions on RAR. Cover not set.')),
  'edition_candidate', v.series || ', Vol. ' || v.vol, v.series, v.vol, v.author, v.publisher, 'English', v.isbn, v.rel, 'Paperback', 'pending_review'
from v
where not exists (select 1 from public.manga_editions e where e.isbn_13 = v.isbn)
  and not exists (select 1 from public.catalogue_import_queue q where q.candidate_isbn_13 = v.isbn);
