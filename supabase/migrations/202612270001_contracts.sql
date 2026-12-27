-- Keep the original transactional implementation private. The public entry
-- point below authenticates every operation, including the new read actions.
alter function public.oath_mcp(text,text,text,jsonb) set schema oath_internal;
revoke all on function oath_internal.oath_mcp from public,anon,authenticated,service_role;

create table oath_internal.drafts(
 id uuid primary key default gen_random_uuid(),
 connection_id uuid not null references public.mcp_connections on delete cascade,
 terms jsonb not null, expires_at timestamptz not null default now()+interval '30 minutes',
 activated uuid references public.oaths on delete cascade
);
create table oath_internal.contracts(
 oath_id uuid primary key references public.oaths on delete cascade,
 criteria jsonb not null, exclusions jsonb not null, schedule jsonb not null,
 remind boolean not null, locked_at timestamptz not null default now()
);
create table oath_internal.attempts(
 proof_id uuid primary key references public.proofs on delete cascade,
 paths jsonb not null default '[]', links jsonb not null default '[]',
 hashes jsonb, pdf text check(length(pdf)<=1200000), findings jsonb, reviewer uuid, appeal jsonb
);
create table oath_internal.practice(
 connection_id uuid primary key references public.mcp_connections on delete cascade,
 id uuid unique default gen_random_uuid(), goal text not null, deadline timestamptz not null,
 evidence text, proof_id uuid, inspected boolean default false, verdict jsonb
);
create table oath_internal.reminded(
 oath_id uuid references public.oaths on delete cascade, step int, primary key(oath_id,step)
);
revoke all on oath_internal.drafts,oath_internal.contracts,oath_internal.attempts,
 oath_internal.practice,oath_internal.reminded from public,anon,authenticated;

-- Compute every opening and closing in local wall time, then store the
-- actual instants. Custom schedules are explicit and never inferred.
create function oath_internal.windows_for(terms jsonb) returns jsonb
language plpgsql set search_path=pg_catalog,public,pg_temp as $$
declare
 tz text:=terms->>'timezone'; freq text:=terms->>'frequency';
 n int:=(terms->>'count')::int; i int; a timestamptz; b timestamptz;
 last_close timestamptz; delta interval; w jsonb; windows jsonb:='[]';
begin
 if not exists(select from pg_timezone_names where name=tz)
 or freq is null or freq not in ('once','daily','weekly','custom')
 or n is null or n not between 1 and 365 or (freq='once' and n<>1)
 or (freq='custom' and jsonb_array_length(terms->'windows') is distinct from n)
 or (terms->>'mode'<>'solo' and freq<>'once') then raise exception 'Invalid schedule'; end if;
 for i in 0..n-1 loop
   w:=case when freq='custom' then terms->'windows'->i else terms end;
   a:=(w->>'opens_at')::timestamptz; b:=(w->>'closes_at')::timestamptz;
   if i>0 and freq in ('daily','weekly') then
     delta:=make_interval(days=>i*case when freq='weekly' then 7 else 1 end);
     a:=((a at time zone tz)+delta) at time zone tz;
     b:=((b at time zone tz)+delta) at time zone tz;
   end if;
   if a is null or b is null or not isfinite(a) or not isfinite(b)
     or b<=now() or a>=b or a<last_close or (terms->>'mode'<>'solo' and a>now())
     then raise exception 'Proof windows must be ordered, non-overlapping and still open or upcoming'; end if;
   windows:=windows||jsonb_build_array(jsonb_strip_nulls(jsonb_build_object(
    'opens_at',a,'closes_at',b,'milestone',case when freq='custom' then w->>'milestone' end)));
   last_close:=b;
 end loop;
 return jsonb_build_object('frequency',freq,'timezone',tz,'required_submissions',n,'windows',windows);
end $$;

