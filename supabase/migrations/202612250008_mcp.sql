-- Delegated sessions never contain Supabase credentials or plaintext bearer tokens.
create table public.mcp_connections(
 id uuid primary key default gen_random_uuid(), owner_id uuid not null references public.profiles on delete cascade,
 client_id text not null, redirect_uri text not null, challenge text not null, resource text not null,
 code_hash text unique, access_hash text unique, refresh_hash text unique,
 expires_at timestamptz not null default now()+interval '5 minutes',
 refresh_until timestamptz not null default now()+interval '30 days',
 created_at timestamptz not null default now()
);
alter table public.mcp_connections enable row level security;
revoke all on public.mcp_connections from public,anon,authenticated;
grant select,insert,delete,update on public.mcp_connections to service_role;
create index mcp_owner on public.mcp_connections(owner_id);

alter type public.verification_method add value if not exists 'ai';
alter table public.oaths add column proof_opens_at timestamptz;
create table oath_internal.mcp_requests(
 owner_id uuid references public.profiles, request_id text, payload jsonb not null, oath_id uuid references public.oaths,
 primary key(owner_id,request_id)
);
create table oath_internal.mcp_reads(
 connection_id uuid references public.mcp_connections on delete cascade,
 proof_id uuid references public.proofs on delete cascade, primary key(connection_id,proof_id)
);

-- Enforce the same window for browser uploads and MCP submissions.
create function oath_internal.check_ai_window() returns trigger language plpgsql
security definer set search_path=pg_catalog,public,pg_temp as $$
declare o public.oaths;
begin
 select * into strict o from public.oaths where id=new.oath_id;
 if o.verification_method::text='ai' then
   if new.submitted_by<>o.creator_id or o.status<>'active' or
      now()<o.proof_opens_at or now()>=o.daily_deadline then raise exception 'Outside proof window'; end if;
   if new.proof_type not in ('photo','screenshot','text') then raise exception 'Use a photo or text for AI review'; end if;
 end if;
 return new;
end $$;
revoke all on function oath_internal.check_ai_window from public,anon,authenticated;
create trigger ai_window before insert on public.proofs for each row execute function oath_internal.check_ai_window();

-- Preserve the existing review rules, with a dedicated, non-financial AI branch.
create or replace function oath_internal.decide(oid_in uuid,pid uuid,decision text,note text,credential text default null)
returns jsonb language plpgsql set search_path=pg_catalog,public,pg_temp as $$
declare o public.oaths; p public.proofs; m public.group_members; u uuid:=auth.uid();
 d int; tz text; next_due timestamptz; needed int; approvals int; result text;
