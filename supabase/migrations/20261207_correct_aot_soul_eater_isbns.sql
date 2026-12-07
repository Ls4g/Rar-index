-- Correct three English editions whose ISBN was not the print ISBN.
-- Found 7 Dec 2026 while staging the rest of both series, checked against
-- the publishers' pages, Anime News Network and library records:
--   Attack on Titan Vol. 10  9781612626833 -> 9781612626765
--     (the old value is Kodansha's eBook ISBN; kodansha.us/volume/attack-on-titan-10)
--   Soul Eater Vol. 5        9780316237239 -> 9780316071079
--     (the old value is Yen Press's 2014 eBook ISBN; yenpress.com/titles/9780316071079-soul-eater-vol-5)
--   Soul Eater Vol. 1        9780316477185 -> 9780759530010
--     (the old value could not be matched to any Soul Eater release;
--      9780759530010 is Yen Press's print Vol. 1, yenpress.com/9780759530010/soul-eater-vol-1/)
-- A wrong ISBN breaks the exact-ISBN sold search and the cover finder.
--
-- Only these three rows, only isbn_13, and only while each still holds the
-- old value and no other edition holds the new one. Old values are kept in
-- catalogue_corrections_20261207. To reverse:
--   update manga_editions e set isbn_13 = c.old_isbn_13
--   from catalogue_corrections_20261207 c where c.edition_id = e.id;

begin;

create table if not exists public.catalogue_corrections_20261207 (
  edition_id uuid primary key,
  old_isbn_13 text not null,
  new_isbn_13 text not null,
  reason text not null,
  corrected_at timestamptz not null default now()
);
alter table public.catalogue_corrections_20261207 enable row level security;

with fixes(series, volume, old_isbn, new_isbn, reason) as (values
  ('Attack on Titan', '10', '9781612626833', '9781612626765', 'eBook ISBN recorded; print ISBN per Kodansha'),
  ('Soul Eater', '5', '9780316237239', '9780316071079', 'eBook ISBN recorded; print ISBN per Yen Press'),
  ('Soul Eater', '1', '9780316477185', '9780759530010', 'Unmatched ISBN recorded; print ISBN per Yen Press')
)
insert into public.catalogue_corrections_20261207 (edition_id, old_isbn_13, new_isbn_13, reason)
select e.id, f.old_isbn, f.new_isbn, f.reason
from fixes f
join public.manga_editions e
  on e.isbn_13 = f.old_isbn and e.series = f.series and e.volume_number = f.volume and e.language = 'English'
where not exists (select 1 from public.manga_editions o where o.isbn_13 = f.new_isbn)
on conflict (edition_id) do nothing;

update public.manga_editions e
set isbn_13 = c.new_isbn_13
from public.catalogue_corrections_20261207 c
where c.edition_id = e.id and e.isbn_13 = c.old_isbn_13;

commit;
