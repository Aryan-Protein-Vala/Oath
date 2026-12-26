alter type public.consequence_type add value if not exists 'dare';
alter table public.oaths add column dare_text text;
alter table public.oath_private_details add column social_ransom_photo text;
-- The referee needs proof access, never the creator's private confession.
alter policy details_read on public.oath_private_details using (
  exists(select from public.oaths o where o.id=oath_id and o.creator_id=auth.uid())
);

drop function public.create_oath_with_stake(text,timestamptz,public.oath_type,public.verification_method,public.consequence_type,numeric,integer,integer,uuid,text,text,text,text,public.group_mode,text,uuid[],text,timestamptz);
CREATE OR REPLACE FUNCTION public.create_oath_with_stake(p_oath_statement text, p_deadline timestamp with time zone, p_oath_type oath_type, p_verification_method verification_method, p_consequence_type consequence_type, p_stake_amount numeric DEFAULT 0, p_min_players integer DEFAULT 1, p_max_players integer DEFAULT 1, p_opponent_id uuid DEFAULT NULL::uuid, p_nominee_email text DEFAULT NULL::text, p_social_phone text DEFAULT NULL::text, p_social_msg text DEFAULT NULL::text, p_anti_charity_cause text DEFAULT NULL::text, p_group_mode group_mode DEFAULT NULL::group_mode, p_cadence text DEFAULT 'daily'::text, p_opponent_ids uuid[] DEFAULT NULL::uuid[], p_timezone text DEFAULT NULL::text, p_daily_deadline timestamp with time zone DEFAULT NULL::timestamp with time zone, p_dare text default null, p_social_photo text default null)
 RETURNS uuid
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'pg_catalog', 'public', 'pg_temp'
AS $function$
DECLARE
  v_user UUID := auth.uid();
  v_wallet_id UUID;
  v_oath_id UUID := gen_random_uuid();
  v_total_stake NUMERIC;
  v_platform_fee NUMERIC;
  v_total_deduction NUMERIC;
  v_min_players INT;
  v_max_players INT;
  v_nominee_user_id UUID;
  v_initial_status public.oath_status;
  v_cadence TEXT := coalesce(nullif(trim(p_cadence), ''), 'daily');
  v_total_days INT := 1;
  v_daily_deadline TIMESTAMPTZ;
  v_penalty_box TIMESTAMPTZ;
  v_friend_id UUID;
  v_invited_count INT := 0;
  v_tz TEXT := coalesce(nullif(trim(p_timezone), ''), 'UTC');
