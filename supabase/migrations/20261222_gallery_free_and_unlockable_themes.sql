-- Rendered gallery cabinets (22 Dec 2026).
--
-- 1) Vault, Lacquer and Tokyo join Studio, Walnut and Museum as finishes.
-- 2) Studio, Walnut and Museum become free to every collector. Only the three
--    new finishes and the Premium badge still need collector_premium_access.
-- Additive: no stored gallery changes, and it is safe to run twice.
-- Apply this BEFORE deploying the matching site change.
begin;

alter table public.collector_gallery_layouts drop constraint if exists collector_gallery_theme_choice;
alter table public.collector_gallery_layouts
  add constraint collector_gallery_theme_choice
  check (gallery_theme in ('studio', 'walnut', 'museum', 'vault', 'lacquer', 'tokyo'));

create or replace function public.validate_collector_premium_gallery()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if (new.gallery_theme not in ('studio', 'walnut', 'museum') or new.show_premium_badge)
    and not exists (
      select 1 from public.collector_premium_access access
      where access.user_id = new.user_id
    ) then
    raise exception 'Premium gallery options require preview access.';
  end if;
  return new;
end;
$$;

commit;
