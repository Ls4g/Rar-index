-- Record of a live data change, applied 18 Dec 2026 at Shamar's request.
-- Reopens Welcome to Demon School! Iruma-kun Vol. 2 (ISBN 9781647292430),
-- rejected on 1 Sep 2026; Shamar says that rejection was a mistake. The old
-- row came from another import with placeholder data (release 2023-01-01,
-- publisher "Vertical, Incorporated"), so its details are aligned with the
-- Wikipedia volume list used for vols 3-23 (release 2023-06-13, Vertical).
-- Back to pending_review: a person still approves it. The reopening is logged
-- in catalogue_review_decisions as needs_review by SP.
with upd as (
  update public.catalogue_import_queue set
    status = 'pending_review',
    candidate_title = 'Welcome to Demon School! Iruma-kun, Vol. 2',
    candidate_series = 'Welcome to Demon School! Iruma-kun',
    candidate_volume_number = '2',
    candidate_author = 'Osamu Nishi',
    candidate_publisher = 'Vertical',
    candidate_language = 'English',
    candidate_release_date = '2023-06-13',
    candidate_format = 'Paperback',
    raw_payload = coalesce(raw_payload, '{}'::jsonb) || jsonb_build_object(
      'human_readable_url', 'https://www.abebooks.com/servlet/SearchResults?isbn=9781647292430',
      'human_readable_url_label', 'AbeBooks exact-ISBN search',
      'staff_request', jsonb_build_object('requested_by', 'SP', 'requested_at', now(), 'note', 'Reopened: the 1 Sep 2026 rejection was a mistake (SP, 18 Dec 2026). Details aligned with the Wikipedia volume list used for vols 3-23 (release 13 Jun 2023, publisher Vertical).')),
    review_notes = 'Reopened 18 Dec 2026 at SP''s request: earlier rejection was a mistake.',
    updated_at = now()
  where id = 'c53e9ff1-ef0b-42e8-9b84-f1fa5eb3de24' and status = 'rejected'
  returning id
)
insert into public.catalogue_review_decisions (catalogue_import_id, decision, decision_notes, reviewed_by)
select id, 'needs_review', 'Reopened for review at SP''s request (18 Dec 2026): the 1 Sep 2026 rejection was a mistake. Candidate details corrected to match vols 3-23.', 'SP'
from upd;
