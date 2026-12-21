-- Watched-listing capture (lib/watchToSale.ts) reads every non-dismissed lead
-- for the active Scout profiles. 85% of scout_listing_leads is dismissed, so
-- the read waded through them and timed out on busy mornings. Additive only.
-- Applied live in the Supabase SQL editor on 21 Dec 2026.
create index if not exists scout_listing_leads_live_profile_id_idx
  on public.scout_listing_leads (profile_id, id)
  where review_status <> 'dismissed';
