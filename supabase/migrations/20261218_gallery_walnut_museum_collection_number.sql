-- Gallery themes and collection numbers (18 Dec 2026), applied live.
--
-- 1) The premium gallery themes become Studio, Walnut and Museum. Saffron and
--    Indigo (tints of Studio) are retired: any layout on them moves to the
--    closest new finish (saffron -> walnut, indigo -> studio). On 18 Dec no
--    layout used either, so no gallery changed.
-- 2) Every collector shelf gets a permanent collection number, in the order
--    shelves were created (0001 first). It never changes and is never reused:
--    a trigger assigns it on insert from a sequence and keeps it on update, so
--    a collector cannot pick or alter their own number.
begin;

update public.collector_gallery_layouts
set gallery_theme = case gallery_theme when 'saffron' then 'walnut' when 'indigo' then 'studio' else gallery_theme end
where gallery_theme in ('saffron', 'indigo');

alter table public.collector_gallery_layouts drop constraint if exists collector_gallery_theme_choice;
alter table public.collector_gallery_layouts
  add constraint collector_gallery_theme_choice check (gallery_theme in ('studio', 'walnut', 'museum'));

create sequence if not exists public.collector_collection_number_seq;
alter table public.collector_profiles add column if not exists collection_number integer;

with ordered as (
  select user_id, row_number() over (order by created_at, user_id) as n
  from public.collector_profiles where collection_number is null
)
update public.collector_profiles p
set collection_number = ordered.n + coalesce((select max(collection_number) from public.collector_profiles), 0)
from ordered where p.user_id = ordered.user_id;

select setval('public.collector_collection_number_seq',
  greatest(coalesce((select max(collection_number) from public.collector_profiles), 0), 1),
  (select max(collection_number) is not null from public.collector_profiles));

create unique index if not exists collector_profiles_collection_number_key
  on public.collector_profiles (collection_number);

create or replace function public.keep_collector_collection_number()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if tg_op = 'INSERT' then
    new.collection_number := nextval('public.collector_collection_number_seq');
  else
    new.collection_number := old.collection_number;
  end if;
  return new;
end;
$$;

drop trigger if exists collector_collection_number_keep on public.collector_profiles;
create trigger collector_collection_number_keep
  before insert or update on public.collector_profiles
  for each row execute function public.keep_collector_collection_number();

alter table public.collector_profiles alter column collection_number set not null;

commit;
