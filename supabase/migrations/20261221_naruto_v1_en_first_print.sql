-- Record of a live data change (applied in the Supabase SQL editor, 21 Dec 2026).
-- A verified Naruto vol 1 (English) sale from 21 Sept 2026, US$199.98, titled
-- "Naruto Volume 1 1st First Printing July 2003 ...", sat under "printing not
-- identified". At SP's request it was classified as a proven first print
-- through the same audited function the app uses.
select public.apply_price_print_classification(
  '6f924cf4-cde4-4afd-a1da-c57b82c15d24'::uuid,
  'first_print_proven',
  'https://www.ebay.com/itm/257717524203',
  null,
  'Classified at SP''s request: SP says this copy is a first print; listing title states July 2003 1st printing.',
  'SP'
);
