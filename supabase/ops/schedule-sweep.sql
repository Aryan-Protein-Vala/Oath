-- Run as the database owner on the production project only.
-- Provision oath_sweep_token in Supabase Vault before installing this job.
begin;
create extension if not exists pg_cron;
create extension if not exists pg_net;

-- Managed extensions may retain queue permissions. Only send a short-lived signature.
revoke all on net.http_request_queue, net._http_response from public, anon, authenticated;

create schema if not exists oath_scheduler;
revoke all on schema oath_scheduler from public, anon, authenticated;

create table if not exists oath_scheduler.requests (
  request_id bigint primary key,
  submitted_at timestamptz not null default now()
);
revoke all on oath_scheduler.requests from public, anon, authenticated;

create or replace function oath_scheduler.sweep() returns bigint
language plpgsql security invoker set search_path = pg_catalog, pg_temp as $$
declare
  token text;
  stamp text := floor(extract(epoch from clock_timestamp()))::bigint::text;
  request_id bigint;
begin
  select decrypted_secret into strict token from vault.decrypted_secrets
    where name = 'oath_sweep_token' and length(decrypted_secret) >= 32;

  select net.http_get(
    url := 'https://www.myoath.live/api/cron/sweep',
    headers := jsonb_build_object(
      'x-oath-time', stamp,
      'x-oath-signature', encode(extensions.hmac('GET /api/cron/sweep ' || stamp, token, 'sha256'), 'hex')
    ),
    timeout_milliseconds := 55000
  ) into strict request_id;

  insert into oath_scheduler.requests values(request_id, now());
  delete from oath_scheduler.requests where submitted_at < now() - interval '7 days';
  return request_id;
end $$;
revoke all on function oath_scheduler.sweep() from public, anon, authenticated;

do $$
begin
  if not exists(select from vault.decrypted_secrets where name='oath_sweep_token' and length(decrypted_secret)>=32)
  then raise exception 'Missing sweep token in Vault'; end if;
end $$;

-- pg_net can report a transport failure after the cron transaction commits.
-- Check only the latest delivery in this five-minute slot. A missing response
-- may still be in flight. Never retry an HTTP response or a completed sweep.
create index if not exists sweep_requests_by_time on oath_scheduler.requests(submitted_at desc);
create or replace function oath_scheduler.retry_transport() returns bigint
language plpgsql security invoker set search_path = pg_catalog, pg_temp as $$
declare
  slot timestamptz := date_bin(interval '5 minutes', now(), timestamptz '2000-01-01 00:00:00+00');
  latest bigint;
begin
  if not pg_try_advisory_xact_lock(872491035) then return null; end if;
  select request_id into latest from oath_scheduler.requests
    where submitted_at >= slot order by submitted_at desc, request_id desc limit 1;
  if latest is null or now() >= slot + interval '4 minutes'
     or (select count(*) from oath_scheduler.requests where submitted_at >= slot) >= 3
  then return null; end if;
  if exists(select from net._http_response where id=latest and status_code is null
      and (error_msg is not null or timed_out)) then
    return oath_scheduler.sweep();
  end if;
  return null;
end $$;
revoke all on function oath_scheduler.retry_transport() from public, anon, authenticated;

-- A named job is updated in place when this script is reapplied.
select cron.schedule('oath-sweep', '*/5 * * * *', 'select oath_scheduler.sweep()');
select cron.schedule('oath-sweep-delivery', '15 seconds', 'select oath_scheduler.retry_transport()');
commit;
