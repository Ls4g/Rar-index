-- Record of live data changes, applied 21 Dec 2026 at Shamar's request.
-- Audit of all 67 Dragon Ball / Dragon Ball Z sales found 11 on the wrong
-- edition. 6 sent back to needs_review and moved to the edition the listing
-- shows (mirroring lib/editionMove.ts, audit row each), awaiting SP's fresh
-- match decision; 5 excluded because RAR has no matching edition.
--   2e5c2ba1 "DBZ, Vol. 1 ... 2nd P"            DBZ v2  -> DBZ v1
--   a03ebac4 "DBZ, Vol. 4 2nd Edition"           DBZ v2  -> DBZ v4
--   c0e3c7fc "DBZ Manga Vol. 1 ... VGC"          DBZ v10 -> DBZ v1
--   ba221aa7 $5.50, listing: Shonen Jump         DB v1 2000 -> DB v1 2003
--   5c9b4da7 $5.00, listing: Shonen Jump         DB v1 2000 -> DB v1 2003
--   8aee80be $39.99, item specifics: 2003        DB v1 2000 -> DB v1 2003
--   988acca3 "Vol.6 1st Printing Japanese"       excluded (no JP vol 6 on RAR)
--   4dbed210 "DBZ Volume 1 ... Toyotarou"        excluded (Dragon Ball Super)
--   efa96e0a "Vol. 8 (1987) 1st Print"           excluded (Japanese copy, no JP vol 8 on RAR)
--   2fb62c45 "DB Vol 2 ... Gollancz"             excluded (UK Gollancz edition, not VIZ)
--   6eb286b3 "DBZ Vol 6 ... 2001 Viz 1st Print"  excluded (2001 1st edition, ISBN 9781569316382, not on RAR)
select public.apply_price_review(v.id, 'needs_review', 'Approval undone at SP''s request (21 Dec 2026, Dragon Ball audit): ' || v.n, 'SP')
from (values
  ('2e5c2ba1-2658-4aa9-8e92-7cf7d5e2c573'::uuid, 'title says Dragon Ball Z Vol. 1, verified on DBZ Vol. 2.'),
  ('a03ebac4-8ee7-4f9d-af09-f92f3e329505'::uuid, 'title says Dragon Ball Z Vol. 4, verified on DBZ Vol. 2.'),
  ('c0e3c7fc-1d02-411c-abab-882f9ff7cc30'::uuid, 'title says Dragon Ball Z Vol. 1, verified on DBZ Vol. 10.'),
  ('ba221aa7-fb96-48f9-8824-2272c562bb0c'::uuid, 'listing shows the Shonen Jump (2003) copy, verified on the VIZ 2000 1st edition.'),
  ('5c9b4da7-72f0-4614-9d73-40af3ac4af4c'::uuid, 'listing shows the Shonen Jump (2003) copy, verified on the VIZ 2000 1st edition.'),
  ('8aee80be-164a-4cd3-a300-45e24356cd56'::uuid, 'eBay item specifics say 2003 (a 1st printing of the Shonen Jump edition), verified on the VIZ 2000 1st edition.')) v(id, n);

with m(id, isbn, from_label) as (values
  ('2e5c2ba1-2658-4aa9-8e92-7cf7d5e2c573'::uuid, '9781569319307', 'Dragon Ball Z, Vol. 2 (English)'),
  ('a03ebac4-8ee7-4f9d-af09-f92f3e329505'::uuid, '9781569319338', 'Dragon Ball Z, Vol. 2 (English)'),
  ('c0e3c7fc-1d02-411c-abab-882f9ff7cc30'::uuid, '9781569319307', 'Dragon Ball Z, Vol. 10 (English)'),
  ('ba221aa7-fb96-48f9-8824-2272c562bb0c'::uuid, '9781569319208', 'Dragon Ball, Vol. 1 (English, VIZ 2000)'),
  ('5c9b4da7-72f0-4614-9d73-40af3ac4af4c'::uuid, '9781569319208', 'Dragon Ball, Vol. 1 (English, VIZ 2000)'),
  ('8aee80be-164a-4cd3-a300-45e24356cd56'::uuid, '9781569319208', 'Dragon Ball, Vol. 1 (English, VIZ 2000)')),
t as (
  select m.*, e.id ed, e.series || ', Vol. ' || e.volume_number || ' (' || e.language || ', ISBN ' || e.isbn_13 || ')' to_label
  from m join public.manga_editions e on e.isbn_13 = m.isbn and e.printing_of_edition_id is null
),
mv as (
  update public.price_observations o set edition_id = t.ed, updated_at = now()
  from t where o.id = t.id and o.match_status = 'needs_review' and not o.is_verified
  returning o.id, t.from_label, t.to_label
)
insert into public.price_review_decisions (observation_id, decision, decision_notes, reviewed_by)
select id, 'needs_review', 'Moved from ' || from_label || ' to ' || to_label || ' by SP; still awaiting its match decision.', 'SP'
from mv;

select public.apply_price_review(v.id, 'excluded', 'Excluded at SP''s request (21 Dec 2026, Dragon Ball audit): ' || v.n, 'SP')
from (values
  ('988acca3-226a-41f2-87cb-14580563f046'::uuid, 'title says Japanese Vol. 6; RAR has no Japanese Vol. 6.'),
  ('4dbed210-480a-4ab1-899c-0e8cab4d4e25'::uuid, 'Toyotarou in the title: this is Dragon Ball Super Vol. 1, not Dragon Ball Z.'),
  ('efa96e0a-135b-4883-85c6-9e3e3053044b'::uuid, 'Japanese copy (1987 1st print) verified on the English Vol. 8; RAR has no Japanese Vol. 8.'),
  ('2fb62c45-8038-40f8-9378-7101bd537cce'::uuid, 'Gollancz UK edition, not the VIZ edition it was verified on.'),
  ('6eb286b3-1b7f-4697-be17-958508e98617'::uuid, 'VIZ 2001 1st edition (ISBN 9781569316382), not the 2003 Shonen Jump edition it was verified on; not on RAR.')) v(id, n);