BEGIN
  PERFORM oath_internal.guard_account(v_user);
  p_daily_deadline:=null;
  IF NOT EXISTS(select from pg_timezone_names where name=coalesce(nullif(trim(p_timezone),''),'UTC')) THEN raise exception 'Invalid timezone'; END IF;
  IF v_user IS NULL THEN RAISE EXCEPTION 'Authentication required'; END IF;

  -- shared_oath remains available to the older funded duo flow.
  IF p_consequence_type IS NULL OR NOT (
    (p_consequence_type::text = 'fiat' AND p_stake_amount > 0)
    OR (p_oath_type='duo' AND p_consequence_type::text='shared_oath')
    OR (p_stake_amount=0 AND (
      (p_consequence_type::text='public_shame' AND p_oath_type<>'lobby')
      OR (p_oath_type='solo' AND p_consequence_type::text IN ('anti_charity','social_ransom'))
      OR (p_oath_type='duo' AND p_consequence_type::text in ('rematch','dare') AND p_opponent_id IS NOT NULL)
      OR (p_oath_type='squad' AND p_consequence_type::text in ('squad_duty','dare') AND coalesce(cardinality(p_opponent_ids),0)>=2)
    ))
  ) THEN RAISE EXCEPTION 'Invalid consequence or stake for this mode'; END IF;

  IF p_oath_type='squad' AND (p_max_players IS NULL OR p_max_players NOT BETWEEN 3 AND 100
     OR (p_opponent_ids IS NOT NULL AND cardinality(p_opponent_ids)<>p_max_players-1))
  THEN RAISE EXCEPTION 'Squad size must be 3–100 including the creator and match invitations'; END IF;
  IF p_oath_type<>'squad' AND cardinality(p_opponent_ids)>0 THEN RAISE EXCEPTION 'Only squads take a list of invites'; END IF;
  IF p_consequence_type::text<>'social_ransom' THEN p_social_phone:=null; p_social_msg:=null; END IF;
  IF p_consequence_type::text<>'anti_charity' THEN p_anti_charity_cause:=null; END IF;
  IF p_verification_method<>'nominee' THEN p_nominee_email:=null; END IF;

  IF p_consequence_type::text='dare' THEN
    p_dare:=btrim(p_dare);
    IF coalesce(length(p_dare),0) not between 1 and 200 or p_dare !~ '[^[:space:]]'
      THEN raise exception 'Write a dare of 1–200 characters'; END IF;
  ELSE p_dare:=null; END IF;
  IF p_social_photo is not null THEN
    IF p_consequence_type::text<>'social_ransom' or octet_length(p_social_photo)>800023
       or left(p_social_photo,27)<>'data:image/jpeg;base64,/9j/'
       or right(encode(decode(substr(p_social_photo,24),'base64'),'hex'),4)<>'ffd9'
    THEN raise exception 'Attach a JPEG up to 600 KB to Social Ransom only'; END IF;
  END IF;

  -- The current lobby form sends peer. Lobby decisions always require a vote.
  IF p_oath_type='lobby' and p_verification_method='peer' then p_verification_method:='quorum'; end if;
  IF p_stake_amount is null or p_stake_amount<>round(p_stake_amount,2) or p_stake_amount>50000
    or not isfinite(p_deadline) or v_cadence not in ('daily','once')
    or p_max_players>100 or p_min_players>100 or cardinality(p_opponent_ids)>99
    or (p_oath_type='lobby' and p_min_players>10)
    or (p_oath_type<>'duo' and p_opponent_id is not null)
    or (p_oath_type='solo' and p_verification_method not in ('nominee','solo_lonely'))
    or (p_oath_type='duo' and p_verification_method<>'peer')
    or (p_oath_type in ('squad','lobby') and p_verification_method<>'quorum')
    or exists(select from unnest(p_opponent_ids) x group by x having count(*)>1 or x=v_user or x is null)
    THEN raise exception 'Invalid challenge settings'; END IF;
  SELECT penalty_box_until INTO v_penalty_box FROM public.profiles WHERE id = v_user;
  IF v_penalty_box IS NOT NULL AND v_penalty_box > now() THEN
    RAISE EXCEPTION 'You are locked in The Penalty Box until % UTC for 3 consecutive oath failures. You cannot create oaths.', to_char(v_penalty_box, 'Mon DD, YYYY HH24:MI');
  END IF;

  IF length(trim(p_oath_statement)) NOT BETWEEN 1 AND 500 THEN RAISE EXCEPTION 'Statement must be 1–500 chars'; END IF;
  IF p_deadline <= now() THEN RAISE EXCEPTION 'Deadline must be in the future'; END IF;
  IF p_stake_amount < 0 THEN RAISE EXCEPTION 'Stake amount cannot be negative'; END IF;

  IF p_oath_type = 'duo' AND p_opponent_id IS NOT NULL AND p_opponent_id = v_user THEN
    RAISE EXCEPTION 'You cannot challenge yourself';
  END IF;

  IF p_verification_method = 'nominee' AND coalesce(trim(p_nominee_email), '') = '' THEN
    RAISE EXCEPTION 'Nominee verification requires a nominee email or username';
  END IF;

  IF p_consequence_type = 'social_ransom' AND (coalesce(trim(p_social_phone), '') = '' OR coalesce(trim(p_social_msg), '') = '') THEN
    RAISE EXCEPTION 'Social ransom requires both phone and message';
  END IF;

  IF p_oath_type IN ('duo', 'squad') AND p_group_mode IS NULL THEN
    p_group_mode := 'survival';
  END IF;

  -- 1x Stake + 10% fee upfront
  v_total_stake := p_stake_amount;

  IF p_oath_type = 'duo' THEN
    v_min_players := 2;
    v_max_players := 2;
    v_initial_status := 'pending';
  ELSIF p_oath_type = 'squad' THEN
    IF p_opponent_ids IS NOT NULL AND array_length(p_opponent_ids, 1) > 0 THEN
      v_invited_count := array_length(p_opponent_ids, 1);
    END IF;
    v_min_players := greatest(2, v_invited_count + 1);
    v_max_players := greatest(v_min_players, coalesce(p_max_players, 8));
    v_initial_status := 'pending';
  ELSIF p_oath_type = 'lobby' THEN
    v_min_players := greatest(2, coalesce(p_min_players, 2));
    v_max_players := least(10, greatest(v_min_players, coalesce(p_max_players, 10)));
    v_initial_status := 'pending';
  ELSE
    v_min_players := 1;
    v_max_players := 1;
    v_initial_status := 'active';
  END IF;

  v_platform_fee := round(v_total_stake * 0.10, 2);
  v_total_deduction := v_total_stake + v_platform_fee;

  IF v_total_deduction > 0 THEN
    UPDATE public.wallets
    SET balance = balance - v_total_deduction,
        escrow_locked = escrow_locked + v_total_stake,
        updated_at = now()
    WHERE user_id = v_user AND balance >= v_total_deduction
    RETURNING id INTO v_wallet_id;

    IF v_wallet_id IS NULL THEN
      RAISE EXCEPTION 'Insufficient balance to cover total charge ($% required: $% stake + 10%% fee)', v_total_deduction, v_total_stake;
    END IF;
  ELSE
    SELECT id INTO v_wallet_id FROM public.wallets WHERE user_id = v_user LIMIT 1;
  END IF;

  -- Calculate Cadence & Local Midnight Deadline
  IF v_cadence = 'daily' THEN
    v_total_days := greatest(1, (p_deadline at time zone v_tz)::date - (now() at time zone v_tz)::date + 1);
    IF p_daily_deadline IS NOT NULL AND p_daily_deadline > now() THEN
      v_daily_deadline := p_daily_deadline;
    ELSE
      v_daily_deadline := public.calculate_next_local_midnight(v_tz, 1);
    END IF;
  ELSE
    v_cadence := 'once';
    v_total_days := 1;
    v_daily_deadline := p_deadline;
  END IF;

  -- 1. INSERT OATH FIRST
  INSERT INTO public.oaths (
    id, creator_id, oath_statement, deadline, oath_type, verification_method,
    consequence_type, stake_amount, status, min_players, max_players, opponent_id, group_mode,
    cadence, total_days, current_day, current_streak, daily_deadline, timezone, dare_text
  ) VALUES (
    v_oath_id, v_user, p_oath_statement, p_deadline, p_oath_type, p_verification_method,
    p_consequence_type, p_stake_amount, v_initial_status,
    v_min_players, v_max_players, p_opponent_id, p_group_mode,
    v_cadence, v_total_days, 1, 0, v_daily_deadline, v_tz, p_dare
  );

  -- 2. INSERT TRANSACTIONS
  IF v_total_deduction > 0 AND v_wallet_id IS NOT NULL THEN
    INSERT INTO public.transactions (wallet_id, oath_id, type, amount, description)
    VALUES (v_wallet_id, v_oath_id, 'escrow_lock', v_total_stake, 'Stake locked in escrow');

    IF v_platform_fee > 0 THEN
      INSERT INTO public.transactions (wallet_id, oath_id, type, amount, description)
      VALUES (v_wallet_id, v_oath_id, 'house_cut', v_platform_fee, '10% Upfront Platform Protocol Fee');
    END IF;
  END IF;

  IF coalesce(p_social_phone, '') <> '' OR coalesce(p_social_msg, '') <> '' OR coalesce(p_nominee_email, '') <> '' OR coalesce(p_anti_charity_cause, '') <> '' THEN
    INSERT INTO public.oath_private_details (oath_id, social_ransom_phone, social_ransom_message, nominee_email, anti_charity_cause, social_ransom_photo)
    VALUES (v_oath_id, p_social_phone, p_social_msg, p_nominee_email, p_anti_charity_cause, p_social_photo);
  END IF;

  IF p_verification_method = 'nominee' AND coalesce(trim(p_nominee_email), '') <> '' THEN
    SELECT p.id INTO v_nominee_user_id
    FROM public.profiles p
    LEFT JOIN auth.users u ON u.id = p.id
    WHERE lower(p.username) = lower(ltrim(trim(p_nominee_email), '@'))
       OR lower(u.email) = lower(trim(p_nominee_email))
    LIMIT 1;

    INSERT INTO public.nominees (oath_id, email, nominee_user_id, verification_token)
    VALUES (v_oath_id, trim(p_nominee_email), v_nominee_user_id, gen_random_uuid());
  END IF;

  IF p_oath_type IN ('squad', 'duo', 'lobby') THEN
    INSERT INTO public.group_members (oath_id, user_id, stake_amount, status, votes_needed, current_day, day_streak, daily_deadline, timezone)
    VALUES (v_oath_id, v_user, p_stake_amount, 'joined', 1, 1, 0, v_daily_deadline, v_tz);

    IF p_oath_type = 'duo' AND p_opponent_id IS NOT NULL THEN
      INSERT INTO public.group_members (oath_id, user_id, stake_amount, status, votes_needed, current_day, day_streak, daily_deadline, timezone)
      VALUES (v_oath_id, p_opponent_id, 0, 'invited', 1, 1, 0, NULL, 'UTC')
      ON CONFLICT (oath_id, user_id) DO NOTHING;
    END IF;

    IF p_oath_type = 'squad' AND p_opponent_ids IS NOT NULL AND array_length(p_opponent_ids, 1) > 0 THEN
      FOREACH v_friend_id IN ARRAY p_opponent_ids LOOP
        IF v_friend_id <> v_user THEN
          INSERT INTO public.group_members (oath_id, user_id, stake_amount, status, votes_needed, current_day, day_streak, daily_deadline, timezone)
          VALUES (v_oath_id, v_friend_id, 0, 'invited', 1, 1, 0, NULL, 'UTC')
          ON CONFLICT (oath_id, user_id) DO NOTHING;
        END IF;
      END LOOP;
    END IF;
  END IF;

  UPDATE public.profiles SET
    oaths_created = coalesce(oaths_created, 0) + 1,
    total_staked = coalesce(total_staked, 0) + v_total_stake,
    updated_at = now()
  WHERE id = v_user;

  IF p_verification_method='nominee' and (v_nominee_user_id is null or v_nominee_user_id=v_user) then
    raise exception 'Choose another registered referee'; end if;
  IF v_nominee_user_id IS NOT NULL THEN
    INSERT INTO public.notifications(user_id,actor_id,oath_id,type,title,message)
    VALUES(v_nominee_user_id,v_user,v_oath_id,'invite_nominee','Referee assignment',left(p_oath_statement,200) || case p_consequence_type::text when 'rematch' then ' • Rematch: whoever misses owes a repeat.' when 'squad_duty' then ' • Squad duty: whoever misses organizes the next session.' when 'public_shame' then ' • Public result on the wall.' else '' end);
  END IF;
  PERFORM oath_internal.fund(v_oath_id,v_user,p_stake_amount);
  INSERT INTO public.notifications(user_id,actor_id,oath_id,type,title,message)
  SELECT user_id,v_user,v_oath_id,case when p_oath_type='duo' then 'invite_duo' else 'invite_squad' end,'Challenge invitation',left(p_oath_statement,200) || case p_consequence_type::text when 'rematch' then ' • Rematch: whoever misses owes a repeat.' when 'squad_duty' then ' • Squad duty: whoever misses organizes the next session.' when 'public_shame' then ' • Public result on the wall.' else '' end
  FROM public.group_members where oath_id=v_oath_id and status='invited';
  RETURN v_oath_id;
