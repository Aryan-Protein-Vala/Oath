-- Individual buy-ins. Never infer a deposit from an invitation.
create schema oath_internal;
revoke all on schema oath_internal from public, anon, authenticated;
create table oath_internal.controls(singleton boolean primary key default true check(singleton), paused boolean not null default false);
insert into oath_internal.controls default values;
create table oath_internal.audit(
 id bigint generated always as identity primary key, actor uuid default auth.uid(),
 action text not null, details jsonb not null, at timestamptz default now());
create table oath_internal.positions(
 oath_id uuid references public.oaths, user_id uuid references public.profiles,
 amount numeric(12,2) not null check(amount>=0), funding uuid unique references public.transactions,
 disposition text check(disposition in ('completed','failed','refund')),
 movement uuid unique references public.transactions, closed_at timestamptz,
 primary key(oath_id,user_id), check((amount=0)=(funding is null)));
-- Fail closed on ambiguous legacy funding. Reconcile before upgrading.
do $$
declare r record; tx uuid;
begin
 for r in
 select id oid,creator_id uid,stake_amount amount from public.oaths where oath_type='solo' and status in ('active','pending','disputed')
 union all select m.oath_id,m.user_id,m.stake_amount from public.group_members m join public.oaths o on o.id=m.oath_id
 where o.status in ('active','pending','disputed') and m.status='joined' and o.oath_type<>'solo'
 loop
   tx:=null;
   if r.amount>0 then
     select t.id into strict tx from public.transactions t join public.wallets w on w.id=t.wallet_id
     where w.user_id=r.uid and t.oath_id=r.oid and t.type='escrow_lock' and t.amount=r.amount;
   end if;
   insert into oath_internal.positions(oath_id,user_id,amount,funding) values(r.oid,r.uid,r.amount,tx);
 end loop;
 if exists(select from public.wallets w where escrow_locked<>(select coalesce(sum(amount),0) from oath_internal.positions where user_id=w.user_id))
 then raise exception 'Reconcile existing wallet escrow before upgrading'; end if;
end $$;

create function oath_internal.guard_account(u uuid) returns void language plpgsql as $$
begin
 if (select paused from oath_internal.controls for share) then raise exception 'Platform paused'; end if;
 if u is not null and not exists(select from public.profiles where id=u and not is_blocked)
 then raise exception 'Account unavailable'; end if;
end $$;

create function oath_internal.fund(o uuid,u uuid,a numeric) returns void language plpgsql as $$
declare tx uuid;
begin
 if a>0 then
 select t.id into strict tx from public.transactions t join public.wallets w on w.id=t.wallet_id
 where w.user_id=u and t.oath_id=o and t.type='escrow_lock' and t.amount=a;
 end if;
 insert into oath_internal.positions(oath_id,user_id,amount,funding) values(o,u,a,tx);
end $$;

drop trigger if exists trg_transactions_ignore_non_positive on public.transactions;
drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created after insert on auth.users for each row execute function public.handle_new_user();

