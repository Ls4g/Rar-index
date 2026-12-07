-- Let the nightly series sold search record its runs like the other daily
-- jobs, so a failure shows up in the staff job-health alert.
-- Widens the allowed route list only; no rows change.
alter table public.cron_invocations
  drop constraint cron_invocations_route_check,
  add constraint cron_invocations_route_check check (route in (
    '/api/cron/ebay-scout',
    '/api/cron/portfolio-snapshots',
    '/api/cron/rar-agents',
    '/api/cron/agent-reliability',
    '/api/cron/listing-outcomes',
    '/api/cron/apify-sales',
    '/api/cron/exchange-rates',
    '/api/cron/series-sales'
  ));
