-- Review a single pending attempt. Always lock oath before proof.
alter table public.nominees add column review_id uuid references public.proofs on delete set null;
update public.nominees set verification_token=gen_random_uuid();
create index proofs_due on public.proofs(review_deadline) where status='pending_review';
create index members_due on public.group_members(daily_deadline) where status='joined';
create index oaths_due on public.oaths(daily_deadline) where status='active';
-- Older duplicate attempts are retained as history.
with ranked as (select id,row_number() over(partition by oath_id,submitted_by order by created_at desc,id) n from public.proofs where status='pending_review')
update public.proofs set status='rejected',review_note='Superseded' where id in (select id from ranked where n>1);
create unique index one_pending_attempt on public.proofs(oath_id,submitted_by) where status='pending_review';
update public.nominees n set review_id=p.id from public.proofs p where p.oath_id=n.oath_id and p.status='pending_review';

create function oath_internal.decide(oid_in uuid,pid uuid,decision text,note text,credential text default null)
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
 if o.verification_method='nominee' then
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
     if o.oath_type='solo' then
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

create or replace function public.pass_today_work(p_oath_id uuid,p_note text default null,p_proof_id uuid default null)
returns jsonb language sql security definer set search_path=pg_catalog,public,pg_temp as $$
 select oath_internal.decide(p_oath_id,coalesce(p_proof_id,
   (select id from public.proofs where oath_id=p_oath_id and status='pending_review')),'approve',p_note)
$$;
create or replace function public.reject_proof(p_oath_id uuid,p_proof_id uuid default null,p_reason text default null,p_fail_oath boolean default false)
returns jsonb language sql security definer set search_path=pg_catalog,public,pg_temp as $$
 select oath_internal.decide(p_oath_id,p_proof_id,case when p_fail_oath then 'fail' else 'reject' end,p_reason)
$$;
create or replace function public.request_more_proof(p_oath_id uuid,p_note text default null,p_proof_id uuid default null)
returns jsonb language sql security definer set search_path=pg_catalog,public,pg_temp as $$
 select oath_internal.decide(p_oath_id,p_proof_id,'more',p_note)
$$;
create or replace function public.cast_squad_vote(p_oath_id uuid,p_member_id uuid,p_approve boolean)
returns jsonb language sql security definer set search_path=pg_catalog,public,pg_temp as $$
 select oath_internal.decide(p_oath_id,p.id,case when p_approve then 'vote_yes' else 'vote_no' end,null)
 from public.proofs p join public.group_members m on m.oath_id=p.oath_id and m.user_id=p.submitted_by
 where p.oath_id=p_oath_id and m.id=p_member_id and p.status='pending_review' and p_approve is not null
$$;
create or replace function public.verify_nominee(p_token text,p_approved boolean,p_note text default null)
returns jsonb language plpgsql security definer set search_path=pg_catalog,public,pg_temp as $$
declare n public.nominees; cadence_in text;
begin
 select * into strict n from public.nominees where verification_token::text=p_token and review_id is not null and not verified and p_approved is not null;
 select cadence into cadence_in from public.oaths where id=n.oath_id;
 return oath_internal.decide(n.oath_id,n.review_id,case when p_approved then 'approve' when cadence_in='daily' then 'reject' else 'fail' end,p_note,p_token);
end $$;
CREATE OR REPLACE FUNCTION public.get_nominee_challenge(p_token text)
 RETURNS TABLE(oath_id uuid, oath_statement text, deadline timestamp with time zone, stake_amount numeric, oath_type oath_type, challenge_status oath_status, creator_username text, proof_type text, proof_url text, proof_text text, proof_created_at timestamp with time zone)
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'pg_catalog', 'public', 'pg_temp'
AS $function$
  SELECT
    o.id,
    o.oath_statement,
    o.deadline,
    o.stake_amount,
    o.oath_type,
    o.status,
    p.username,
    pr.proof_type::text,
    pr.proof_url,
    pr.proof_text,
    pr.created_at
  FROM public.nominees n
  JOIN public.oaths o ON o.id = n.oath_id
  JOIN public.profiles p ON p.id = o.creator_id
  join public.proofs pr on pr.id=n.review_id and pr.status='pending_review' and pr.review_deadline>now()
  where n.verification_token::text=p_token and not n.verified and o.status='active'
  and (auth.uid() is null or n.nominee_user_id=auth.uid())
$function$;
CREATE OR REPLACE FUNCTION public.submit_oath_proof(p_oath_id uuid, p_proof_type text, p_proof_url text DEFAULT NULL::text, p_proof_text text DEFAULT NULL::text)
 RETURNS uuid
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'pg_catalog', 'public', 'pg_temp'
 SET row_security TO 'off'