begin
 perform oath_internal.guard_account(u);
 select * into strict o from public.oaths where id=oid_in and status='active' for update;
 select * into strict p from public.proofs where oath_id=o.id and id=pid and status='pending_review' and review_deadline>now() for update;
 select * into m from public.group_members where oath_id=o.id and user_id=p.submitted_by and status='joined';
 d:=coalesce(m.current_day,o.current_day,1);
 tz:=coalesce(m.timezone,o.timezone,'UTC');
 if d is distinct from p.day_number or not exists(select from oath_internal.positions where oath_id=o.id and user_id=p.submitted_by and disposition is null)
 then raise exception 'Stale attempt'; end if;
 if o.verification_method::text='ai' then
   if current_setting('oath.ai_attempt',true) is distinct from p.id::text
      or o.stake_amount<>0 or u is distinct from o.creator_id or decision not in ('approve','reject','more')
   then raise exception 'Connected judge required'; end if;
 elsif o.verification_method='nominee' then
   if not exists(select from public.nominees where oath_id=o.id and review_id=p.id and not verified and
      ((credential is null and nominee_user_id=u) or (verification_token::text=credential and (u is null or u=nominee_user_id))))
   then raise exception 'Assigned referee required'; end if;
 elsif o.verification_method='solo_lonely' then
   if u is distinct from p.submitted_by then raise exception 'Owner required'; end if;
 else
   select count(*) into needed from public.group_members where oath_id=o.id and status in ('joined','completed') and user_id<>p.submitted_by;
   if needed=0 and u=p.submitted_by and decision='approve' then null;
   elsif u is null or u=p.submitted_by or not exists(select from public.group_members where oath_id=o.id and status in ('joined','completed') and user_id=u)
   then raise exception 'Active reviewer required';
   elsif o.verification_method='quorum' and decision<>'more' then
     if decision not in ('vote_yes','vote_no') then raise exception 'Quorum required'; end if;
     insert into public.votes(proof_id,voter_id,oath_id,vote) values(p.id,u,o.id,decision='vote_yes')
       on conflict(proof_id,voter_id) do nothing;
     select count(*) into approvals from public.votes v join public.group_members g on g.user_id=v.voter_id and g.oath_id=v.oath_id
     where v.proof_id=p.id and g.status in ('joined','completed') and v.vote;
     update public.group_members set votes_received=approvals,votes_needed=needed where id=m.id;
     if exists(select from public.votes where proof_id=p.id and not vote) then decision:='reject';
     elsif approvals<needed then return jsonb_build_object('success',true,'verdict','pending','yes',approvals,'needed',needed);
     else decision:='approve'; end if;
   elsif decision in ('vote_yes','vote_no') then raise exception 'Peer decision required'; end if;
 end if;
 result:=case decision when 'approve' then 'verified' when 'more' then 'needs_more_proof' else 'rejected' end;
 update public.proofs set status=result::proof_status,reviewer_id=u,reviewed_at=now(),review_note=left(note,1000) where id=p.id;
 insert into public.messages(oath_id,sender_id,type,proof_id,content)
 values(o.id,coalesce(u,p.submitted_by),'system',p.id,'Proof decision: '||result);
 update public.notifications set status='read' where proof_id=p.id and type='verify_proof';
 update public.nominees set verification_token=gen_random_uuid(),review_id=null,responded_at=now(),verdict=result where review_id=p.id;
 update public.group_members set proof_submitted=false,votes_received=0 where id=m.id;
 if decision='fail' then
   perform oath_internal.finish(o.id,p.submitted_by,'failed','Referee decision');
 elsif decision='approve' then
   if o.cadence='daily' and d<o.total_days then
     next_due:=((p.created_at at time zone tz)::date+2)::timestamp at time zone tz;
     if o.verification_method::text='ai' then
       update public.oaths set current_day=d+1,current_streak=coalesce(current_streak,0)+1,last_verified_at=p.created_at,
         proof_opens_at=((o.proof_opens_at at time zone tz)+interval '1 day') at time zone tz,
         daily_deadline=((o.daily_deadline at time zone tz)+interval '1 day') at time zone tz where id=o.id;
     elsif o.oath_type='solo' then
       update public.oaths set current_day=d+1,current_streak=coalesce(current_streak,0)+1,last_verified_at=p.created_at,daily_deadline=next_due where id=o.id;
     else
       update public.group_members set current_day=d+1,day_streak=coalesce(day_streak,0)+1,last_verified_day=d,last_verified_at=p.created_at,daily_deadline=next_due where id=m.id;
     end if;
   else
     perform oath_internal.finish(o.id,p.submitted_by,'completed','Proof verified');
   end if;
 end if;
 insert into public.notifications(user_id,oath_id,proof_id,type,title,message) values(p.submitted_by,o.id,p.id,'system','Proof reviewed',result);
 return jsonb_build_object('success',true,'proof_id',p.id,'status',case when decision='fail' then 'failed' else result end,
 'verdict',case when decision='approve' then 'approved' else result end,'current_day',d+1);
end $$;


-- All MCP actions run in one transaction. Resolve the actor from the opaque
-- token, never from an argument supplied by a model or client.
create function public.oath_mcp(token_hash text, audience text, action text, args jsonb default '{}')
returns jsonb language plpgsql security definer set search_path=pg_catalog,public,pg_temp as $$
declare
 c public.mcp_connections; u uuid; o public.oaths; p public.proofs; oid_in uuid;
 start_at timestamptz; end_at timestamptz; days int; tz text; mode text; penalty text;
 people uuid[]; result jsonb; path text; who text; decision text;