create function oath_internal.practice_action(cid uuid, op text, a jsonb) returns jsonb
language plpgsql set search_path=pg_catalog,public,pg_temp as $$
declare d oath_internal.practice;
begin
 if op='start' then
   insert into oath_internal.practice(connection_id,goal,deadline)
   values(cid,coalesce(a->>'goal','Fold a paper crane'),now()+interval '5 minutes')
   on conflict(connection_id) do update set goal=excluded.goal,id=excluded.id,deadline=excluded.deadline,
    evidence=null,proof_id=null,inspected=false,verdict=null returning * into d;
 else
   select * into strict d from oath_internal.practice where connection_id=cid and id=(a->>'demo_id')::uuid for update;
   if op='reset' then
    delete from oath_internal.practice where connection_id=cid;
    return '{"demo":true,"reset":true}';
   elsif op='submit' and d.deadline>now() and d.verdict is null and length(trim(a->>'text')) between 1 and 5000 then
    update oath_internal.practice set evidence=a->>'text',proof_id=gen_random_uuid(),inspected=false where connection_id=cid returning * into d;
   elsif op='inspect' and d.proof_id is not null then
    update oath_internal.practice set inspected=true where connection_id=cid returning * into d;
   elsif op='judge' and d.inspected and d.proof_id=(a->>'proof_id')::uuid and d.verdict is null
     and a->>'decision' in ('approve','more','reject') and length(trim(a->>'reason'))>=5 then
    update oath_internal.practice set verdict=jsonb_build_object('decision',a->>'decision','reason',a->>'reason')
     where connection_id=cid returning * into d;
   elsif op is distinct from 'status' then raise exception 'Check the demo deadline, evidence and inspected proof ID'; end if;
 end if;
 return (to_jsonb(d)-'connection_id'-'id')||jsonb_build_object('demo',true,'demo_id',d.id,'consequences',false,'server_time',now());
end $$;

-- AI windows may be shorter than a calendar day. The ai_window trigger,
-- rather than the human daily break, governs every submission here.
create function oath_internal.ai_bundle(target uuid, args jsonb, via_mcp boolean)
returns jsonb language plpgsql set search_path=pg_catalog,public,pg_temp as $$
declare
 u uuid:=auth.uid(); o public.oaths; p public.proofs; path text;
 paths jsonb:=coalesce(args->'paths',case when args->>'photo_path' is null then '[]'::jsonb else jsonb_build_array(args->>'photo_path') end);
 urls jsonb:=coalesce(args->'links','[]'); note text:=nullif(trim(args->>'text'),'');
 doc text:=args->>'pdf';
begin
 perform oath_internal.guard_account(u);
 select * into strict o from public.oaths where id=target and creator_id=u and status='active'
  and verification_method::text='ai' and stake_amount=0 for update;
 if now()>=o.daily_deadline then raise exception 'Cannot submit proof after deadline'; end if;
 if jsonb_array_length(paths)>5 or jsonb_array_length(urls)>5 or length(note)>5000
 or (paths='[]' and urls='[]' and doc is null and coalesce(length(note),0)<10)
 or exists(select from jsonb_array_elements_text(urls) x where x is null or length(x)>1024
   or x !~ '^https://[^/@[:space:]?#]+([/?#][^[:space:]]*)?$')
 then raise exception 'Check text, photos and HTTPS evidence links'; end if;
 if doc is not null and (length(doc)>1200000 or not starts_with(doc,'JVBERi0') or doc !~ '^[A-Za-z0-9+/]+=*$'
   or position(convert_to('%%EOF','UTF8') in decode(right(doc,1368),'base64'))=0)
 then raise exception 'Invalid PDF'; end if;
 for path in select jsonb_array_elements_text(paths) loop
   if path is null or not starts_with(path,target::text||'/'||u::text||case when via_mcp then '/mcp-' else '/' end)
    or path like '%..%' or not exists(select from storage.objects where bucket_id='oath-proofs' and name=path
     and (via_mcp or owner_id=u::text))
    then raise exception 'Invalid attachment'; end if;
 end loop;
 insert into public.proofs(oath_id,submitted_by,proof_type,proof_url,proof_text,status,review_deadline,day_number)
 values(target,u,(case when paths='[]' then 'text' else 'photo' end),paths->>0,
  coalesce(note,case when doc is not null then 'PDF attached' when urls<>'[]' then 'Evidence links attached' end),
  'pending_review',now()+interval '24 hours',o.current_day) returning * into p;
 insert into oath_internal.attempts(proof_id,paths,links,pdf,hashes)
 values(p.id,paths,urls,doc,case when via_mcp then args->'hashes' end);
 return jsonb_build_object('proof_id',p.id,'received_at',p.created_at,'review_by',p.review_deadline,'attachments',jsonb_array_length(paths));
