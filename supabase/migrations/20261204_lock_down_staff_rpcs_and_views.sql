-- Lock staff-only RPCs and staff queue views to the server role ------------
--
-- Supabase's default privileges give every new function and view in `public`
-- its own direct grant for `anon` and `authenticated`. `revoke ... from public`
-- leaves those direct grants in place. 20260913_beta_rpc_permissions.sql fixed
-- five RPCs this way. The audit behind this migration found 22 more that are
-- still callable with the public anon key (or any signed-in collector's
-- session) through `POST /rest/v1/rpc/<name>`. Almost all are
-- `security definer`, so they skip RLS, and every one takes its reviewer name
-- as plain caller-supplied text. The worst case is `approve_submitted_sale`:
-- it writes a `price_observations` row with is_verified = true and
-- match_status = 'verified_match'. In other words, anyone can skip staff
-- review entirely.
--
-- The app calls every function listed below only through the service-role
-- client (getSupabaseAdmin), after proxy.ts / isStaffRequest has checked for
-- staff. Cron and agent paths also use that client. Removing anon/authenticated
-- therefore changes nothing the app does. The one SECURITY DEFINER RPC that
-- is deliberately public, collector_gallery_social_counts, is left alone. So
-- are trigger functions, which PostgREST cannot call as RPCs.
--
-- Two staff queue views, price_review_queue and edition_readiness, are not
-- security_invoker. They read their tables as the view owner, so through the
-- default anon grant they exposed every needs_review observation (listing,
-- price, staff match notes). That gets around the row and column lockdown in
-- 20261114_lock_down_public_price_observations.sql. Every reader of these and
-- the other staff queue views uses the service-role client, so all six lose
-- their anon/authenticated access.
--
-- Revokes cover every overload of each name, matched in pg_proc, so a
-- signature that drifted from the repo cannot slip through. If a listed
-- function or view is missing, the migration raises an error and rolls back,
-- so a difference between the repo and the live database shows up instead of
-- being skipped silently.
--
-- Additive and non-destructive: no data, table, column or function body
-- changes. To reverse, grant execute/select back to anon, authenticated.

begin;

do $$
declare
  v_name text;
  v_fn regprocedure;
  v_found integer;
  v_names text[] := array[
    'activate_scout_rule_version',
    'apply_catalogue_request_decision',
    'apply_catalogue_review',
    'apply_community_report_decision',
    'apply_cover_candidate_decision',
    'apply_cover_review',
    'apply_historical_scout_label',
    'apply_price_print_classification',
    'apply_price_review',
    'apply_scout_agent_auto_dismiss',
    'apply_scout_agent_availability_results',
    'apply_scout_lead_decision',
    'apply_scout_lead_decision_with_label',
    'approve_submitted_sale',
    'finish_agent_cycle',
    'register_catalogue_request_submission',
    'register_community_report_submission',
    'reject_submitted_sale',
    'replace_verified_cover_from_candidate',
    'resolve_agent_incident',
    'rollback_scout_rule_version',
    'update_marketplace_search_profile'
  ];
begin
  foreach v_name in array v_names loop
    v_found := 0;
    for v_fn in
      select p.oid::regprocedure
      from pg_proc p
      where p.pronamespace = 'public'::regnamespace and p.proname = v_name
    loop
      execute format('revoke all on function %s from public, anon, authenticated', v_fn);
      execute format('grant execute on function %s to service_role', v_fn);
      v_found := v_found + 1;
    end loop;
    if v_found = 0 then
      raise exception 'Expected function public.% to exist; live schema differs from migrations', v_name;
    end if;
  end loop;
end;
$$;

revoke all on public.price_review_queue from anon, authenticated;
revoke all on public.edition_readiness from anon, authenticated;
revoke all on public.catalogue_review_queue from anon, authenticated;
revoke all on public.import_readiness_queue from anon, authenticated;
revoke all on public.cover_review_queue from anon, authenticated;
revoke all on public.print_classification_queue from anon, authenticated;
grant select on
  public.price_review_queue, public.edition_readiness,
  public.catalogue_review_queue, public.import_readiness_queue,
  public.cover_review_queue, public.print_classification_queue
to service_role;

notify pgrst, 'reload schema';

commit;

-- Verify after applying. Every row should show false/false/true:
--
-- select p.oid::regprocedure as fn,
--   has_function_privilege('anon', p.oid, 'EXECUTE') as anon,
--   has_function_privilege('authenticated', p.oid, 'EXECUTE') as authenticated,
--   has_function_privilege('service_role', p.oid, 'EXECUTE') as service_role
-- from pg_proc p
-- where p.pronamespace = 'public'::regnamespace
--   and p.prorettype <> 'trigger'::regtype
--   and p.proname <> 'collector_gallery_social_counts'
-- order by 1;
--
-- Any function NOT owned by an extension that still shows true for anon or
-- authenticated here was missed and needs the same treatment.
