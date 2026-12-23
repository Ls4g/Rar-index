-- A collector can say their copy has the gold-foil cover (23 Dec 2026).
-- Gold foil shares its ISBN with the plain cover, so it is a fact about the
-- copy, not a separate edition record. Private, like every holding field.
-- Additive, and safe to run twice. Apply BEFORE deploying the matching site.
alter table public.portfolio_holdings
  add column if not exists is_gold_foil boolean not null default false;