end $$;
revoke all on function oath_internal.ai_bundle from public,anon,authenticated;
create function public.submit_ai_bundle(target uuid, evidence jsonb) returns jsonb language sql security definer
set search_path=pg_catalog,public,pg_temp as $$
 select oath_internal.ai_bundle(target,evidence,false)
$$;
revoke all on function public.submit_ai_bundle from public,anon;
grant execute on function public.submit_ai_bundle to authenticated;

create function public.oath_mcp(token_hash text,audience text,action text,args jsonb default '{}')
returns jsonb language plpgsql security definer set search_path=pg_catalog,public,pg_temp as $$
declare
 c public.mcp_connections; u uuid; d oath_internal.drafts; k oath_internal.contracts;
 o public.oaths; p public.proofs; a oath_internal.attempts; r jsonb; v jsonb;
 oid_in uuid:=(args->>'oath_id')::uuid; terms jsonb; schedule jsonb; criteria jsonb;
 windows jsonb; invited jsonb; step int; checks jsonb; item jsonb;
begin
 perform oath_internal.oath_mcp(token_hash,audience,'clock','{}');
 select * into strict c from public.mcp_connections where access_hash=token_hash and resource=audience;
 u:=c.owner_id;
 if action='demo' then return oath_internal.practice_action(c.id,args->>'operation',args); end if;
 if action='draft' then
   schedule:=oath_internal.windows_for(args);
   if coalesce(jsonb_array_length(args->'criteria'),0) not between 1 and 10
    or exists(select from jsonb_array_elements_text(args->'criteria') x where nullif(trim(x),'') is null)
    or args->>'consequence'='fiat' then raise exception 'Agree on measurable criteria and a free consequence'; end if;
   if args->>'mode' in ('duo','squad') then
     select jsonb_agg(pr.id order by names.idx) into invited
     from jsonb_array_elements_text(args->'players') with ordinality names(handle,idx)
     join public.profiles pr on lower(pr.username)=lower(ltrim(names.handle,'@')) and pr.id<>u;
     if invited is null or jsonb_array_length(invited)<>jsonb_array_length(args->'players')
       then raise exception 'Check each invited username and exclude yourself'; end if;
     args:=args||jsonb_build_object('invited_ids',invited);
   end if;
   insert into oath_internal.drafts(connection_id,terms) values(c.id,args||jsonb_build_object('schedule',schedule)) returning * into d;
   return jsonb_build_object('draft_id',d.id,'expires_at',d.expires_at,'terms',d.terms-'phone'-'message'-'windows'-'invited_ids',
    'contact_suffix',right(args->>'phone',4),'active',false);
 elsif action='confirm' then
   if args->>'confirmed' is distinct from 'true' then raise exception 'Confirm the saved terms first'; end if;
   select * into strict d from oath_internal.drafts where id=(args->>'draft_id')::uuid and connection_id=c.id for update;
   if d.activated is not null then return jsonb_build_object('oath_id',d.activated,'replayed',true); end if;
   if d.expires_at<=now() then raise exception 'Draft expired. Review a new draft.'; end if;
   terms:=d.terms;
   if terms ? 'invited_ids' then
     perform 1 from public.profiles pr join jsonb_array_elements_text(terms->'players') with ordinality names(handle,idx)
       on pr.id=(terms->'invited_ids'->>((names.idx-1)::int))::uuid and lower(pr.username)=lower(ltrim(names.handle,'@'))
       for share of pr;
     get diagnostics step=row_count;
     if step<>jsonb_array_length(terms->'players') then raise exception 'Player changed username. Review a new draft.'; end if;
   end if;
   schedule:=terms->'schedule'; windows:=schedule->'windows';
   r:=oath_internal.oath_mcp(token_hash,audience,'create',
     (terms-'schedule'-'windows'-'invited_ids')||jsonb_build_object('request_id','contract:'||d.id,'confirmed',true,'days',1,
       'opens_at',windows->0->>'opens_at','closes_at',windows->0->>'closes_at'));
   oid_in:=(r->>'oath_id')::uuid;
   if jsonb_array_length(windows)>1 then
    update public.oaths set cadence='daily',total_days=jsonb_array_length(windows),
      deadline=(windows->-1->>'closes_at')::timestamptz where id=oid_in;
   end if;
   insert into oath_internal.contracts(oath_id,criteria,exclusions,schedule,remind)
    values(oid_in,terms->'criteria',coalesce(terms->'exclusions','[]'),schedule,coalesce((terms->>'remind')::boolean,false));
   update oath_internal.drafts set activated=oid_in,terms='{}' where id=d.id;
   return r||jsonb_build_object('locked',true,'required_submissions',jsonb_array_length(windows));
 elsif action='create' then
   -- Legacy clients still confirm the exact goal. Do not allow a replay
   -- to replace the contract or access a reserved draft request ID.
   if args->>'request_id' like 'contract:%' then raise exception 'Reserved request ID'; end if;
   return oath_internal.oath_mcp(token_hash,audience,action,args);
 elsif action='report' then
   return (select jsonb_build_object('completed',count(*) filter(where disposition='completed'),
     'failed',count(*) filter(where disposition='failed'),'open',count(*) filter(where disposition is null),
     'pending_reviews',(select count(*) from public.proofs where submitted_by=u and status='pending_review'),
     'due_within_24h',(select count(*) from public.oaths active
       join oath_internal.positions pos on pos.oath_id=active.id and pos.user_id=u and pos.disposition is null
       left join public.group_members gm on gm.oath_id=active.id and gm.user_id=u
       where active.status='active' and coalesce(gm.daily_deadline,active.daily_deadline,active.deadline)
        between now() and now()+interval '1 day'
       and not exists(select from public.proofs pr where pr.oath_id=active.id and pr.submitted_by=u and pr.status='pending_review')),
     'completion_percent',round(100.0*count(*) filter(where disposition='completed')/
       nullif(count(*) filter(where disposition in ('completed','failed')),0),1))
     from oath_internal.positions where user_id=u);
 elsif action in ('clock','list','wallet','history','upload','inspected') then
   return oath_internal.oath_mcp(token_hash,audience,action,args);
 end if;

 select * into strict o from public.oaths where id=oid_in and
   (creator_id=u or exists(select from public.group_members where oath_id=oid_in and user_id=u)) for update;
 select * into k from oath_internal.contracts where oath_id=o.id;
 step:=coalesce(o.current_day,1);
 criteria:=coalesce(k.criteria,jsonb_build_array(o.oath_statement));
 if k.schedule->'windows'->(step-1)->>'milestone' is not null then
   criteria:=criteria||jsonb_build_array(k.schedule->'windows'->(step-1)->>'milestone');
 end if;
 v:=jsonb_build_object('criteria',criteria,'exclusions',coalesce(k.exclusions,'[]'),
    'locked',k.oath_id is not null,'window',k.schedule->'windows'->(step-1));
 if action='get' then
   select * into p from public.proofs where oath_id=o.id and submitted_by=u order by created_at desc limit 1;
   select * into a from oath_internal.attempts where proof_id=p.id;
   return v||jsonb_build_object('oath_id',o.id,'goal',o.oath_statement,'status',o.status,'mode',o.oath_type,
     'consequence',o.consequence_type,'verification',o.verification_method,'schedule',k.schedule,'timezone',o.timezone,
     'current_day',step,'total_days',o.total_days,'deadline',o.deadline,'opens_at',o.proof_opens_at,'closes_at',o.daily_deadline,
     'server_time',now(),'reminders',k.remind,'proof_id',p.id,'proof_status',p.status,'reason',p.review_note,
     'findings',a.findings,'appeal',a.appeal-'reviewer');
 end if;
 if o.creator_id<>u or o.stake_amount<>0 then raise exception 'Only your own free commitments are eligible'; end if;
 if action='cancel' then
   if args->>'confirmed' is distinct from 'true' then raise exception 'Confirm cancellation first'; end if;
   if o.status='pending' then perform public.cancel_pending_oath(o.id);
   elsif o.status='active' and o.verification_method::text='ai' and step=1 and now()<o.proof_opens_at
    and not exists(select from public.proofs where oath_id=o.id) then
     perform oath_internal.finish(o.id,null,'refund','Cancelled before opening');
   else raise exception 'Only pending invitations or unopened first windows can be cancelled'; end if;
   return jsonb_build_object('oath_id',o.id,'status','cancelled');
 end if;
 if o.status<>'active' or o.verification_method::text<>'ai' then raise exception 'Active AI oath required'; end if;
 if action='submit' then
   return oath_internal.ai_bundle(o.id,args,true);
 elsif action='evidence' then
   r:=oath_internal.oath_mcp(token_hash,audience,action,args);
   select * into a from oath_internal.attempts where proof_id=(r->>'proof_id')::uuid;
   return r||v||jsonb_build_object('paths',a.paths,'pdf',a.pdf,
    'reused_photo',exists(select from oath_internal.attempts prior join public.proofs old on old.id=prior.proof_id
       where old.submitted_by=u and old.id<>a.proof_id and prior.hashes ?| array(select jsonb_array_elements_text(a.hashes))),'links',a.links,'appeal',a.appeal-'reviewer');
 elsif action='appeal' then
   select * into strict p from public.proofs where oath_id=o.id and submitted_by=u order by created_at desc limit 1 for update;
   if p.id is distinct from (args->>'proof_id')::uuid or p.status not in ('rejected','needs_more_proof')
     or p.day_number<>step or now()>=o.daily_deadline or p.review_deadline<=now()
     or coalesce(length(trim(args->>'reason')),0)<5 then raise exception 'Only the latest disputed attempt within its original window is eligible'; end if;
   update oath_internal.attempts set appeal=jsonb_build_object('reason',args->>'reason','original_reason',p.review_note,
    'original_findings',findings,'requested_at',now(),'reviewer',reviewer),findings=null
    where proof_id=p.id and appeal is null;
   if not found then raise exception 'One appeal per reviewed attempt'; end if;
   delete from oath_internal.mcp_reads where proof_id=p.id;
   update public.proofs set status='pending_review',review_note=null,reviewed_at=null,reviewer_id=null where id=p.id;
   return jsonb_build_object('proof_id',p.id,'review_by',p.review_deadline,'status','pending_review','requires_fresh_inspection',true);
 elsif action='judge' then
   checks:=args->'findings';
   if k.oath_id is not null and jsonb_array_length(k.exclusions)>0 then
     if args->>'decision'='approve' and args->>'exclusions_clear' is distinct from 'true'
       then raise exception 'Check every locked exclusion before approving'; end if;
   end if;
   if k.oath_id is not null or checks is not null then
     if jsonb_array_length(checks) is distinct from jsonb_array_length(criteria) then raise exception 'Review every locked criterion'; end if;
     for i in 0..jsonb_array_length(criteria)-1 loop
       item:=checks->i;
       if item->>'criterion' is distinct from criteria->>i or coalesce(length(trim(item->>'reason')),0)<3
        or coalesce(item->>'result','') not in ('met','missing','uncertain')
        or (args->>'decision'='approve' and item->>'result'<>'met')
        or (args->>'decision'='reject' and item->>'result'='uncertain')
       then raise exception 'Use the exact criteria in order. Missing or uncertain proof cannot pass'; end if;
     end loop;
     if args->>'decision'='reject' and not exists(select from jsonb_array_elements(checks) x where x->>'result'='missing')
       then raise exception 'Identify a missing requirement'; end if;
   end if;
   r:=oath_internal.oath_mcp(token_hash,audience,action,args);
   insert into oath_internal.attempts(proof_id,findings,reviewer) values((r->>'proof_id')::uuid,checks,c.id)
    on conflict(proof_id) do update set findings=excluded.findings,reviewer=excluded.reviewer;
   if args->>'decision'='approve' and step<o.total_days and k.oath_id is not null then
     update public.oaths set proof_opens_at=(k.schedule->'windows'->step->>'opens_at')::timestamptz,
       daily_deadline=(k.schedule->'windows'->step->>'closes_at')::timestamptz where id=o.id;
   end if;
   select * into strict o from public.oaths where id=oid_in;
   return r||jsonb_build_object('oath_id',o.id,'oath_status',o.status,'current_day',o.current_day,'total_days',o.total_days,
      'next_window',case when o.status='active' then jsonb_build_object('opens_at',o.proof_opens_at,'closes_at',o.daily_deadline) end);
 end if;
 raise exception 'Unknown command';
