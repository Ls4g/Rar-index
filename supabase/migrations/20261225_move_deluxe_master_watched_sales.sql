-- Record of a live data change, applied 25 Dec 2026 at Shamar's request,
-- after he approved the Berserk Deluxe Edition (Dark Horse hardcover, 1-14)
-- and BLAME! Master Edition (Vertical, 1-6) catalogue entries.
-- 14 watched eBay sales (listing_outcomes) whose titles name the Deluxe /
-- Master Edition had been attached to the regular paperback editions, so they
-- were denied or left waiting. Each now points at the matching new edition
-- and is a sold_candidate in Watched listings for a fresh human review:
--   6 already waiting (Berserk Deluxe 1, 4, 6, 1, 2; BLAME! Master 1): moved.
--   8 previously denied (Berserk Deluxe 10 and 2; BLAME! Master 1 x6):
--     re-opened, their earlier reviewer cleared, the old note kept and a
--     reason appended. Nothing is verified; no price_observations created.
-- Left alone: a two-volume Deluxe lot and a denied listing with no sale price.
with ed as (
  select e.id, e.series, e.volume_number from manga_editions e
  where e.is_verified and ((e.series='Berserk' and e.publisher='Dark Horse Comics' and e.format='Hardcover') or (e.series='BLAME!' and e.publisher='Vertical'))
), m(oid, series, vol, reopen) as (values
  ('8a7a8c0e-7535-4ee7-a5e6-a54cd167784d'::uuid, 'Berserk', '1', false),
  ('5b097dc1-5fd6-41ed-8e63-7721a0c8145b'::uuid, 'Berserk', '4', false),
  ('fa95df93-08cc-4b54-a7fb-edd631c31aec'::uuid, 'Berserk', '6', false),
  ('668f9221-368b-495f-b80b-c9073f45d662'::uuid, 'Berserk', '1', false),
  ('9b4c6b26-b95f-42c6-8ddf-01c311cda970'::uuid, 'Berserk', '2', false),
  ('2b7039ab-acb0-4233-b6eb-91e079e55bcc'::uuid, 'Berserk', '10', true),
  ('56bd3dd9-1531-43c1-953d-4a1adb807e0e'::uuid, 'Berserk', '2', true),
  ('648e120d-63dc-4b8d-a611-11a89c1e8519'::uuid, 'BLAME!', '1', false),
  ('802a2528-f87e-4e32-a453-e9c9da6b6ec3'::uuid, 'BLAME!', '1', true),
  ('df0894ee-947e-442a-b73e-c03737bed44e'::uuid, 'BLAME!', '1', true),
  ('db8c0ab5-3a1c-4ec2-a54e-7ab31547c0ee'::uuid, 'BLAME!', '1', true),
  ('41da52a6-0ce7-4dea-81fe-5fc1e686ee93'::uuid, 'BLAME!', '1', true),
  ('caa73bde-28dd-4ef2-ad0b-c91c76fb358c'::uuid, 'BLAME!', '1', true),
  ('d1de2b4d-127b-409a-b462-84f310bca3d5'::uuid, 'BLAME!', '1', true)
)
update listing_outcomes lo set
  edition_id = ed.id,
  status = 'sold_candidate',
  reviewed_by = case when m.reopen then null else lo.reviewed_by end,
  reviewed_at = case when m.reopen then null else lo.reviewed_at end,
  review_notes = concat_ws(' | ', nullif(lo.review_notes, ''), case when m.reopen
    then 'Re-opened 25 Dec 2026 at Shamar''s request: earlier denied because it was attached to the regular edition; moved to ' || m.series || case when m.series='Berserk' then ' Deluxe Edition' else ' Master Edition' end || ' vol ' || m.vol || ' for a fresh review.'
    else 'Moved 25 Dec 2026 at Shamar''s request to ' || m.series || case when m.series='Berserk' then ' Deluxe Edition' else ' Master Edition' end || ' vol ' || m.vol || ' (was attached to the regular edition).' end),
  updated_at = now()
from m join ed on ed.series = m.series and ed.volume_number = m.vol
where lo.id = m.oid and lo.resulting_observation_id is null;
