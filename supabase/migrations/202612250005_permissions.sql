-- Only app routines are changed, never extension grants.
drop function if exists public.admin_add_funds(uuid,numeric);
drop function if exists public.settle_duo_oath(uuid,uuid,text);
drop function if exists public.settle_duo_oath(uuid,uuid);
drop function if exists public.settle_oath_atomically(uuid,boolean,text,text,boolean);
create or replace function public.is_oath_member(p_oath_id uuid) returns boolean language sql stable security definer
set search_path=pg_catalog,public,pg_temp as $$
 select exists(select from public.oaths where id=p_oath_id and creator_id=auth.uid())
 or exists(select from public.group_members where oath_id=p_oath_id and user_id=auth.uid() and status<>'invited')
 or exists(select from public.nominees where oath_id=p_oath_id and nominee_user_id=auth.uid())
$$;
create or replace function public.is_oath_participant(p_oath_id uuid,p_user_id uuid) returns boolean language sql stable security definer
set search_path=pg_catalog,public,pg_temp as $$
 select p_user_id=auth.uid() and public.is_oath_member(p_oath_id)
$$;
drop policy if exists "Oath private details viewable by participants" on public.oath_private_details;
create policy details_read on public.oath_private_details for select to authenticated using(public.is_oath_member(oath_id));
drop policy if exists "Nominees viewable by oath participants or assigned nominee" on public.nominees;
create policy assigned_referee on public.nominees for select to authenticated using(nominee_user_id=auth.uid());
drop policy if exists "Pending duo invitations are readable" on public.oaths;
create policy open_invites on public.oaths for select to authenticated using(oath_type='duo' and status='pending' and opponent_id is null);
drop policy if exists "Users can insert notifications" on public.notifications;
revoke insert,update on public.notifications from public,anon,authenticated;
grant select,delete,update(status) on public.notifications to authenticated;
grant select,insert on public.messages to authenticated;
grant select on public.nominees,public.oath_private_details to authenticated;
revoke update,insert,delete on public.transactions,public.wallets,public.profiles from public,anon,authenticated;
revoke all on public.nominees,public.oath_private_details from anon;
drop policy if exists "Public wall entries are readable" on public.wall_entries;
create function public.wall_visible(p_id uuid) returns boolean language sql stable security definer set search_path=pg_catalog,public,pg_temp as $$
 select exists(select from public.oaths where id=p_id and consequence_type='public_shame')
$$;
create policy opted_in_wall on public.wall_entries for select using(public.wall_visible(oath_id));
update storage.buckets set public=false,allowed_mime_types=array['image/jpeg','image/png','image/webp','image/gif','video/mp4','video/webm','video/quicktime'] where id='oath-proofs';
drop policy if exists "Anyone can view oath-proofs" on storage.objects;
drop policy if exists "Authenticated users can upload oath-proofs" on storage.objects;
drop policy if exists "Oath participants can read proof files" on storage.objects;
drop policy if exists "Users upload own oath proof files" on storage.objects;
create policy private_media on storage.objects for select to authenticated using(
 bucket_id='oath-proofs' and case when split_part(name,'/',1)~'^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$'
 then public.is_oath_member(split_part(name,'/',1)::uuid) else false end);
create policy own_upload on storage.objects for insert to authenticated with check(
 bucket_id='oath-proofs' and split_part(name,'/',2)=auth.uid()::text and owner_id=auth.uid()::text and
 exists(select from public.oaths o where o.id::text=split_part(name,'/',1) and o.status='active' and public.is_oath_member(o.id)));
update public.proofs set proof_url=split_part(regexp_replace(proof_url,'^.*/oath-proofs/',''), '?',1)
 where proof_type in ('photo','video','screenshot') and proof_url like '%/oath-proofs/%';
do $$
declare r record;
begin
 for r in select proname,oid::regprocedure sig from pg_proc where pronamespace='public'::regnamespace and proname in (
 'add_funds_server','admin_process_withdrawal','admin_reject_withdrawal','admin_pause','admin_record_payout','admin_set_blocked','settle_oath',
 'auto_resolve_expired_oaths','auto_resolve_ghosted_proofs','credit_verified_payment','payment_event','prepare_checkout',
 'handle_profile_completion','handle_profile_failure','handle_profile_success','record_oath_success','cancel_duo_challenge',
 'vote_on_proof','fail_squad_member','forfeit_weakest_link_squad','wall_visible','is_admin','is_oath_member','is_oath_participant',
 'accept_duo_challenge','create_oath_with_stake','join_squad','cancel_pending_oath','forfeit_oath','forfeit_squad_member',
 'withdraw_funds','submit_oath_proof','pass_today_work','reject_proof','request_more_proof','cast_squad_vote',
 'verify_nominee','get_nominee_challenge','check_username_available','update_username') loop
 execute format('revoke all on function %s from public,anon,authenticated,service_role',r.sig);
 if r.proname in ('auto_resolve_expired_oaths','auto_resolve_ghosted_proofs','credit_verified_payment','payment_event','prepare_checkout') then
   execute format('grant execute on function %s to service_role',r.sig);
 elsif r.proname not in ('add_funds_server','handle_profile_completion','handle_profile_failure','handle_profile_success','record_oath_success','cancel_duo_challenge','vote_on_proof','fail_squad_member','forfeit_weakest_link_squad') then
   execute format('grant execute on function %s to authenticated',r.sig);
   if r.proname in ('verify_nominee','get_nominee_challenge','check_username_available','wall_visible','is_admin','is_oath_member') then
     execute format('grant execute on function %s to anon',r.sig);
   end if;
 end if;
 end loop;
end $$;

-- Record the proof message transactionally even if the browser closes immediately.
create function oath_internal.proof_message() returns trigger language plpgsql security definer
set search_path=pg_catalog,public,pg_temp as $$
begin
 insert into public.messages(oath_id,sender_id,type,proof_id,content)
 values(new.oath_id,new.submitted_by,'proof',new.id,coalesce(new.proof_url,new.proof_text,'Evidence submitted'));
 return new;
end $$;
create trigger proof_message after insert on public.proofs for each row execute function oath_internal.proof_message();
drop policy if exists "Users can insert messages into their oaths" on public.messages;
create policy participant_messages on public.messages for insert to authenticated with check(
 sender_id=auth.uid() and public.is_oath_member(oath_id) and type in ('text','image','video','file','attachment')
 and proof_id is null and length(trim(content)) between 1 and 5000
 and exists(select from public.profiles where id=auth.uid() and not is_blocked));