end $$;
revoke all on function public.oath_mcp from public,anon,authenticated;
grant execute on function public.oath_mcp to service_role;

-- Read-only contract view for the app. Only the owner and named players.
create function public.my_oath_contract(target uuid) returns jsonb
language sql stable security definer set search_path=pg_catalog,public,pg_temp as $$
 select jsonb_build_object('criteria',k.criteria,'exclusions',k.exclusions,'frequency',k.schedule->>'frequency',
 'window',k.schedule->'windows'->(coalesce(o.current_day,1)-1),'remind',k.remind,
 'findings',(select a.findings from public.proofs p join oath_internal.attempts a on a.proof_id=p.id
   where p.oath_id=target and p.submitted_by=auth.uid() and p.day_number=o.current_day order by p.created_at desc limit 1))
 from oath_internal.contracts k join public.oaths o on o.id=k.oath_id
 where k.oath_id=target and (o.creator_id=auth.uid() or exists(
 select from public.group_members where oath_id=target and user_id=auth.uid()))
$$;
revoke all on function public.my_oath_contract from public,anon;
grant execute on function public.my_oath_contract to authenticated;

create function public.oath_reminders() returns integer language plpgsql security definer
set search_path=pg_catalog,public,pg_temp as $$
declare n integer;
begin
 perform oath_internal.guard_account(null);
 delete from oath_internal.drafts where activated is null and expires_at<=now();
 delete from oath_internal.practice where deadline<now()-interval '1 day';
 update oath_internal.attempts a set pdf=null where a.pdf is not null and exists(
  select from public.proofs p where p.id=a.proof_id and p.review_deadline<=now());
 with due as (
   insert into oath_internal.reminded(oath_id,step)
    select o.id,o.current_day from public.oaths o join oath_internal.contracts k on k.oath_id=o.id
    where k.remind and o.status='active' and o.verification_method::text='ai'
      and o.proof_opens_at<=now() and o.daily_deadline>now() and o.daily_deadline<=now()+interval '1 hour'
      and not exists(select from public.proofs where oath_id=o.id and status='pending_review')
    on conflict do nothing returning oath_id,step
 )
 insert into public.notifications(user_id,oath_id,type,title,message)
 select o.creator_id,o.id,'system','Proof due soon',due.step::text from due join public.oaths o on o.id=due.oath_id;
 get diagnostics n=row_count;
 return n;
