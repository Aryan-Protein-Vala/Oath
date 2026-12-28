-- These short-lived proposals never enter the MCP activation or review paths.
create table oath_internal.stake_links (
 id uuid primary key default gen_random_uuid(),
 connection_id uuid not null references public.mcp_connections on delete cascade,
 terms jsonb not null,
 expires_at timestamptz not null
);
create index stake_links_expiry on oath_internal.stake_links(expires_at);
revoke all on oath_internal.stake_links from public,anon,authenticated,service_role;

create function public.issue_stake_link(token_hash text,audience text,args jsonb)
returns jsonb language plpgsql security definer set search_path=pg_catalog,public,pg_temp as $$
declare c public.mcp_connections; proposal oath_internal.stake_links;
 due timestamptz:=(args->>'deadline')::timestamptz;
begin
 perform public.oath_mcp(token_hash,audience,'clock','{}');
 select * into strict c from public.mcp_connections where access_hash=token_hash and resource=audience;
 if due is null or not isfinite(due) or due<=now()
   or coalesce(length(trim(args->>'goal')),0) not between 1 and 500
   or coalesce(args->>'currency','') not in ('INR','USD')
   or coalesce(args->>'amount','') !~ '^[0-9]{1,8}([.][0-9]{1,2})?$'
   or (args->>'amount')::numeric<=0
   or coalesce(args->>'mode','') not in ('solo','duo','squad')
   or coalesce(args->>'cadence','') not in ('once','daily')
 then raise exception 'Invalid financial proposal'; end if;
 insert into oath_internal.stake_links(connection_id,terms,expires_at)
 values(c.id,jsonb_build_object('goal',args->>'goal','deadline',due,'currency',args->>'currency',
 'amount',args->>'amount','mode',args->>'mode','cadence',args->>'cadence'),
 least(now()+interval '30 minutes',due,c.refresh_until)) returning * into proposal;
 return jsonb_build_object('id',proposal.id,'expires_at',proposal.expires_at);
end $$;
revoke all on function public.issue_stake_link from public,anon,authenticated;
grant execute on function public.issue_stake_link to service_role;

create function public.read_stake_link(target uuid) returns jsonb language sql stable security definer
set search_path=pg_catalog,public,pg_temp as $$
 select p.terms||jsonb_build_object('id',p.id,'expires_at',p.expires_at)
 from oath_internal.stake_links p join public.mcp_connections c on c.id=p.connection_id
 where p.id=target and c.owner_id=auth.uid() and c.refresh_until>now() and p.expires_at>now()
$$;
create function public.create_from_stake_link(target uuid, form jsonb) returns uuid language plpgsql security definer
set search_path=pg_catalog,public,pg_temp as $$
begin
 delete from oath_internal.stake_links p using public.mcp_connections c
 where p.id=target and c.id=p.connection_id and c.owner_id=auth.uid()
 and c.refresh_until>now() and p.expires_at>now();
 if not found then raise exception 'This proposal has expired or was already used. Check My oaths.'; end if;
 if form->>'p_consequence_type' is distinct from 'fiat'
 or (form->>'p_stake_amount')::numeric<=0
 or nullif(trim(form->>'p_oath_statement'),'') is null
 or form->>'p_deadline' is null
 or not coalesce((form->>'p_oath_type',form->>'p_verification_method') in
 (('solo','nominee'),('duo','peer'),('squad','quorum')),false)
 then raise exception 'Choose a stake and a human reviewer on OATH'; end if;
 -- Consume the proposal in the same transaction as the normal web checkout.
 -- If creation fails, the deletion rolls back and the user can correct the form.
 return public.create_oath_with_stake(
   form->>'p_oath_statement',(form->>'p_deadline')::timestamptz,
   (form->>'p_oath_type')::public.oath_type,(form->>'p_verification_method')::public.verification_method,
   'fiat',(form->>'p_stake_amount')::numeric,
   p_min_players:=(form->>'p_min_players')::int,p_max_players:=(form->>'p_max_players')::int,
   p_opponent_id:=(form->>'p_opponent_id')::uuid,p_nominee_email:=form->>'p_nominee_email',
   p_group_mode:=(form->>'p_group_mode')::public.group_mode,p_cadence:=form->>'p_cadence',
   p_opponent_ids:=case when jsonb_typeof(form->'p_opponent_ids')='array' then
    array(select jsonb_array_elements_text(form->'p_opponent_ids')::uuid) end,
   p_timezone:=form->>'p_timezone');
end $$;
revoke all on function public.read_stake_link,public.create_from_stake_link from public,anon;
grant execute on function public.read_stake_link,public.create_from_stake_link to authenticated;

alter function public.oath_reminders() set schema oath_internal;
revoke all on function oath_internal.oath_reminders from public,anon,authenticated,service_role;
create function public.oath_reminders() returns integer language plpgsql security definer
set search_path=pg_catalog,public,pg_temp as $$
begin
 delete from oath_internal.stake_links where expires_at<=now();
 return oath_internal.oath_reminders();
end $$;
revoke all on function public.oath_reminders from public,anon,authenticated;
grant execute on function public.oath_reminders to service_role;