END;
$function$;

-- Only funded participants receive the reminder. A refund (including
-- weakest-link teammates) is never treated as a second failure.
create or replace function oath_internal.group_consequence() returns trigger
language plpgsql set search_path=pg_catalog,public,pg_temp as $$
declare mode text; goal text; handle text; duty text;
begin
  select consequence_type::text, oath_statement into mode,goal from public.oaths where id=new.oath_id;
  if mode='social_ransom' then
    insert into public.notifications(user_id,oath_id,type,title,message)
    values(new.user_id,new.oath_id,'system','Confession due','Open My oaths to share.');
    return new;
  end if;
  if mode not in ('rematch','squad_duty','dare') then return new; end if;
  select username into handle from public.profiles where id=new.user_id;
  duty:=case mode when 'dare' then 'owes the dare' when 'rematch' then 'owes a rematch' else 'organizes the next squad session' end;
  insert into public.notifications(user_id,actor_id,oath_id,type,title,message)
  select user_id,new.user_id,new.oath_id,'system',
    case mode when 'dare' then 'Dare due' when 'rematch' then 'Rematch due' else 'Squad duty' end,
    concat('@',handle,' ',duty,' — ',left(goal,160))
  from oath_internal.positions where oath_id=new.oath_id;
  return new;
end $$;
revoke all on function oath_internal.group_consequence() from public,anon,authenticated;

