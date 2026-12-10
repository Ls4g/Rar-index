-- Link 16 Japanese Kodansha editions that have no cover to their official
-- Kodansha Japan product pages, so the cover scan's existing "Kodansha Japan"
-- source can read the publisher's own cover (about 640px) for staff review.
--
-- Kodansha's ISBN search sits behind a bot challenge that a server cannot
-- pass, so on 10 Dec 2026 each ISBN was looked up once in a browser and the
-- product page it returned was opened and checked: every page's books:isbn
-- meta equals the edition's ISBN-13 exactly. Product pages themselves load
-- without the challenge, which is what the scan uses.
--
-- Additive only: one non-primary edition_sources row per edition, skipped
-- where the edition is not a Japanese Kodansha book with that ISBN or the
-- link already exists. Verifies nothing: covers still need staff approval.

with links(isbn_13, url) as (
  values
    ('9784063022216', 'https://www.kodansha.co.jp/comic/products/0000028658'),
    ('9784063637717', 'https://www.kodansha.co.jp/comic/products/0000012163'),
    ('9784063637281', 'https://www.kodansha.co.jp/comic/products/0000012120'),
    ('9784063141948', 'https://www.kodansha.co.jp/comic/products/0000030108'),
    ('9784061037137', 'https://www.kodansha.co.jp/comic/products/0000002125'),
    ('9784065279229', 'https://www.kodansha.co.jp/comic/products/0000365342'),
    ('9784065105801', 'https://www.kodansha.co.jp/comic/products/0000052462'),
    ('9784061037120', 'https://www.kodansha.co.jp/comic/products/0000002124'),
    ('9784061037113', 'https://www.kodansha.co.jp/comic/products/0000002123'),
    ('9784065284308', 'https://www.kodansha.co.jp/comic/products/0000367372'),
    ('9784061025431', 'https://www.kodansha.co.jp/comic/products/0000001872'),
    ('9784063115321', 'https://www.kodansha.co.jp/comic/products/0000005071'),
    ('9784063000047', 'https://www.kodansha.co.jp/comic/products/0000003949'),
    ('9784063022889', 'https://www.kodansha.co.jp/comic/products/0000028716'),
    ('9784063726749', 'https://www.kodansha.co.jp/comic/products/0000013802'),
    ('9784061021235', 'https://www.kodansha.co.jp/comic/products/0000001695')
),
src as (
  select id from public.sources where name = 'Kodansha Japan'
)
insert into public.edition_sources (
  edition_id, source_id, source_record_url, external_id, fields_verified,
  source_data, verification_notes, is_primary
)
select e.id, src.id, l.url, l.url, array['isbn'],
  jsonb_build_object('resolved_by', 'browser ISBN search, 2026-12-10', 'print_isbn_13', l.isbn_13,
    'purpose', 'official cover source for staff cover review'),
  'Official Kodansha Japan product page; its books:isbn meta matches this edition''s ISBN-13 exactly.',
  false
from links l
join public.manga_editions e on e.isbn_13 = l.isbn_13 and e.language = 'Japanese' and e.publisher ilike 'Kodansha%'
cross join src
where not exists (
  select 1 from public.edition_sources es where es.edition_id = e.id and es.source_record_url = l.url
);