begin
 select * into c from public.mcp_connections where access_hash=token_hash and resource=audience
 and expires_at>now() and refresh_until>now() for share;
 if not found then raise exception 'Reconnect OATH'; end if;
 u:=c.owner_id;
 perform oath_internal.guard_account(u);
 perform set_config('request.jwt.claim.sub',u::text,true);
 perform set_config('request.jwt.claims',jsonb_build_object('sub',u,'role','authenticated')::text,true);
 if action='clock' then return jsonb_build_object('server_time',now()); end if;
 if action='wallet' then
   select jsonb_build_object('available_usd',balance,'locked_usd',escrow_locked) into result from public.wallets where user_id=u;
   return result;
 end if;
 if action='history' then
   select coalesce(jsonb_agg(x-'social_ransom_phone'-'social_ransom_message'-'has_photo'),'[]') into result
     from jsonb_array_elements(public.my_oath_results()) x;
   return result;
 end if;
 if action='list' then
   select coalesce(jsonb_agg(r),'[]') into result from (
     select a.id,a.oath_statement,a.oath_type,a.status,a.verification_method,a.consequence_type,a.dare_text,
       a.deadline,a.proof_opens_at,coalesce(m.daily_deadline,a.daily_deadline) daily_deadline,
       coalesce(m.current_day,a.current_day) current_day,a.total_days,a.timezone,m.status as membership,
       (select id from public.proofs where oath_id=a.id and submitted_by=u and status='pending_review') pending_proof_id
     from public.oaths a left join public.group_members m on m.oath_id=a.id and m.user_id=u
     where (a.creator_id=u or m.user_id=u) and a.status in ('pending','active','disputed')
     order by a.created_at desc limit 100
   ) r;
   return jsonb_build_object('server_time',now(),'oaths',result);
 end if;
 if action='create' then
   if args->>'confirmed' is distinct from 'true' or coalesce(length(args->>'request_id'),0) not between 8 and 100 then raise exception 'Confirm the exact terms first'; end if;
   insert into oath_internal.mcp_requests values(u,args->>'request_id',args-'phone'-'message',null) on conflict do nothing;
   if not found then
     select oath_id into oid_in from oath_internal.mcp_requests where owner_id=u and request_id=args->>'request_id' and payload=(args-'phone'-'message');
     if oid_in is null then raise exception 'Request ID already used'; end if;
     return jsonb_build_object('oath_id',oid_in,'replayed',true);
   end if;
   mode:=args->>'mode'; penalty:=args->>'consequence'; tz:=args->>'timezone';
   days:=(args->>'days')::int; start_at:=(args->>'opens_at')::timestamptz; end_at:=(args->>'closes_at')::timestamptz;
   if tz is null or not exists(select from pg_timezone_names where name=tz) or days is null or days not between 1 and 365
    or not isfinite(start_at) or not isfinite(end_at) or start_at is null or end_at is null or end_at<=now() or end_at<=start_at
    or (days>1 and (start_at at time zone tz)::date<>(end_at at time zone tz)::date)
    or length(trim(coalesce(args->>'goal','')))=0 then raise exception 'Invalid goal or proof window'; end if;
   if mode='solo' then
     if penalty not in ('anti_charity','social_ransom','public_shame') or
        (penalty='anti_charity' and coalesce(trim(args->>'cause'),'')='') then raise exception 'Choose an existing solo consequence and its details'; end if;
     oid_in:=public.create_oath_with_stake(args->>'goal',((end_at at time zone tz)+(days-1)*interval '1 day') at time zone tz,
       'solo','solo_lonely',penalty::public.consequence_type,0,p_social_phone:=args->>'phone',p_social_msg:=args->>'message',
       p_anti_charity_cause:=args->>'cause',p_timezone:=tz,p_cadence:=case when days=1 then 'once' else 'daily' end);
     update public.oaths set verification_method='ai',daily_deadline=end_at,proof_opens_at=start_at,total_days=days where id=oid_in;
   elsif mode in ('duo','squad') then
     if days<>1 or start_at>now() or penalty not in ('dare','rematch','squad_duty','public_shame') then raise exception 'Group oaths use existing peer rules and one deadline starting now'; end if;
     foreach who in array array(select jsonb_array_elements_text(args->'players')) loop
       select id into strict oid_in from public.profiles where lower(username)=lower(ltrim(who,'@'));
       people:=array_append(people,oid_in);
     end loop;
     if people is null or (mode='duo' and cardinality(people)<>1) or (mode='squad' and cardinality(people)<2) then raise exception 'Check your player list'; end if;
     oid_in:=public.create_oath_with_stake(args->>'goal',end_at,mode::public.oath_type,
       (case when mode='duo' then 'peer' else 'quorum' end)::public.verification_method,penalty::public.consequence_type,
       0,cardinality(people)+1,cardinality(people)+1,p_opponent_id:=case when mode='duo' then people[1] end,
       p_opponent_ids:=case when mode='squad' then people end,p_cadence:='once',p_timezone:=tz,p_dare:=args->>'dare');
   else raise exception 'Unsupported mode'; end if;
   update oath_internal.mcp_requests set oath_id=oid_in,payload=args-'phone'-'message' where owner_id=u and request_id=args->>'request_id';
   return jsonb_build_object('oath_id',oid_in,'server_time',now(),'first_deadline',end_at);
 end if;
 oid_in:=(args->>'oath_id')::uuid;
 select * into strict o from public.oaths where id=oid_in and creator_id=u and status='active'
 and verification_method::text='ai' and stake_amount=0 for update;
 if action='submit' then
   path:=args->>'photo_path';
   if path is not null then
     if not starts_with(path,o.id::text||'/'||u::text||'/mcp-') or not exists(select from storage.objects where bucket_id='oath-proofs' and name=path)
       then raise exception 'Invalid attachment'; end if;
     insert into public.proofs(oath_id,submitted_by,proof_type,proof_url,status,review_deadline,day_number)
       values(o.id,u,'photo',path,'pending_review',now()+interval '24 hours',o.current_day) returning * into p;
   else
     oid_in:=public.submit_oath_proof(o.id,'text',null,args->>'text');
     select * into strict p from public.proofs where id=oid_in;
   end if;
   return jsonb_build_object('proof_id',p.id,'received_at',p.created_at,'review_by',p.review_deadline);
 end if;
 if action='upload' then
   if now()<o.proof_opens_at or now()>=o.daily_deadline then raise exception 'Outside proof window'; end if;
   return jsonb_build_object('prefix',o.id::text||'/'||u::text||'/mcp-');
 end if;
 select * into strict p from public.proofs where oath_id=o.id and submitted_by=u and status='pending_review' and review_deadline>now() for update;
 if action='inspected' and p.id=(args->>'proof_id')::uuid then
   insert into oath_internal.mcp_reads values(c.id,p.id) on conflict do nothing;
   return jsonb_build_object('ok',true);
 elsif action='evidence' then
   return jsonb_build_object('goal',o.oath_statement,'proof_id',p.id,'submitted_at',p.created_at,'opens_at',o.proof_opens_at,
     'closes_at',o.daily_deadline,'server_time',now(),'review_by',p.review_deadline,'text',p.proof_text,'photo_path',p.proof_url);
 elsif action='judge' then
   decision:=args->>'decision';
   if p.id is distinct from (args->>'proof_id')::uuid or decision is null or decision not in ('approve','reject','more')
    or coalesce(length(trim(args->>'reason')),0) not between 5 and 1000
    or not exists(select from oath_internal.mcp_reads where connection_id=c.id and proof_id=p.id)
    then raise exception 'Inspect this exact attempt before judging'; end if;
   perform set_config('oath.ai_attempt',p.id::text,true);
   return oath_internal.decide(o.id,p.id,decision,args->>'reason');
 end if;
 raise exception 'Unknown command';
end $$;
revoke all on function public.oath_mcp from public,anon,authenticated;
grant execute on function public.oath_mcp to service_role;
