-- Replace Penguin Random House share-card images with PRH's real covers.
--
-- The PRH cover source used the product page's og:image, /smedia/<ISBN>:
-- a 1200 x 630 social share card (the cover pasted on a blurred banner).
-- The source was fixed on 7 Dec 2026 (PR #54). This moves the existing rows
-- to the same ISBN's cover on the same PRH image server,
-- /cover/700jpg/<ISBN>: same publisher-distributor, same ISBN, the cover on
-- its own. All 32 ISBNs were checked in a browser that day: every one
-- returned a portrait cover about 470 x 700.
--
-- Owner-approved 7 Dec 2026, covering 10 verified edition covers (Attack on
-- Titan 4-9 and 18, Gachiakuta 1-2, Rent-A-Girlfriend 2) and the pending PRH
-- cover candidates. Only rows whose URL is a PRH /smedia/ image of the
-- row's own ISBN change; nothing else on them does. Old URLs are kept in
-- cover_url_corrections_20261207. To reverse:
--   update manga_editions e set cover_image_url = c.old_url
--   from cover_url_corrections_20261207 c where c.kind = 'edition' and c.row_id = e.id;
--   update cover_candidates k set cover_image_url = c.old_url
--   from cover_url_corrections_20261207 c where c.kind = 'candidate' and c.row_id = k.id;

begin;

create table if not exists public.cover_url_corrections_20261207 (
  kind text not null check (kind in ('edition', 'candidate')),
  row_id uuid not null,
  old_url text not null,
  new_url text not null,
  corrected_at timestamptz not null default now(),
  primary key (kind, row_id)
);
alter table public.cover_url_corrections_20261207 enable row level security;

insert into public.cover_url_corrections_20261207 (kind, row_id, old_url, new_url)
select 'edition', e.id, e.cover_image_url, 'https://images.penguinrandomhouse.com/cover/700jpg/' || e.isbn_13
from public.manga_editions e
where e.cover_source_name = 'Penguin Random House'
  and e.isbn_13 ~ '^97[89][0-9]{10}$'
  and e.cover_image_url ~ ('^https://images[0-9]*\.penguinrandomhouse\.com/smedia/' || e.isbn_13 || '$')
on conflict (kind, row_id) do nothing;

insert into public.cover_url_corrections_20261207 (kind, row_id, old_url, new_url)
select 'candidate', k.id, k.cover_image_url,
  'https://images.penguinrandomhouse.com/cover/700jpg/' || substring(k.cover_image_url from '/smedia/(97[89][0-9]{10})$')
from public.cover_candidates k
where k.source_name = 'Penguin Random House'
  and k.cover_image_url ~ '^https://images[0-9]*\.penguinrandomhouse\.com/smedia/97[89][0-9]{10}$'
on conflict (kind, row_id) do nothing;

update public.manga_editions e
set cover_image_url = c.new_url
from public.cover_url_corrections_20261207 c
where c.kind = 'edition' and c.row_id = e.id and e.cover_image_url = c.old_url;

update public.cover_candidates k
set cover_image_url = c.new_url
from public.cover_url_corrections_20261207 c
where c.kind = 'candidate' and c.row_id = k.id and k.cover_image_url = c.old_url;

commit;
