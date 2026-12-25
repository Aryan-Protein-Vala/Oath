create or replace function public.auto_resolve_ghosted_proofs() returns integer
language plpgsql security definer set search_path=pg_catalog,public,pg_temp as $$
declare r record; n int:=0;
begin
 perform oath_internal.guard_account(null);
 for r in select o.id,p.id pid,p.submitted_by from public.oaths o join public.proofs p on o.id=p.oath_id
 where o.status='active' and p.status='pending_review' and p.review_deadline<=now()
 order by p.review_deadline limit 100 for update of o skip locked loop
   if exists(select from public.proofs where id=r.pid and status='pending_review' and review_deadline<=now() for update) then
     perform oath_internal.finish(r.id,r.submitted_by,'failed','Review timeout');
     n:=n+1;
   end if;
 end loop;
 return n;
end $$;
create or replace function public.auto_resolve_expired_oaths() returns jsonb
language plpgsql security definer set search_path=pg_catalog,public,pg_temp as $$
declare r record; n int:=0;
begin
 perform oath_internal.guard_account(null);
 for r in select o.id,o.status,pos.user_id from public.oaths o
 join oath_internal.positions pos on pos.oath_id=o.id and pos.disposition is null
 left join public.group_members m on m.oath_id=o.id and m.user_id=pos.user_id
 where (o.status='pending' and o.deadline<=now()) or
 (o.status='active' and (case when o.cadence='daily' then coalesce(m.daily_deadline,o.daily_deadline,o.deadline) else o.deadline end)<=now()
 and not exists(select from public.proofs where oath_id=o.id and submitted_by=pos.user_id and status='pending_review'))
 order by o.deadline,o.id limit 100 for update of o skip locked loop
   if not exists(select from oath_internal.positions where oath_id=r.id and user_id=r.user_id and disposition is null)
     or exists(select from public.proofs where oath_id=r.id and submitted_by=r.user_id and status='pending_review') then continue; end if;
   if r.status='pending' then perform oath_internal.finish(r.id,null,'refund','Invitation expired');
   else perform oath_internal.finish(r.id,r.user_id,'failed','Missed deadline'); end if;
   n:=n+1;
 end loop;
 return jsonb_build_object('success',true,'resolved_count',n);
end $$;

create or replace function public.is_admin() returns boolean language sql stable security definer
set search_path=pg_catalog,public,pg_temp as $$
 select auth.uid() is not null and (auth.uid()='26e5d445-0a36-4c77-a8e6-025dfb55af52'::uuid or coalesce(auth.jwt()->'app_metadata'->>'role','')='admin')
 and exists(select from public.profiles where id=auth.uid() and not is_blocked)
$$;
create function public.admin_pause(p_paused boolean,p_reason text) returns void language plpgsql security definer
set search_path=pg_catalog,public,pg_temp as $$
begin
 if not public.is_admin() or nullif(trim(p_reason),'') is null then raise exception 'Admin and reason required'; end if;
 update oath_internal.controls set paused=p_paused;
 insert into oath_internal.audit(action,details) values('pause',jsonb_build_object('paused',p_paused,'reason',p_reason));
end $$;
create or replace function public.admin_set_blocked(p_user_id uuid,p_blocked boolean) returns void language plpgsql security definer
set search_path=pg_catalog,public,pg_temp as $$
begin
 if not public.is_admin() or p_user_id=auth.uid() or p_blocked is null then raise exception 'Invalid block request'; end if;
 update public.profiles set is_blocked=p_blocked where id=p_user_id;
 if not found then raise exception 'Unknown account'; end if;
 insert into oath_internal.audit(action,details) values('block',jsonb_build_object('user',p_user_id,'blocked',p_blocked));
end $$;
create or replace function public.settle_oath(p_oath_id uuid,p_verdict text) returns jsonb language plpgsql security definer
set search_path=pg_catalog,public,pg_temp as $$
declare prior public.oath_status;
begin
 if not public.is_admin() or p_verdict is null or p_verdict not in ('completed','failed') then raise exception 'Admin verdict required'; end if;
 select status into strict prior from public.oaths where id=p_oath_id and status in ('active','disputed') for update;
 perform oath_internal.finish(p_oath_id,null,p_verdict,'Admin adjudication');
 insert into oath_internal.audit(action,details) values('settle',jsonb_build_object('oath',p_oath_id,'prior',prior,'verdict',p_verdict));
 return jsonb_build_object('status',p_verdict);
end $$;
alter table public.transactions add column destination text,add column wallet_currency text not null default 'USD',add column payout_reference text unique,
 add column reviewed_by uuid,add column refund_of uuid unique references public.transactions;
