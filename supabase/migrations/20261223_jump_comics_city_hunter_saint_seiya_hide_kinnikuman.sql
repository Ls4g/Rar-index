-- Record of a live data change, applied 23 Dec 2026 at Shamar's request.
-- City Hunter, Saint Seiya and Kinnikuman: RAR's Japanese vol 1s are the
-- later bunko (集英社文庫 コミック版) reprints, but every sale Shamar logs is
-- the original Jump Comics edition. So:
-- 1) Rejected the 6 bunko vols 2-3 staged earlier today (via
--    apply_catalogue_review, reviewer SP).
-- 2) Staged the original Jump Comics vols 1-3 for City Hunter (1986) and
--    Saint Seiya (1986-87) from the MADB export. MADB stores ISBN-10;
--    converted to ISBN-13, check digits verified. Pending Catalogue review.
-- 3) Hid Kinnikuman (is_verified=false): its Jump Comics originals (1980)
--    predate ISBNs, so RAR can't hold them as exact editions yet.
-- 4) Excluded the one Kinnikuman sale (a Jump Comics printing, not the bunko
--    edition it was attached to), with a price_review_decisions row.
-- The bunko vol 1 sales for City Hunter (2) and Saint Seiya (1) are moved to
-- the Jump Comics vol 1s after those are approved (separate change).
select apply_catalogue_review(q.id, 'rejected', 'Bunko reprint; RAR tracks the original Jump Comics edition for this series. Rejected 23 Dec 2026 at Shamar''s request.', 'SP', null, null)
from public.catalogue_import_queue q
where q.status = 'pending_review' and q.candidate_isbn_13 in
  ('9784086171625','9784086171632','9784086176514','9784086176521','9784086174336','9784086174343');

with madb as (select id from public.sources where name = 'Manga DataBase (MADB export)' limit 1),
v(series, author, vol, isbn, rel, madb_date, label, madb_id) as (values
  ('City Hunter', 'Tsukasa Hojo', '1', '9784088523811', date '1986-01-15', '1986-01-15', 'シティーハンター 1', 'M235462'),
  ('City Hunter', 'Tsukasa Hojo', '2', '9784088523828', date '1986-04-15', '1986-04-15', 'シティーハンター 2', 'M235450'),
  ('City Hunter', 'Tsukasa Hojo', '3', '9784088523835', date '1986-06-15', '1986-06-15', 'シティーハンター 3', 'M235241'),
  ('Saint Seiya', 'Masami Kurumada', '1', '9784088517544', date '1986-09-15', '1986-09-15', '聖闘士星矢 1', 'M284745'),
  ('Saint Seiya', 'Masami Kurumada', '2', '9784088517551', date '1987-01-15', '1987-01-15', '聖闘士星矢 2', 'M284742'),
  ('Saint Seiya', 'Masami Kurumada', '3', '9784088517568', date '1987-03-15', '1987-03-15', '聖闘士星矢 3', 'M284730'))
insert into public.catalogue_import_queue (source_id, external_id, source_record_url, raw_payload, candidate_kind, candidate_title, candidate_series, candidate_volume_number, candidate_author, candidate_publisher, candidate_language, candidate_isbn_13, candidate_release_date, candidate_format, status)
select (select id from madb), 'madb-' || v.madb_id, 'https://mediaarts-db.artmuseums.go.jp/id/' || v.madb_id,
  jsonb_build_object('human_readable_url', 'https://ndlsearch.ndl.go.jp/search?cs=bib&keyword=' || v.isbn, 'human_readable_url_label', 'National Diet Library search (exact ISBN)',
    'madb_id', v.madb_id, 'madb_label', v.label, 'madb_brand', 'ジャンプ・コミックス', 'madb_date', v.madb_date,
    'staff_request', jsonb_build_object('requested_by', 'SP', 'requested_at', now(), 'note', 'Original Jump Comics edition (the one collectors sell), replacing the bunko reprint. ISBN-10 converted to ISBN-13. Cover not set.')),
  'edition_candidate', v.label, v.series, v.vol, v.author, 'Shueisha', 'Japanese', v.isbn, v.rel, null, 'pending_review'
from v
where not exists (select 1 from public.manga_editions e where e.isbn_13 = v.isbn)
  and not exists (select 1 from public.catalogue_import_queue q where q.candidate_isbn_13 = v.isbn);

update public.manga_editions set is_verified = false, updated_at = now()
where series ilike 'Kinnikuman%' and is_verified;

with t as (
  select p.id from public.price_observations p join public.manga_editions e on e.id = p.edition_id
  where e.series ilike 'Kinnikuman%' and p.match_status = 'verified_match'
), d as (
  insert into public.price_review_decisions (observation_id, decision, decision_notes, reviewed_by)
  select t.id, 'excluded', 'Jump Comics printing attached to the bunko vol 1 by mistake; RAR has no Jump Comics Kinnikuman edition yet (originals predate ISBNs). Excluded 23 Dec 2026 at Shamar''s request; Kinnikuman hidden for now.', 'SP'
  from t returning observation_id
)
update public.price_observations p set match_status = 'excluded', is_verified = false, updated_at = now()
from t where p.id = t.id;
