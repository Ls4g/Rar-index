-- Collector wish list: exact RAR editions a collector wants but doesn't own.
-- Additive. Same privacy model as portfolio_holdings: private to its owner
-- through RLS. Adding an edition to the shelf removes it from the wish list
-- (trigger below), so "got it" never leaves a stale want behind.
create table if not exists public.wishlist_items (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade default auth.uid(),
  edition_id uuid not null references public.manga_editions(id) on delete restrict,
  source text not null default 'manual' check (source in ('manual', 'anilist_import')),
  created_at timestamptz not null default now(),
  unique (user_id, edition_id)
);
create index if not exists wishlist_items_user_created_idx on public.wishlist_items(user_id, created_at desc);

alter table public.wishlist_items enable row level security;

create policy "Users can read their own wish list"
  on public.wishlist_items for select using (auth.uid() = user_id);
create policy "Users can add to their own wish list"
  on public.wishlist_items for insert with check (auth.uid() = user_id);
create policy "Users can remove from their own wish list"
  on public.wishlist_items for delete using (auth.uid() = user_id);

create or replace function public.remove_owned_from_wishlist()
returns trigger language plpgsql security invoker set search_path = public as $$
begin
  delete from public.wishlist_items where user_id = new.user_id and edition_id = new.edition_id;
  return new;
end;
$$;

drop trigger if exists portfolio_holdings_clear_wishlist on public.portfolio_holdings;
create trigger portfolio_holdings_clear_wishlist
  after insert on public.portfolio_holdings
  for each row execute function public.remove_owned_from_wishlist();