revoke all on function public.create_oath_with_stake from public,anon,authenticated;
grant execute on function public.create_oath_with_stake to authenticated;

-- Only actual losses count. A refunded teammate can have group status 'failed'.
create function public.my_oath_results(target uuid default null) returns jsonb
language sql stable security definer set search_path=pg_catalog,public,pg_temp as $$
 select coalesce(jsonb_agg(r order by r.closed_at desc),'[]') from (
   select o.id,o.oath_statement,o.consequence_type,o.dare_text,p.disposition,p.closed_at,
     (select array_agg(pr.username order by pr.username) from oath_internal.positions other
       join public.profiles pr on pr.id=other.user_id
       where other.oath_id=o.id and other.disposition='failed') as failed_users,
     d.social_ransom_phone,d.social_ransom_message,d.social_ransom_photo is not null as has_photo
   from oath_internal.positions p join public.oaths o on p.oath_id=o.id
   left join public.oath_private_details d on d.oath_id=o.id and o.creator_id=auth.uid()
      and p.disposition='failed' and o.consequence_type::text='social_ransom'
   where p.user_id=auth.uid() and p.disposition is not null and (target is null or p.oath_id=target)
   order by p.closed_at desc limit 50
 ) r
$$;
revoke all on function public.my_oath_results from public,anon;
grant execute on function public.my_oath_results to authenticated;

