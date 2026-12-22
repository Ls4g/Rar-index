-- Record of a live data change, applied 22 Dec 2026 at Shamar's request.
-- Japanese Sailor Moon vols 1-3, original tankobon (講談社コミックスなかよし,
-- 1992-1993), staged for human Catalogue review. From the MADB export
-- (earliest record on the original label; not the 2003 shinsoban, 2013
-- kanzenban, 2018 bunko or anime books). MADB stores ISBN-10; converted to
-- ISBN-13 with check digits verified. Author and publisher in English.
-- Series name "Sailor Moon", same as the English editions. No covers.
with madb as (select id from public.sources where name = 'Manga DataBase (MADB export)' limit 1),
v(vol, isbn, madb_id, label, rel) as (values
  ('1', '9784061787216', 'M257102', '美少女戦士セーラームーン 1', date '1992-07-06'),
  ('2', '9784061787315', 'M317617', '美少女戦士セーラームーン 2', date '1992-10-06'),
  ('3', '9784061787445', 'M257066', '美少女戦士セーラームーン 3', date '1993-04-06'))
insert into public.catalogue_import_queue (source_id, external_id, source_record_url, raw_payload, candidate_kind, candidate_title, candidate_series, candidate_volume_number, candidate_author, candidate_publisher, candidate_language, candidate_isbn_13, candidate_release_date, candidate_format, status)
select (select id from madb), 'madb-' || v.madb_id, 'https://mediaarts-db.artmuseums.go.jp/id/' || v.madb_id,
  jsonb_build_object('human_readable_url', 'https://ndlsearch.ndl.go.jp/search?cs=bib&keyword=' || v.isbn, 'human_readable_url_label', 'National Diet Library search (exact ISBN)',
    'madb_id', v.madb_id, 'madb_label', v.label, 'madb_brand', '講談社コミックスなかよし',
    'staff_request', jsonb_build_object('requested_by', 'SP', 'requested_at', now(), 'note', 'Japanese Sailor Moon vols 1-3, original Nakayoshi KC tankobon (1992-93), earliest edition in the MADB export. ISBN-10 converted to ISBN-13. Cover not set.')),
  'edition_candidate', v.label, 'Sailor Moon', v.vol, 'Naoko Takeuchi', 'Kodansha', 'Japanese', v.isbn, v.rel, null, 'pending_review'
from v
where not exists (select 1 from public.manga_editions e where e.isbn_13 = v.isbn)
  and not exists (select 1 from public.catalogue_import_queue q where q.candidate_isbn_13 = v.isbn);