end $$;
revoke all on function public.oath_reminders from public,anon,authenticated;
grant execute on function public.oath_reminders to service_role;

create or replace function public.my_oath_inbox() returns jsonb language sql stable security definer
set search_path=pg_catalog,public,pg_temp as $$
 with items as (
   select n.id,n.oath_id,n.created_at,case
    when n.title='Proof due soon' and o.status='active' and o.creator_id=auth.uid()
      and o.current_day::text=n.message and o.daily_deadline>now()
      and not exists(select from public.proofs live where live.oath_id=o.id and live.status='pending_review')
      then 'Proof due within the hour'
    when n.title like '%PENALTY BOX%' then 'Account locked for 7 days'
    when n.title in ('Withdrawal Processed','Withdrawal Refunded','Deposit Confirmed') and n.oath_id is null then n.title
    when n.type in ('invite_duo','invite_squad') and o.status='pending' and m.status='invited' then 'Challenge invitation'
    when n.type='verify_proof' and o.status='active' and pr.status='pending_review'
      and not exists(select from public.votes v where v.proof_id=pr.id and v.voter_id=auth.uid()) then 'Proof needs review'
    when n.title in ('Rematch due','Squad duty','Dare due','Confession due') then n.title
    when n.title='Proof reviewed' and pr.status::text=n.message and n.message in ('needs_more_proof','rejected') and o.status='active'
      and not exists(select from public.proofs newer where newer.oath_id=o.id and newer.submitted_by=auth.uid() and newer.created_at>pr.created_at)
      then 'New proof needed'
   end as title, left(o.oath_statement,90) as goal
   from public.notifications n left join public.oaths o on o.id=n.oath_id
   left join public.proofs pr on pr.id=n.proof_id
   left join public.group_members m on m.oath_id=o.id and m.user_id=auth.uid()
   where n.user_id=auth.uid() and n.status='pending'
 ), grouped as (
   select array_agg(id) ids,oath_id,max(created_at) created_at,
     string_agg(distinct title,' · ') title,goal
   from items where title is not null group by oath_id,goal,coalesce(oath_id,id)
 )
 select coalesce(jsonb_agg(grouped order by created_at desc),'[]') from grouped
$$;
revoke all on function public.my_oath_inbox from public,anon;
grant execute on function public.my_oath_inbox to authenticated;
