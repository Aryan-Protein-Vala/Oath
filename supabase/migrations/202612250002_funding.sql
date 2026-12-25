CREATE OR REPLACE FUNCTION public.create_oath_with_stake(p_oath_statement text, p_deadline timestamp with time zone, p_oath_type oath_type, p_verification_method verification_method, p_consequence_type consequence_type, p_stake_amount numeric DEFAULT 0, p_min_players integer DEFAULT 1, p_max_players integer DEFAULT 1, p_opponent_id uuid DEFAULT NULL::uuid, p_nominee_email text DEFAULT NULL::text, p_social_phone text DEFAULT NULL::text, p_social_msg text DEFAULT NULL::text, p_anti_charity_cause text DEFAULT NULL::text, p_group_mode group_mode DEFAULT NULL::group_mode, p_cadence text DEFAULT 'daily'::text, p_opponent_ids uuid[] DEFAULT NULL::uuid[], p_timezone text DEFAULT NULL::text, p_daily_deadline timestamp with time zone DEFAULT NULL::timestamp with time zone)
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
    cadence, total_days, current_day, current_streak, daily_deadline, timezone
  ) VALUES (
    v_oath_id, v_user, p_oath_statement, p_deadline, p_oath_type, p_verification_method,
    p_consequence_type, p_stake_amount, v_initial_status,
    v_min_players, v_max_players, p_opponent_id, p_group_mode,
    v_cadence, v_total_days, 1, 0, v_daily_deadline, v_tz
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
    INSERT INTO public.oath_private_details (oath_id, social_ransom_phone, social_ransom_message, nominee_email, anti_charity_cause)
    VALUES (v_oath_id, p_social_phone, p_social_msg, p_nominee_email, p_anti_charity_cause);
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
    VALUES(v_nominee_user_id,v_user,v_oath_id,'invite_nominee','Referee assignment',left(p_oath_statement,200));
  END IF;
  PERFORM oath_internal.fund(v_oath_id,v_user,p_stake_amount);
  INSERT INTO public.notifications(user_id,actor_id,oath_id,type,title,message)
  SELECT user_id,v_user,v_oath_id,case when p_oath_type='duo' then 'invite_duo' else 'invite_squad' end,'Challenge invitation',left(p_oath_statement,200)
  FROM public.group_members where oath_id=v_oath_id and status='invited';
  RETURN v_oath_id;
END;
$function$;
CREATE OR REPLACE FUNCTION public.accept_duo_challenge(p_oath_id uuid, p_timezone text DEFAULT NULL::text, p_daily_deadline timestamp with time zone DEFAULT NULL::timestamp with time zone)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'pg_catalog', 'public', 'pg_temp'
AS $function$
DECLARE
  v_user UUID := auth.uid();
  v_oath public.oaths%ROWTYPE;
  v_wallet_id UUID;
  v_stake NUMERIC;
  v_fee NUMERIC;
  v_total NUMERIC;
  v_penalty_box TIMESTAMPTZ;
  v_new_deadline TIMESTAMPTZ;
  v_creator_daily_deadline TIMESTAMPTZ;
  v_opponent_daily_deadline TIMESTAMPTZ;
  v_opp_tz TEXT := coalesce(nullif(trim(p_timezone), ''), 'UTC');
  v_creator_tz TEXT;
BEGIN
  PERFORM oath_internal.guard_account(v_user);
  p_daily_deadline:=null;
  IF NOT EXISTS(select from pg_timezone_names where name=coalesce(nullif(trim(p_timezone),''),'UTC')) THEN raise exception 'Invalid timezone'; END IF;
  IF v_user IS NULL THEN RAISE EXCEPTION 'Authentication required'; END IF;

  SELECT penalty_box_until INTO v_penalty_box FROM public.profiles WHERE id = v_user;
  IF v_penalty_box IS NOT NULL AND v_penalty_box > now() THEN
    RAISE EXCEPTION 'You are locked in The Penalty Box until % UTC for 3 consecutive oath failures. You cannot join challenges.', to_char(v_penalty_box, 'Mon DD, YYYY HH24:MI');
  END IF;

  SELECT * INTO v_oath FROM public.oaths WHERE id = p_oath_id FOR UPDATE;
  IF v_oath.oath_type='duo' and v_oath.opponent_id=v_user and v_oath.status='active' THEN RETURN; END IF;
  IF v_oath.deadline<=now() OR v_oath.id is null OR v_oath.oath_type <> 'duo' OR v_oath.status <> 'pending' THEN
    RAISE EXCEPTION 'Challenge is unavailable';
  END IF;
  IF v_oath.creator_id = v_user THEN
    RAISE EXCEPTION 'You cannot accept your own challenge';
  END IF;
  IF v_oath.opponent_id IS NOT NULL AND v_oath.opponent_id <> v_user THEN
    RAISE EXCEPTION 'Challenge is addressed to another user';
  END IF;

  v_stake := coalesce(v_oath.stake_amount, 0);
  v_fee := round(v_stake * 0.10, 2);
  v_total := v_stake + v_fee;

  IF v_total > 0 THEN
    UPDATE public.wallets
    SET balance = balance - v_total,
        escrow_locked = escrow_locked + v_stake,
        updated_at = now()
    WHERE user_id = v_user AND balance >= v_total
    RETURNING id INTO v_wallet_id;

    IF v_wallet_id IS NULL THEN
      RAISE EXCEPTION 'Insufficient balance. You need $% ($% stake + 10%% fee) to accept this challenge. Please deposit funds first.', v_total, v_stake;
    END IF;

    INSERT INTO public.transactions (wallet_id, oath_id, type, amount, description)
    VALUES (v_wallet_id, p_oath_id, 'escrow_lock', v_stake, 'Duo challenge stake locked in escrow');

    IF v_fee > 0 THEN
      INSERT INTO public.transactions (wallet_id, oath_id, type, amount, description)
      VALUES (v_wallet_id, p_oath_id, 'house_cut', v_fee, '10% Platform Protocol Fee (Duo Challenge)');
    END IF;
  END IF;

  v_creator_tz := coalesce(v_oath.timezone, 'UTC');

  -- Calculate deadlines in each user's local timezone
  IF coalesce(v_oath.cadence, 'daily') = 'daily' THEN
    v_new_deadline := now() + (greatest(1, coalesce(v_oath.total_days, 1)) * interval '1 day');
    v_creator_daily_deadline := public.calculate_next_local_midnight(v_creator_tz, 1);
    IF p_daily_deadline IS NOT NULL AND p_daily_deadline > now() THEN
      v_opponent_daily_deadline := p_daily_deadline;
    ELSE
      v_opponent_daily_deadline := public.calculate_next_local_midnight(v_opp_tz, 1);
    END IF;
  ELSE
    v_new_deadline := now() + greatest(interval '1 day', (v_oath.deadline - v_oath.created_at));
    v_creator_daily_deadline := v_new_deadline;
    v_opponent_daily_deadline := v_new_deadline;
  END IF;

  PERFORM oath_internal.fund(p_oath_id,v_user,v_stake);
  -- Activate oath
  UPDATE public.oaths
  SET opponent_id = v_user,
      status = 'active',
      deadline = v_new_deadline,
      daily_deadline = v_creator_daily_deadline,
      current_day = 1,
      current_streak = 0,
      created_at = now(),
      updated_at = now()
  WHERE id = p_oath_id;

  -- Update opponent's group_members record with opponent's personal local midnight
  INSERT INTO public.group_members (oath_id, user_id, stake_amount, status, votes_needed, current_day, day_streak, daily_deadline, timezone)
  VALUES (p_oath_id, v_user, v_stake, 'joined', 1, 1, 0, v_opponent_daily_deadline, v_opp_tz)
  ON CONFLICT (oath_id, user_id) DO UPDATE
  SET status = 'joined',
      stake_amount = v_stake,
      daily_deadline = v_opponent_daily_deadline,
      timezone = v_opp_tz,
      updated_at = now();

  -- Reset creator group_members record with creator's personal local midnight
  UPDATE public.group_members
  SET current_day = 1,
      day_streak = 0,
      last_verified_at = NULL,
      proof_submitted = FALSE,
      daily_deadline = v_creator_daily_deadline,
      timezone = v_creator_tz,
      updated_at = now()
  WHERE oath_id = p_oath_id AND user_id = v_oath.creator_id;

  UPDATE public.profiles
  SET oaths_joined = coalesce(oaths_joined, 0) + 1,
      total_staked = coalesce(total_staked, 0) + v_stake,
      updated_at = now()
  WHERE id = v_user;

  INSERT INTO public.notifications (user_id, oath_id, type, title, message, status)
  VALUES (
    v_oath.creator_id, p_oath_id, 'system', 'Duo Duel is LIVE!',
    '@' || (SELECT username FROM public.profiles WHERE id = v_user) || ' accepted your challenge. Day 1 starts now in your local timezone!',
    'pending'
  );
END;
$function$;
CREATE OR REPLACE FUNCTION public.join_squad(p_oath_id uuid, p_stake_amount numeric, p_timezone text DEFAULT NULL::text, p_daily_deadline timestamp with time zone DEFAULT NULL::timestamp with time zone)
 RETURNS uuid
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'pg_catalog', 'public', 'pg_temp'
AS $function$
DECLARE
  v_oath public.oaths%ROWTYPE;
  v_user UUID := auth.uid();
  v_member_id UUID;
  v_member_count INT;
  v_min_players INT;
  v_max_players INT;
  v_wallet_id UUID;
  v_join_stake NUMERIC := 0;
  v_join_fee NUMERIC := 0;
  v_total_deduction NUMERIC := 0;
  v_penalty_box TIMESTAMPTZ;
  v_has_pending_invites BOOLEAN;
  v_new_deadline TIMESTAMPTZ;
  v_member_daily_deadline TIMESTAMPTZ;
  v_member_tz TEXT := coalesce(nullif(trim(p_timezone), ''), 'UTC');
  v_m RECORD;
BEGIN
  PERFORM oath_internal.guard_account(v_user);
  p_daily_deadline:=null;
  IF NOT EXISTS(select from pg_timezone_names where name=coalesce(nullif(trim(p_timezone),''),'UTC')) THEN raise exception 'Invalid timezone'; END IF;
  IF v_user IS NULL THEN RAISE EXCEPTION 'Authentication required'; END IF;

  SELECT penalty_box_until INTO v_penalty_box FROM public.profiles WHERE id = v_user;
  IF v_penalty_box IS NOT NULL AND v_penalty_box > now() THEN
    RAISE EXCEPTION 'You are locked in The Penalty Box until % UTC for 3 consecutive oath failures. You cannot join lobbies or squads.', to_char(v_penalty_box, 'Mon DD, YYYY HH24:MI');
  END IF;

  SELECT * INTO v_oath FROM public.oaths WHERE id = p_oath_id FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Oath not found'; END IF;

  IF v_oath.oath_type NOT IN ('squad', 'lobby') THEN
    RAISE EXCEPTION 'This oath is not a squad or lobby';
  END IF;

  IF v_oath.status <> 'pending' AND v_oath.status <> 'active' THEN
    RAISE EXCEPTION 'This group challenge is no longer accepting new members';
  END IF;

  IF v_oath.deadline <= now() THEN
    RAISE EXCEPTION 'Group deadline has passed';
  END IF;

  SELECT id INTO v_member_id from public.group_members where oath_id=p_oath_id and user_id=v_user and status='joined';
  IF FOUND THEN RETURN v_member_id; END IF;
  IF exists(select from public.group_members where oath_id=p_oath_id and user_id=v_user and status<>'invited')
    or (select count(*) from public.group_members where oath_id=p_oath_id and status in ('joined','invited') and user_id<>v_user)>=v_oath.max_players
    or (v_oath.oath_type='squad' and (v_oath.status='active' or
      (exists(select from public.group_members where oath_id=p_oath_id and status='invited')
       and not exists(select from public.group_members where oath_id=p_oath_id and user_id=v_user and status='invited'))))
    or coalesce(p_stake_amount,v_oath.stake_amount)<>v_oath.stake_amount
  THEN raise exception 'Unavailable group or invalid buy-in'; END IF;
  -- Calculate member's personal daily deadline
  IF coalesce(v_oath.cadence, 'daily') = 'daily' THEN
    IF p_daily_deadline IS NOT NULL AND p_daily_deadline > now() THEN
      v_member_daily_deadline := p_daily_deadline;
    ELSE
      v_member_daily_deadline := public.calculate_next_local_midnight(v_member_tz, 1);
    END IF;
  ELSE
    v_member_daily_deadline := v_oath.deadline;
  END IF;

  v_join_stake := coalesce(p_stake_amount, v_oath.stake_amount, 0);
  v_join_fee := round(v_join_stake * 0.10, 2);
  v_total_deduction := v_join_stake + v_join_fee;

  IF v_total_deduction > 0 THEN
    UPDATE public.wallets
    SET balance = balance - v_total_deduction,
        escrow_locked = escrow_locked + v_join_stake,
        updated_at = now()
    WHERE user_id = v_user AND balance >= v_total_deduction
    RETURNING id INTO v_wallet_id;

    IF v_wallet_id IS NULL THEN
      RAISE EXCEPTION 'Insufficient balance to join. You need $% ($% stake + 10%% fee). Please deposit funds first.', v_total_deduction, v_join_stake;
    END IF;

    INSERT INTO public.transactions (wallet_id, oath_id, type, amount, description)
    VALUES (v_wallet_id, p_oath_id, 'escrow_lock', v_join_stake, 'Group challenge buy-in locked in escrow');

    IF v_join_fee > 0 THEN
      INSERT INTO public.transactions (wallet_id, oath_id, type, amount, description)
      VALUES (v_wallet_id, p_oath_id, 'house_cut', v_join_fee, '10% Platform Protocol Fee (Group Join)');
    END IF;
  END IF;

  -- Upsert member record with their personal local midnight and timezone
  INSERT INTO public.group_members (oath_id, user_id, stake_amount, status, votes_needed, current_day, day_streak, daily_deadline, timezone)
  VALUES (p_oath_id, v_user, v_join_stake, 'joined', 1, 1, 0, v_member_daily_deadline, v_member_tz)
  ON CONFLICT (oath_id, user_id) DO UPDATE
  SET status = 'joined',
      stake_amount = v_join_stake,
      daily_deadline = v_member_daily_deadline,
      timezone = v_member_tz,
      updated_at = now()
  RETURNING id INTO v_member_id;

  UPDATE public.profiles
  SET oaths_joined = coalesce(oaths_joined, 0) + 1,
      total_staked = coalesce(total_staked, 0) + v_join_stake,
      updated_at = now()
  WHERE id = v_user;

  -- Check if group should activate
  SELECT count(*) INTO v_member_count FROM public.group_members WHERE oath_id = p_oath_id AND status = 'joined';

  IF v_oath.oath_type = 'squad' THEN
    SELECT EXISTS (SELECT 1 FROM public.group_members WHERE oath_id = p_oath_id AND status = 'invited') INTO v_has_pending_invites;
    IF NOT v_has_pending_invites AND v_member_count >= coalesce(v_oath.min_players, 2) THEN
      IF coalesce(v_oath.cadence, 'daily') = 'daily' THEN
        v_new_deadline := now() + (greatest(1, coalesce(v_oath.total_days, 1)) * interval '1 day');
      ELSE
        v_new_deadline := now() + greatest(interval '1 day', (v_oath.deadline - v_oath.created_at));
      END IF;

      UPDATE public.oaths
      SET status = 'active',
          deadline = v_new_deadline,
          current_day = 1,
          current_streak = 0,
          created_at = now(),
          updated_at = now()
      WHERE id = p_oath_id;
    END IF;

  ELSIF v_oath.oath_type = 'lobby' THEN
    IF v_oath.status = 'pending' AND v_member_count >= coalesce(v_oath.min_players, 2) THEN
      UPDATE public.oaths SET status = 'active', updated_at = now() WHERE id = p_oath_id;
    END IF;
  END IF;

  PERFORM oath_internal.fund(p_oath_id,v_user,v_join_stake);
  IF v_oath.status='pending' and exists(select from public.oaths where id=p_oath_id and status='active') then
    update public.group_members m set daily_deadline=case when v_oath.cadence='daily' then public.calculate_next_local_midnight(m.timezone,1)
      else (select deadline from public.oaths where id=p_oath_id) end where oath_id=p_oath_id;
  END IF;
  RETURN v_member_id;
END;
$function$;