-- Stop generating receipts for users' own submissions and routine approvals.
create function oath_internal.quiet_receipts() returns trigger language plpgsql
set search_path=pg_catalog,public,pg_temp as $$
begin
 if new.type='system' and (new.title in ('Proof Submitted','Duel Proof Submitted','Squad Proof Submitted','Duo Duel is LIVE!')
    or (new.title='Proof reviewed' and new.message='verified')) then return null; end if;
 return new;
end $$;
revoke all on function oath_internal.quiet_receipts from public,anon,authenticated;
create trigger quiet_receipts before insert on public.notifications
for each row execute function oath_internal.quiet_receipts();

-- One inbox item per oath. Never return proof URLs or message bodies.
create function public.my_oath_inbox() returns jsonb language sql stable security definer
set search_path=pg_catalog,public,pg_temp as $$
 with items as (
   select n.id,n.oath_id,n.created_at,case
    when n.title like '%PENALTY BOX%' then 'Account locked for 7 days'
    when n.title in ('Withdrawal Processed','Withdrawal Refunded','Deposit Confirmed') and n.oath_id is null then n.title
    when n.type in ('invite_duo','invite_squad') and o.status='pending' and m.status='invited' then 'Challenge invitation'
    when n.type='verify_proof' and o.status='active' and pr.status='pending_review'
      and not exists(select from public.votes v where v.proof_id=pr.id and v.voter_id=auth.uid()) then 'Proof needs review'
    when n.title in ('Rematch due','Squad duty','Dare due','Confession due') then n.title
    when n.title='Proof reviewed' and n.message in ('needs_more_proof','rejected') and o.status='active'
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

-- The general squad discovery policy also covers pending squads. Keep these
-- custom terms restricted to invitees without recursing through membership RLS.
create function public.is_dare_player(target uuid) returns boolean
language sql stable security definer set search_path=pg_catalog,public,pg_temp as $$
 select exists(select from public.group_members where oath_id=target and user_id=auth.uid())
$$;
revoke all on function public.is_dare_player from public,anon;
grant execute on function public.is_dare_player to authenticated;
create policy private_dares on public.oaths as restrictive for select to authenticated
using (consequence_type::text is distinct from 'dare' or creator_id=auth.uid() or public.is_dare_player(id));
