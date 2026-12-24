-- Graded copies on the shelf. Additive: two nullable columns on
-- portfolio_holdings, matching the names used on price_observations. A copy
-- with a grade is valued only from verified sales with the same grading
-- company and the same grade (lib/portfolioValuation.ts); raw copies are
-- unchanged. Both-or-neither, so half a grade can never be saved.
alter table public.portfolio_holdings
  add column if not exists grading_company text,
  add column if not exists grade_label text;

alter table public.portfolio_holdings drop constraint if exists portfolio_holdings_grading_company_check;
alter table public.portfolio_holdings add constraint portfolio_holdings_grading_company_check
  check (grading_company is null or grading_company in ('BGS', 'CGC', 'PSA'));
alter table public.portfolio_holdings drop constraint if exists portfolio_holdings_grade_label_check;
alter table public.portfolio_holdings add constraint portfolio_holdings_grade_label_check
  check (grade_label is null or grade_label ~ '^(10\.0|[1-9]\.[0-9])$');
alter table public.portfolio_holdings drop constraint if exists portfolio_holdings_grading_pair_check;
alter table public.portfolio_holdings add constraint portfolio_holdings_grading_pair_check
  check ((grading_company is null) = (grade_label is null));