create function public.admin_record_payout(p_transaction_id uuid,p_reference text) returns void language plpgsql security definer
set search_path=pg_catalog,public,pg_temp as $$
begin
 if not public.is_admin() or nullif(trim(p_reference),'') is null then raise exception 'Admin and payment reference required'; end if;
 perform oath_internal.guard_account(auth.uid());
 update public.transactions set payout_reference=trim(p_reference) where id=p_transaction_id and type='withdrawal' and status='pending' and payout_reference is null;
 if not found then raise exception 'Pending withdrawal required'; end if;
 perform public.admin_process_withdrawal(p_transaction_id);
end $$;

-- Only genuinely paid withdrawals count towards total_withdrawn.
update public.wallets w set total_withdrawn=coalesce((select sum(amount) from public.transactions where wallet_id=w.id and type='withdrawal' and status='completed'),0)
where exists(select from public.transactions where wallet_id=w.id and type='withdrawal' and status='pending');
alter table public.payment_orders add column fx_rate numeric(12,5),add column next_check timestamptz default now(),
add column last_error text,add column attempts int not null default 0;
create index pending_orders_due on public.payment_orders(next_check) where status='pending';
create table oath_internal.payment_events(provider text,event_id text,order_id text,kind text,received_at timestamptz default now(),primary key(provider,event_id));
create function public.payment_event(p_provider text,p_event text,p_order text,p_kind text) returns void language plpgsql security definer
set search_path=pg_catalog,public,pg_temp as $$
begin
 insert into oath_internal.payment_events values(p_provider,p_event,p_order,p_kind,now()) on conflict do nothing;
 if not found then return; end if;
 if p_kind='reversal' then
   perform 1 from public.payment_orders where provider=p_provider and provider_order_id=p_order for update;
   if not found then raise exception 'Reversal has no matching order'; end if;
   update public.payment_orders set last_error='Reversal requires reconciliation',status=case when status='pending' then 'cancelled' else status end
   where provider=p_provider and provider_order_id=p_order;

 else
   update public.payment_orders set next_check=now() where provider=p_provider and provider_order_id=p_order and status='pending';
 end if;
end $$;
create function public.prepare_checkout(p_user uuid) returns void language plpgsql security definer set search_path=pg_catalog,public,pg_temp as $$
begin
 if p_user is null then raise exception 'Account required'; end if;
 perform oath_internal.guard_account(p_user);
 perform pg_advisory_xact_lock(hashtext(p_user::text));
 if (select count(*) from oath_internal.audit where action='checkout' and actor=p_user and at>now()-interval '1 minute')>=10 then raise exception 'Checkout unavailable'; end if;
 insert into oath_internal.audit(actor,action,details) values(p_user,'checkout','{}');
end $$;
CREATE OR REPLACE FUNCTION public.withdraw_funds(p_amount numeric, p_destination character varying DEFAULT 'Unknown'::character varying)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'pg_catalog', 'public', 'pg_temp'
AS $function$
DECLARE
  v_user UUID := auth.uid();
  v_wallet_id UUID;
  v_balance NUMERIC;
  v_clean_amount NUMERIC(12,2);
  v_tx_id UUID := gen_random_uuid();
  v_dest TEXT;
BEGIN
  IF v_user IS NULL THEN
    RAISE EXCEPTION 'Authentication required';
  END IF;

  PERFORM oath_internal.guard_account(v_user);
  IF EXISTS(select from public.payment_orders where user_id=v_user and last_error='Reversal requires reconciliation') then raise exception 'Payment under review'; end if;
  IF p_amount<>round(p_amount,2) or p_amount>50000 or coalesce(lower(trim(p_destination)),'') in ('','unknown') or length(p_destination)>256 then raise exception 'Invalid withdrawal'; end if;
  IF p_amount IS NULL OR p_amount <= 0 THEN
    RAISE EXCEPTION 'Amount must be positive';
  END IF;

  v_clean_amount := round(p_amount::numeric, 2);
  v_dest := coalesce(nullif(trim(p_destination), ''), 'Unknown');

  SELECT id, balance INTO v_wallet_id, v_balance
  FROM public.wallets
  WHERE user_id = v_user
  FOR UPDATE;

  IF v_wallet_id IS NULL THEN
    RAISE EXCEPTION 'Wallet not found';
  END IF;

  IF v_balance < v_clean_amount THEN
    RAISE EXCEPTION 'Insufficient funds in wallet';
  END IF;

  -- Deduct from wallet balance & record withdrawal
  UPDATE public.wallets
  SET
    balance = balance - v_clean_amount,

    updated_at = now()
  WHERE id = v_wallet_id;

  -- Log transaction with 'pending' status for admin payout tracking
  INSERT INTO public.transactions (id, wallet_id, type, amount, description, status,destination)
  VALUES (v_tx_id, v_wallet_id, 'withdrawal', v_clean_amount, 'Withdrawal to ' || v_dest, 'pending',v_dest);

  RETURN jsonb_build_object('success', true, 'transaction_id', v_tx_id, 'amount', v_clean_amount);