AS $function$
DECLARE
  v_user UUID := auth.uid();
  v_id UUID;
  v_oath RECORD;
  v_gm RECORD;
  v_peer UUID;
  v_nominee RECORD;
  v_storage_path TEXT;
  v_user_name TEXT;
  v_active_peers INT := 0;
BEGIN
  PERFORM oath_internal.guard_account(v_user);
  IF v_user IS NULL THEN RAISE EXCEPTION 'Not authenticated'; END IF;

  SELECT * INTO v_oath FROM public.oaths WHERE id = p_oath_id FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Oath not found'; END IF;

  IF v_oath.status <> 'active' THEN
    RAISE EXCEPTION 'Cannot submit proof for oath with status %', v_oath.status;
  END IF;

  IF v_oath.oath_type<>'solo' THEN
    SELECT current_day,daily_deadline,timezone,last_verified_at INTO STRICT v_oath.current_day,v_oath.daily_deadline,v_oath.timezone,v_oath.last_verified_at
    FROM public.group_members WHERE oath_id=p_oath_id and user_id=v_user and status='joined';
  END IF;
  IF (v_oath.cadence='daily' AND (v_oath.last_verified_at at time zone v_oath.timezone)::date=(now() at time zone v_oath.timezone)::date)
    OR (case when v_oath.cadence='daily' then v_oath.daily_deadline else v_oath.deadline end)<=now() THEN
    RAISE EXCEPTION 'Cannot submit proof after deadline';
  END IF;

  IF v_oath.oath_type IN ('squad', 'lobby', 'duo') THEN
    IF NOT EXISTS (
      SELECT 1 FROM public.group_members
      WHERE oath_id = p_oath_id AND user_id = v_user AND status = 'joined'
    ) THEN
      RAISE EXCEPTION 'Must be an active participant to submit proof';
    END IF;
  ELSE
    IF v_oath.creator_id <> v_user AND coalesce(v_oath.opponent_id, '00000000-0000-0000-0000-000000000000'::UUID) <> v_user THEN
      RAISE EXCEPTION 'You are not a participant in this oath';
    END IF;
  END IF;

  IF p_proof_type NOT IN ('photo','video','screenshot','link','text') THEN
    RAISE EXCEPTION 'Unsupported proof type';
  END IF;

  IF p_proof_type IN ('photo','video','screenshot') THEN
    IF p_proof_url IS NULL OR trim(p_proof_url) = '' THEN
      RAISE EXCEPTION 'Uploaded proof file is required';
    END IF;

    v_storage_path := regexp_replace(p_proof_url, '^.*/storage/v1/object/(?:public|sign)/(?:oath-proofs|proofs)/', '');
    v_storage_path := regexp_replace(v_storage_path, '^.*/(?:oath-proofs|proofs)/', '');
    v_storage_path := split_part(v_storage_path, '?', 1);

    IF v_storage_path NOT LIKE p_oath_id::text || '/' || v_user::text || '/%' THEN
      RAISE EXCEPTION 'Uploaded proof must use your private oath storage path';
    END IF;

    IF NOT EXISTS (
      SELECT 1 FROM storage.objects
      WHERE bucket_id = 'oath-proofs'
        AND name = v_storage_path
        AND owner_id = v_user::text
    ) THEN
      RAISE EXCEPTION 'Proof object not found in private storage or ownership check failed';
    END IF;
  END IF;

  IF p_proof_type = 'link' AND (p_proof_url IS NULL OR p_proof_url !~ '^https?://[^[:space:]]+$') THEN
    RAISE EXCEPTION 'Proof link must be a valid HTTP(S) URL';
  END IF;

  IF p_proof_type = 'text' AND (coalesce(length(trim(p_proof_text)), 0) < 10 OR length(p_proof_text) > 5000) THEN
    RAISE EXCEPTION 'Proof text must be between 10 and 5000 characters';
  END IF;

  IF p_proof_type in ('photo','video','screenshot') THEN p_proof_url:=v_storage_path;
  ELSIF p_proof_type='text' THEN p_proof_url:=null; END IF;
  INSERT INTO public.proofs (
    oath_id, submitted_by, proof_type, proof_url, proof_text, status, review_deadline, day_number
  ) VALUES (
    p_oath_id, v_user, p_proof_type, p_proof_url, left(p_proof_text, 5000), 'pending_review'::public.proof_status, now() + interval '24 hours', coalesce(v_oath.current_day, 1)
  )
  RETURNING id INTO v_id;

  UPDATE public.group_members
  SET proof_submitted = true
  WHERE oath_id = p_oath_id AND user_id = v_user;

  SELECT coalesce(username, 'User') INTO v_user_name FROM public.profiles WHERE id = v_user;

  IF v_oath.verification_method = 'nominee' THEN
    UPDATE public.notifications SET status='read' WHERE oath_id=p_oath_id AND type='invite_nominee' AND status='pending';
    UPDATE public.nominees SET review_id=v_id, verification_token=gen_random_uuid(),verified=false where oath_id=p_oath_id;
    SELECT * INTO v_nominee FROM public.nominees WHERE oath_id = p_oath_id LIMIT 1;

    IF v_nominee.nominee_user_id IS NOT NULL AND v_nominee.nominee_user_id <> v_user THEN
      INSERT INTO public.notifications (
        user_id, oath_id, proof_id, type, title, message, actor_id, status
      ) VALUES (
        v_nominee.nominee_user_id,
        p_oath_id,
        v_id,
        'verify_proof',
        'Proof Submitted for Verification',
        '@' || v_user_name || ' submitted proof for "' || left(v_oath.oath_statement, 50) || '". You have 24 hours to review.',
        v_user,
        'pending'
      );
    END IF;

    INSERT INTO public.notifications (
      user_id, oath_id, proof_id, type, title, message, actor_id, status
    ) VALUES (
      v_user,
      p_oath_id,
      v_id,
      'system',
      'Proof Submitted',
      'Day ' || coalesce(v_oath.current_day, 1) || ' proof submitted. Awaiting referee review.',
      v_user,
      'pending'
    );

  ELSIF v_oath.verification_method = 'peer' THEN
    SELECT count(*) INTO v_active_peers
    FROM public.group_members
    WHERE oath_id = p_oath_id AND user_id <> v_user AND status IN ('joined','completed');

    IF v_active_peers = 0 THEN
      PERFORM public.pass_today_work(p_oath_id, 'Auto-verified: partner forfeited Survival challenge', v_id);
      RETURN v_id;
    END IF;

    IF v_user = v_oath.creator_id THEN
      v_peer := v_oath.opponent_id;
    ELSE
      v_peer := v_oath.creator_id;
    END IF;

    IF v_peer IS NOT NULL AND v_peer <> v_user THEN
      INSERT INTO public.notifications (
        user_id, oath_id, proof_id, type, title, message, actor_id, status
      ) VALUES (
        v_peer,
        p_oath_id,
        v_id,
        'verify_proof',
        'Duel Proof Submitted',
        '@' || v_user_name || ' submitted duel proof. You have 24 hours to review.',
        v_user,
        'pending'
      );
    END IF;

    INSERT INTO public.notifications (
      user_id, oath_id, proof_id, type, title, message, actor_id, status
    ) VALUES (
      v_user,
      p_oath_id,
      v_id,
      'system',
      'Duel Proof Submitted',
      'Your duel proof has been submitted. Awaiting opponent review.',
      v_user,
      'pending'
    );

  ELSIF v_oath.verification_method = 'quorum' THEN
    SELECT count(*) INTO v_active_peers
    FROM public.group_members
    WHERE oath_id = p_oath_id AND user_id <> v_user AND status IN ('joined','completed');

    IF v_active_peers = 0 THEN
      PERFORM public.pass_today_work(p_oath_id, 'Auto-verified: sole surviving participant in group challenge', v_id);
      RETURN v_id;
    END IF;

    FOR v_gm IN
      SELECT user_id FROM public.group_members
      WHERE oath_id = p_oath_id AND user_id <> v_user AND status IN ('joined','completed')
    LOOP
      INSERT INTO public.notifications (
        user_id, oath_id, proof_id, type, title, message, actor_id, status
      ) VALUES (
        v_gm.user_id,
        p_oath_id,
        v_id,
        'verify_proof',
        'Squad Proof to Vote',
        '@' || v_user_name || ' submitted proof. Cast your vote within 24 hours.',
        v_user,
        'pending'
      );
    END LOOP;

    INSERT INTO public.notifications (
      user_id, oath_id, proof_id, type, title, message, actor_id, status
    ) VALUES (
      v_user,
      p_oath_id,
      v_id,
      'system',
      'Squad Proof Submitted',
      'Your squad proof has been submitted. Awaiting peer votes.',
      v_user,
      'pending'
    );

  ELSIF v_oath.verification_method = 'solo_lonely' THEN
    PERFORM public.pass_today_work(p_oath_id, 'Self-verified daily photo proof', v_id);
  END IF;

  RETURN v_id;
END;
$function$;
