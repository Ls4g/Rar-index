-- Fix the reviewer link on the Japanese originals batch staged earlier today.
-- The MADB records carry no NDL page URL, so "Check source" pointed at the
-- literal text "None" (404). Point it at the MADB record page, which shows the
-- ISBN, publisher, label and date, file it under the Media Arts Database
-- source, and keep an exact-ISBN NDL Search link in the payload.
-- Only still-pending rows of that batch change; nothing else is touched.

begin;

update public.catalogue_import_queue q
set source_record_url = 'https://mediaarts-db.artmuseums.go.jp/id/' || (q.raw_payload->'madb_counterpart_batch'->>'madb_id'),
    source_id = (select id from public.sources where name = 'Media Arts Database'),
    raw_payload = jsonb_set(
      q.raw_payload #- '{madb_counterpart_batch,ndl_record_url}',
      '{madb_counterpart_batch,exact_isbn_reference}',
      to_jsonb('https://ndlsearch.ndl.go.jp/search?cs=bib&keyword=' || q.candidate_isbn_13)),
    updated_at = now()
where q.raw_payload ? 'madb_counterpart_batch'
  and q.status = 'pending_review'
  and q.source_record_url = 'None'
  and not exists (
    select 1 from public.catalogue_import_queue other
    where other.source_id = (select id from public.sources where name = 'Media Arts Database')
      and other.external_id = q.external_id and other.id <> q.id);

commit;
