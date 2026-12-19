-- Record of a live data change, applied 19 Dec 2026 at Shamar's request.
-- Tokyo Ghoul 1 and Initial D 3 (Japanese), reopened earlier today, still
-- could not be approved: both rows came from the Catalogue Curator agent's
-- search for the ENGLISH volume (raw_payload.agent_discovery, language English)
-- and the final approval guard correctly refuses a Japanese book against an
-- English target. They are now staff-requested Japanese candidates, so the
-- stale target is moved to superseded_agent_discovery (kept for audit) and no
-- longer gates approval. Rows stay pending_review; a person decides. Logged in
-- catalogue_review_decisions as needs_review by SP.
with upd as (
  update public.catalogue_import_queue q set
    raw_payload = (q.raw_payload - 'agent_discovery') || jsonb_build_object(
      'superseded_agent_discovery', q.raw_payload -> 'agent_discovery',
      'superseded_note', 'Agent target was the English volume; this row is the Japanese edition, re-requested by SP on 19 Dec 2026. Target kept here for audit only.'),
    updated_at = now()
  where q.candidate_isbn_13 in ('9784088792729', '9784063235982') and q.status = 'pending_review' and q.raw_payload ? 'agent_discovery'
  returning q.id
)
insert into public.catalogue_review_decisions (catalogue_import_id, decision, decision_notes, reviewed_by)
select id, 'needs_review', 'Approval was blocked: the row still carried the Curator agent''s English-volume target while being the Japanese edition. Target moved to superseded_agent_discovery (kept for audit); row stays pending for a human decision.', 'SP'
from upd;