END;
$function$;
CREATE OR REPLACE FUNCTION public.admin_process_withdrawal(p_transaction_id uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'pg_catalog', 'public', 'pg_temp'
AS $function$
DECLARE
  v_tx RECORD;
  v_wallet RECORD;
BEGIN
  PERFORM oath_internal.guard_account(auth.uid());
  IF NOT public.is_admin() THEN
    RAISE EXCEPTION 'Unauthorized: Admin access required';
  END IF;

  SELECT * INTO v_tx FROM public.transactions WHERE id = p_transaction_id FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Transaction not found';
  END IF;

  IF v_tx.type <> 'withdrawal' THEN
    RAISE EXCEPTION 'Transaction is not a withdrawal';
  END IF;

  IF v_tx.status IS DISTINCT FROM 'pending' THEN raise exception 'Pending withdrawal required'; END IF;
  INSERT INTO oath_internal.audit(action,details) values('process_withdrawal',jsonb_build_object('tx',v_tx.id,'amount',v_tx.amount,'reference',v_tx.payout_reference));


  IF v_tx.payout_reference IS NULL THEN raise exception 'Payment reference required'; END IF;
  PERFORM oath_internal.guard_account((select user_id from public.wallets where id=v_tx.wallet_id));
  IF EXISTS(select from public.payment_orders po join public.wallets w on w.user_id=po.user_id where w.id=v_tx.wallet_id and po.last_error='Reversal requires reconciliation')
  THEN raise exception 'Payment under review'; END IF;
  UPDATE public.wallets SET total_withdrawn=coalesce(total_withdrawn,0)+v_tx.amount WHERE id=v_tx.wallet_id;
  UPDATE public.transactions
  SET reviewed_by=auth.uid(),status = 'completed'
  WHERE id = p_transaction_id;

  SELECT * INTO v_wallet FROM public.wallets WHERE id = v_tx.wallet_id;
  IF FOUND AND v_wallet.user_id IS NOT NULL THEN
    INSERT INTO public.notifications (user_id, type, title, message, status)
    VALUES (
      v_wallet.user_id,
      'system',
      'Withdrawal Processed',
      'Your withdrawal of $' || v_tx.amount || ' (' || coalesce(v_tx.description, 'Payout') || ') has been sent!',
      'pending'
    );
  END IF;

  RETURN jsonb_build_object('success', true, 'transaction_id', p_transaction_id, 'status', 'completed');
END;
$function$;
CREATE OR REPLACE FUNCTION public.admin_reject_withdrawal(p_transaction_id uuid, p_reason text DEFAULT 'Withdrawal rejected by admin'::text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'pg_catalog', 'public', 'pg_temp'
AS $function$
DECLARE
  v_tx RECORD;
  v_wallet RECORD;
  v_refund_note TEXT;
BEGIN
  PERFORM oath_internal.guard_account(auth.uid());
  IF NOT public.is_admin() THEN
    RAISE EXCEPTION 'Unauthorized: Admin access required';
  END IF;

  SELECT * INTO v_tx FROM public.transactions WHERE id = p_transaction_id FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Transaction not found';
  END IF;

  IF v_tx.type <> 'withdrawal' THEN
    RAISE EXCEPTION 'Transaction is not a withdrawal';
  END IF;

  IF v_tx.status IS DISTINCT FROM 'pending' THEN raise exception 'Pending withdrawal required'; END IF;
  INSERT INTO oath_internal.audit(action,details) values('reject_withdrawal',jsonb_build_object('tx',v_tx.id,'amount',v_tx.amount,'reference',v_tx.payout_reference));


  -- Refund wallet
  SELECT * INTO v_wallet FROM public.wallets WHERE id = v_tx.wallet_id FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Associated wallet not found';
  END IF;

  UPDATE public.wallets
  SET
    balance = balance + v_tx.amount,

    updated_at = now()
  WHERE id = v_wallet.id;

  UPDATE public.transactions
  SET reviewed_by=auth.uid(),status = 'rejected'
  WHERE id = p_transaction_id;

  v_refund_note := 'Refund for rejected withdrawal: ' || coalesce(nullif(trim(p_reason), ''), 'Admin rejection');

  -- Record refund transaction
  INSERT INTO public.transactions (wallet_id, type, amount, description, status,refund_of)
  VALUES (v_wallet.id, 'escrow_release', v_tx.amount, v_refund_note, 'completed',v_tx.id);

  IF v_wallet.user_id IS NOT NULL THEN
    INSERT INTO public.notifications (user_id, type, title, message, status)
    VALUES (
      v_wallet.user_id,
      'system',
      'Withdrawal Refunded',
      'Your withdrawal of $' || v_tx.amount || ' was rejected: ' || coalesce(p_reason, 'Information mismatch') || '. Funds have been restored to your balance.',
      'pending'
    );
  END IF;

  RETURN jsonb_build_object('success', true, 'transaction_id', p_transaction_id, 'status', 'rejected', 'refunded_amount', v_tx.amount);
END;
$function$;
CREATE OR REPLACE FUNCTION public.credit_verified_payment(p_provider text, p_provider_order_id text, p_provider_payment_id text, p_user_id uuid, p_gateway_amount numeric, p_currency text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'pg_catalog', 'public', 'pg_temp'
AS $function$
DECLARE
  v_order public.payment_orders%ROWTYPE;
  v_wallet_id UUID;
BEGIN
  SELECT * INTO v_order
  FROM public.payment_orders
  WHERE provider = p_provider
    AND provider_order_id = p_provider_order_id
    AND user_id = p_user_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Payment order not found for this account';
  END IF;

  IF v_order.status = 'credited' THEN
    IF v_order.provider_payment_id <> p_provider_payment_id THEN
      RAISE EXCEPTION 'Payment order was already credited with a different provider payment';
    END IF;
    RETURN jsonb_build_object('success', true, 'already_credited', true, 'wallet_amount', v_order.wallet_amount);
  END IF;

  PERFORM oath_internal.guard_account(p_user_id);
  IF v_order.status<>'pending' or nullif(trim(p_provider_payment_id),'') is null or p_gateway_amount<>round(p_gateway_amount,2) THEN raise exception 'Invalid payment state'; END IF;
  IF round(coalesce(p_gateway_amount, 0), 2) <> v_order.gateway_amount
     OR upper(coalesce(p_currency, '')) <> v_order.currency THEN
    RAISE EXCEPTION 'Verified provider payment does not match the server-created order';
  END IF;

  SELECT id INTO v_wallet_id
  FROM public.wallets
  WHERE user_id = p_user_id
  FOR UPDATE;

  IF v_wallet_id IS NULL THEN
    RAISE EXCEPTION 'Wallet not found';
  END IF;

  UPDATE public.wallets
  SET balance = balance + v_order.wallet_amount,
      total_deposited = coalesce(total_deposited, 0) + v_order.wallet_amount,
      updated_at = now()
  WHERE id = v_wallet_id;

  INSERT INTO public.transactions (wallet_id, type, amount, description)
  VALUES (
    v_wallet_id,
    'deposit'::public.transaction_type,
    v_order.wallet_amount,
    format('Verified %s payment (%s)', initcap(v_order.provider), p_provider_payment_id)
  );

  UPDATE public.payment_orders
  SET status = 'credited',
      provider_payment_id = p_provider_payment_id,
      credited_at = now()
  WHERE id = v_order.id;

  RETURN jsonb_build_object('success', true, 'already_credited', false, 'wallet_amount', v_order.wallet_amount);
END;
$function$;
CREATE OR REPLACE FUNCTION public.handle_profile_failure(p_user_id uuid, p_lost_amount numeric, p_oath_id uuid)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'pg_catalog', 'public', 'pg_temp'
AS $function$
DECLARE
  v_new_loss_streak INT;
  v_penalty_deadline TIMESTAMPTZ;

BEGIN
  IF p_user_id IS NULL THEN RETURN; END IF;



  UPDATE public.profiles
  SET oaths_failed = coalesce(oaths_failed, 0) + 1,
      total_lost = coalesce(total_lost, 0) + coalesce(p_lost_amount, 0),
      loss_streak = coalesce(loss_streak, 0) + 1,
      penalty_box_until = CASE

        WHEN coalesce(loss_streak, 0) + 1 >= 3 THEN now() + interval '7 days'
        ELSE penalty_box_until
      END,
      updated_at = now()
  WHERE id = p_user_id
  RETURNING loss_streak, penalty_box_until INTO v_new_loss_streak, v_penalty_deadline;

  -- If user reached 3 consecutive failures, notify them about the 7-day Penalty Box
  IF v_new_loss_streak >= 3 AND v_penalty_deadline IS NOT NULL THEN
    INSERT INTO public.notifications (user_id, oath_id, type, title, message)
    VALUES (
      p_user_id,
      p_oath_id,
      'system',
      '🚨 THE PENALTY BOX: 7-Day Account Lockout',
      'You failed 3 oaths in a row. Your account is locked in The Penalty Box for 7 days. Creating and joining oaths is suspended until ' || to_char(v_penalty_deadline, 'Mon DD, YYYY HH24:MI') || ' UTC.'
    );
  END IF;
END;
$function$;

-- These are backend-only from the moment this migration commits.
revoke all on function public.prepare_checkout(uuid),public.payment_event(text,text,text,text),
 public.auto_resolve_expired_oaths(), public.auto_resolve_ghosted_proofs() from public,anon,authenticated;