create function oath_internal.finish(oid_in uuid, who uuid, outcome text, reason text)
returns void language plpgsql set search_path=pg_catalog,public,pg_temp as $$
declare o public.oaths; p oath_internal.positions; w uuid; tx uuid; final_status public.oath_status;
begin
 perform oath_internal.guard_account(null);
 select * into strict o from public.oaths where id=oid_in for update;
 if o.status not in ('active','pending','disputed') then return; end if;
 if outcome not in ('completed','failed','refund') or outcome is null then raise exception 'Invalid outcome'; end if;
 if who is not null and not exists(select from oath_internal.positions where oath_id=o.id and user_id=who and disposition is null)
 then raise exception 'No open position'; end if;
 -- A weakest-link loss refunds the other still-open stakes.
 for p in select * from oath_internal.positions where oath_id=o.id and disposition is null
 and (who is null or user_id=who or (outcome='failed' and o.group_mode='weakest_link'))
 order by user_id for update loop
   tx:=null;
   p.disposition:=case when who is not null and p.user_id<>who then 'refund' else outcome end;
   if p.amount>0 then
     update public.wallets set escrow_locked=escrow_locked-p.amount,
       balance=balance+case when p.disposition='failed' then 0 else p.amount end,
       total_lost=coalesce(total_lost,0)+case when p.disposition='failed' then p.amount else 0 end,updated_at=now()
     where user_id=p.user_id and escrow_locked>=p.amount returning id into strict w;
     insert into public.transactions(wallet_id,oath_id,type,amount,description)
     values(w,o.id,case when p.disposition='failed' then 'penalty' else 'escrow_release' end::transaction_type,p.amount,p.disposition||' — '||reason)
     returning id into strict tx;
   end if;
   update oath_internal.positions set disposition=p.disposition,movement=tx,closed_at=now() where oath_id=o.id and user_id=p.user_id;
   update public.group_members set status=case when p.disposition='completed' then 'completed' else 'failed' end,
      is_winner=p.disposition='completed',updated_at=now() where oath_id=o.id and user_id=p.user_id;
   if p.disposition='completed' then perform public.handle_profile_completion(p.user_id);
   elsif p.disposition='failed' then perform public.handle_profile_failure(p.user_id,p.amount,o.id); end if;
   if o.consequence_type='public_shame' and p.disposition<>'refund' then
     insert into public.wall_entries(oath_id,user_id,wall_type,oath_statement,stake_amount,username)
     select o.id,p.user_id,case when p.disposition='completed' then 'honor' else 'shame' end::wall_type,o.oath_statement,p.amount,username from public.profiles where id=p.user_id;
   end if;
   update public.notifications set status='read' where oath_id=o.id and status='pending' and type='verify_proof'
     and ((user_id=p.user_id and p.disposition<>'completed') or proof_id in (select id from public.proofs where oath_id=o.id and submitted_by=p.user_id));
   update public.proofs set status='rejected',reviewed_at=now(),review_note=reason where oath_id=o.id and submitted_by=p.user_id and status in ('pending_review','needs_more_proof');
 end loop;
 if exists(select from oath_internal.positions where oath_id=o.id and disposition is null) then return; end if;
 final_status:=case when outcome='refund' then 'cancelled'
   when outcome='failed' and o.group_mode='weakest_link' then 'failed'
   when exists(select from oath_internal.positions where oath_id=o.id and disposition='completed') then 'completed'
   else 'failed' end::oath_status;
 update public.oaths set status=final_status,settled_at=now(),updated_at=now(),
 completed_at=case when final_status='completed' then now() end,failed_at=case when final_status='failed' then now() end where id=o.id;
 update public.notifications set status='read' where oath_id=o.id and status='pending' and type in ('invite_duo','invite_squad','verify_proof','invite_nominee');
 update public.nominees set verified=true,verdict=case when reason='forfeited' then reason else final_status::text end,responded_at=now() where oath_id=o.id;
 insert into public.notifications(user_id,oath_id,type,title,message)
 select nominee_user_id,o.id,'oath_settled','Oath closed',final_status::text from public.nominees where oath_id=o.id and nominee_user_id is not null;
end $$;

create or replace function public.cancel_pending_oath(p_oath_id uuid) returns void
language plpgsql security definer set search_path=pg_catalog,public,pg_temp as $$
begin
 perform oath_internal.guard_account(auth.uid());
 if not exists(select from public.oaths where id=p_oath_id and creator_id=auth.uid() and status='pending' for update)
 then raise exception 'Pending oath required'; end if;
 perform oath_internal.finish(p_oath_id,null,'refund','cancelled');
end $$;
create or replace function public.forfeit_oath(p_oath_id uuid,p_note text default null) returns void
language plpgsql security definer set search_path=pg_catalog,public,pg_temp as $$
begin
 perform oath_internal.guard_account(auth.uid());
 if auth.uid() is null or not exists(select from public.oaths where id=p_oath_id and status='active' for update)
 then raise exception 'Active oath required'; end if;
 perform oath_internal.finish(p_oath_id,auth.uid(),'failed','forfeited');
end $$;
create or replace function public.forfeit_squad_member(p_oath_id uuid,p_member_id uuid default null) returns void
language sql security definer set search_path=pg_catalog,public,pg_temp as $$
 select public.forfeit_oath(p_oath_id);
$$;
