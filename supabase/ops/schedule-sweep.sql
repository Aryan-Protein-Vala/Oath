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

-- A named job is updated in place when this script is reapplied.
select cron.schedule('oath-sweep', '*/5 * * * *', 'select oath_scheduler.sweep()');
commit;
