-- Record of a live data change, applied 19 Dec 2026 at Shamar's request.
-- Reopens three Japanese queue rows rejected earlier (Fullmetal Alchemist 1,
-- Tokyo Ghoul 1, Initial D 3); Shamar says those rejections were mistakes.
-- The old rows came from other imports with messy data (Initial D 3 marked
-- English, FMA 1 with no date and a romanised-author string), so their details
-- are aligned with the 19 Dec Japanese vols 1-3 batch. Back to pending_review:
-- a person still approves them. Each reopening is logged in
-- catalogue_review_decisions as needs_review by SP.
with fix(isbn, title, series, vol, author, publisher, rel, note) as (values
 ('9784757506206', '鋼の錬金術師 1', 'Fullmetal Alchemist', '1', 'Hiromu Arakawa', 'Enix', '2002-01-22'::date, 'ISBN and date from the Wikipedia volume list; NDL record matches exactly (Enix, Gangan Comics, 2002.2).'),
 ('9784088792729', '東京喰種 1', 'Tokyo Ghoul', '1', 'Sui Ishida', 'Shueisha', '2012-02-01'::date, 'MADB export M392072, original label ヤングジャンプ・コミックス; MADB gives month only (2012-02), stored as the 1st.'),
 ('9784063235982', '頭文字D 3', 'Initial D', '3', 'Shuichi Shigeno', 'Kodansha', '1996-05-01'::date, 'MADB export M203416, original label ヤンマガKC; MADB gives month only (1996-05), stored as the 1st. Old row wrongly said English.')),
upd as (
  update public.catalogue_import_queue q set status = 'pending_review', candidate_title = f.title, candidate_series = f.series,
    candidate_volume_number = f.vol, candidate_author = f.author, candidate_publisher = f.publisher, candidate_language = 'Japanese',
    candidate_release_date = f.rel, candidate_format = null,
    raw_payload = coalesce(q.raw_payload, '{}'::jsonb) || jsonb_build_object(
      'human_readable_url', 'https://ndlsearch.ndl.go.jp/search?cs=bib&keyword=' || f.isbn,
      'human_readable_url_label', 'National Diet Library search (exact ISBN)',
      'staff_request', jsonb_build_object('requested_by', 'SP', 'requested_at', now(), 'note', 'Reopened: the earlier rejection was a mistake (SP, 19 Dec 2026). Details aligned with the 19 Dec Japanese vols 1-3 batch. ' || f.note)),
    review_notes = 'Reopened 19 Dec 2026 at SP''s request: earlier rejection was a mistake.', updated_at = now()
  from fix f where q.candidate_isbn_13 = f.isbn and q.status = 'rejected'
  returning q.id
)
insert into public.catalogue_review_decisions (catalogue_import_id, decision, decision_notes, reviewed_by)
select id, 'needs_review', 'Reopened for review at SP''s request (19 Dec 2026): the earlier rejection was a mistake. Candidate details corrected to match the Japanese vols 1-3 batch.', 'SP'
from upd;
