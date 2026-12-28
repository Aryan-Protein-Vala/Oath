import assert from "node:assert/strict";
import { readdir, readFile } from "node:fs/promises";
import { before, after, test } from "node:test";
import { PGlite } from "@electric-sql/pglite";

let db;
const ids = {
  admin: "26e5d445-0a36-4c77-a8e6-025dfb55af52",
  alice: "11111111-1111-4111-8111-111111111111",
  bob: "22222222-2222-4222-8222-222222222222",
  charlie: "33333333-3333-4333-8333-333333333333",
};

async function asUser(userId, sql, params = []) {
  await db.query("select set_config('request.jwt.claim.sub', $1, false)", [
    userId ?? "",
  ]);
  await db.query("select set_config('request.jwt.claim.role', $1, false)", [
    userId ? "authenticated" : "service_role",
  ]);
  return db.query(sql, params);
}

before(async () => {
  db = new PGlite();
  await db.exec(await readFile("tests/supabase-fixture.sql", "utf8"));

  const migrationsDir = new URL("../supabase/migrations/", import.meta.url);
  const files = (await readdir(migrationsDir))
    .filter((f) => f.endsWith(".sql"))
    .sort();
  for (const file of files) {
    const sql = await readFile(new URL(file, migrationsDir), "utf8");
    await db.exec(sql);
  }

  await db.exec(
    "grant usage on schema auth, storage to authenticated,anon; alter table storage.objects enable row level security; grant select,insert on storage.objects to authenticated; grant select on storage.objects to anon",
  );
  await db.query(
    `INSERT INTO auth.users (id, email, raw_user_meta_data) VALUES ($1, 'admin@oath.app', '{"username":"owner_acc"}'::jsonb)`,
    [ids.admin],
  );
  await db.query(
    `INSERT INTO auth.users (id, email, raw_user_meta_data) VALUES ($1, 'alice@test.com', '{"username":"alice_user"}'::jsonb)`,
    [ids.alice],
  );
  await db.query(
    `INSERT INTO auth.users (id, email, raw_user_meta_data) VALUES ($1, 'bob@test.com', '{"username":"bob_user"}'::jsonb)`,
    [ids.bob],
  );
});

after(async () => {
  await db?.close();
});

test("Hardening 1: add_funds client RPC is removed; only credit_verified_payment credits wallets with strict idempotency", async () => {
  await assert.rejects(
    asUser(ids.alice, "SELECT public.add_funds(500)"),
    /function public\.add_funds.*does not exist/i,
  );

  // Create a server-recorded payment order
  await db.query(
    `
    INSERT INTO public.payment_orders (provider, provider_order_id, user_id, gateway_amount, wallet_amount, currency)
    VALUES ('paypal', 'ORDER_123', $1, 50.00, 50.00, 'USD')
  `,
    [ids.alice],
  );

  // First credit succeeds
  const first = (
    await asUser(
      null,
      `
    SELECT public.credit_verified_payment('paypal', 'ORDER_123', 'CAPTURE_999', $1, 50.00, 'USD') AS res
  `,
      [ids.alice],
    )
  ).rows[0].res;
  assert.equal(first.success, true);
  assert.equal(first.already_credited, false);
  assert.equal(Number(first.wallet_amount), 50);

  // Replay with same payment ID is idempotent and does not double-credit
  const second = (
    await asUser(
      null,
      `
    SELECT public.credit_verified_payment('paypal', 'ORDER_123', 'CAPTURE_999', $1, 50.00, 'USD') AS res
  `,
      [ids.alice],
    )
  ).rows[0].res;
  assert.equal(second.already_credited, true);

  const wallet = (
    await db.query("SELECT balance FROM public.wallets WHERE user_id = $1", [
      ids.alice,
    ])
  ).rows[0];
  assert.equal(Number(wallet.balance), 50);

  // Replay with different payment ID is rejected
  await assert.rejects(
    asUser(
      null,
      `SELECT public.credit_verified_payment('paypal', 'ORDER_123', 'CAPTURE_DIFF', $1, 50.00, 'USD')`,
      [ids.alice],
    ),
    /already credited with a different provider payment/i,
  );
});

test("Hardening 2: Reserved admin usernames cannot be claimed at signup or via update_username, and is_admin() rejects username spoofing", async () => {
  // Attempt to sign up with raw_user_meta_data username = 'admin'
  await db.query(
    `INSERT INTO auth.users (id, email, raw_user_meta_data) VALUES ($1, 'charlie@test.com', '{"username":"admin"}'::jsonb)`,
    [ids.charlie],
  );
  const charlieProfile = (
    await db.query(
      "SELECT username, is_username_custom FROM public.profiles WHERE id = $1",
      [ids.charlie],
    )
  ).rows[0];
  assert.notEqual(charlieProfile.username, "admin");
  assert.equal(charlieProfile.is_username_custom, false);

  // Attempt to update_username to 'admin' or 'reaper_exe'
  const updateAttempt = (
    await asUser(ids.charlie, `SELECT public.update_username('admin') AS res`)
  ).rows[0].res;
  assert.equal(updateAttempt.success, false);
  assert.match(updateAttempt.error, /reserved/i);

  const avail = (
    await asUser(
      ids.charlie,
      `SELECT public.check_username_available('reaper_exe') AS ok`,
    )
  ).rows[0].ok;
  assert.equal(avail, false);

  // Charlie is not admin, immutable admin UUID is admin
  const charlieAdmin = (
    await asUser(ids.charlie, `SELECT public.is_admin() AS ok`)
  ).rows[0].ok;
  assert.equal(charlieAdmin, false);

  const realAdmin = (await asUser(ids.admin, `SELECT public.is_admin() AS ok`))
    .rows[0].ok;
  assert.equal(realAdmin, true);
});

test("Hardening 3: Single-signature settle_oath(UUID, TEXT) and verify_nominee(false) work across full migration chain", async () => {
  // Fund Alice and Bob via verified payment orders
  await db.query(
    `
    INSERT INTO public.payment_orders (provider, provider_order_id, user_id, gateway_amount, wallet_amount, currency)
    VALUES ('paypal', 'ORDER_ALICE_2', $1, 200.00, 200.00, 'USD'),
           ('paypal', 'ORDER_BOB_1', $2, 200.00, 200.00, 'USD')
  `,
    [ids.alice, ids.bob],
  );
  await asUser(
    null,
    `SELECT public.credit_verified_payment('paypal', 'ORDER_ALICE_2', 'CAP_A2', $1, 200.00, 'USD')`,
    [ids.alice],
  );
  await asUser(
    null,
    `SELECT public.credit_verified_payment('paypal', 'ORDER_BOB_1', 'CAP_B1', $1, 200.00, 'USD')`,
    [ids.bob],
  );

  // Ensure only 1 overload of settle_oath exists
  const overloads = (
    await db.query(`
    SELECT count(*)::int AS cnt FROM pg_proc
    WHERE pronamespace = 'public'::regnamespace AND proname = 'settle_oath'
  `)
  ).rows[0].cnt;
  assert.equal(overloads, 1);

  // Alice creates a single-deadline Solo Oath with Bob as nominee
  const soloId = (
    await asUser(
      ids.alice,
      `
    SELECT public.create_oath_with_stake(
      p_oath_statement := 'Read 50 pages',
      p_deadline := now() + interval '2 days',
      p_oath_type := 'solo',
      p_verification_method := 'nominee',
      p_consequence_type := 'fiat',
      p_stake_amount := 40,
      p_nominee_email := '@bob_user',
      p_cadence := 'once',
      p_timezone := 'Asia/Kolkata'
    ) AS id
  `,
    )
  ).rows[0].id;

  await asUser(
    ids.alice,
    `SELECT public.submit_oath_proof($1, 'text', NULL, 'Did not finish')`,
    [soloId],
  );
  const nomRes = (
    await asUser(
      ids.bob,
      `SELECT public.verify_nominee($1, false, 'Incomplete') AS res`,
      [
        (
          await db.query(
            "select verification_token from nominees where oath_id=$1",
            [soloId],
          )
        ).rows[0].verification_token,
      ],
    )
  ).rows[0].res;
  assert.equal(nomRes.status, "failed");

  const aliceProfile = (
    await db.query(
      "SELECT oaths_failed, total_lost FROM public.profiles WHERE id = $1",
      [ids.alice],
    )
  ).rows[0];
  assert.equal(Number(aliceProfile.oaths_failed), 1);
  assert.equal(Number(aliceProfile.total_lost), 40);
});

test("Hardening 4: Forfeit lifecycle cleans up Referee & Partner states across Solo, Weakest Link Duo, and Survival Duo", async () => {
  // 1. Solo Forfeit: Referee's nominee row is marked verified, pending verify_proof notifications are marked read, and referee gets oath_settled notice
  const soloForfeitId = (
    await asUser(
      ids.alice,
      `
    SELECT public.create_oath_with_stake(
      p_oath_statement := 'Solo Forfeit Referee Cleanup Test',
      p_deadline := now() + interval '2 days',
      p_oath_type := 'solo',
      p_verification_method := 'nominee',
      p_consequence_type := 'public_shame',
      p_stake_amount := 0,
      p_nominee_email := '@bob_user',
      p_cadence := 'daily',
      p_timezone := 'Asia/Kolkata'
    ) AS id
  `,
    )
  ).rows[0].id;

  await asUser(
    ids.alice,
    `SELECT public.submit_oath_proof($1, 'text', NULL, 'Submitting proof before forfeiting challenge')`,
    [soloForfeitId],
  );
  await asUser(ids.alice, `SELECT public.forfeit_oath($1, 'Giving up solo')`, [
    soloForfeitId,
  ]);

  const nomRow = (
    await db.query(
      "SELECT verified, verdict FROM public.nominees WHERE oath_id = $1",
      [soloForfeitId],
    )
  ).rows[0];
  assert.equal(nomRow.verified, true);
  assert.equal(nomRow.verdict, "forfeited");

  const bobPendingVerify = (
    await db.query(
      "SELECT count(*)::int AS cnt FROM public.notifications WHERE user_id = $1 AND oath_id = $2 AND type = 'verify_proof' AND status = 'pending'",
      [ids.bob, soloForfeitId],
    )
  ).rows[0].cnt;
  assert.equal(bobPendingVerify, 0);

  const bobSettledNotice = (
    await db.query(
      "SELECT count(*)::int AS cnt FROM public.notifications WHERE user_id = $1 AND oath_id = $2 AND type = 'oath_settled'",
      [ids.bob, soloForfeitId],
    )
  ).rows[0].cnt;
  assert.equal(bobSettledNotice, 1);

  // 2. Weakest Link Duo Forfeit: One partner forfeiting immediately terminates the challenge (status = 'failed') and refunds the innocent partner's stake
  const bobBeforeWL = Number(
    (
      await db.query("SELECT balance FROM public.wallets WHERE user_id = $1", [
        ids.bob,
      ])
    ).rows[0].balance,
  );
  const duoWLId = (
    await asUser(
      ids.alice,
      `
    SELECT public.create_oath_with_stake(
      p_oath_statement := 'Weakest Link Duo Forfeit Test',
      p_deadline := now() + interval '2 days',
      p_oath_type := 'duo',
      p_verification_method := 'peer',
      p_consequence_type := 'fiat',
      p_stake_amount := 20,
      p_opponent_id := $1,
      p_group_mode := 'weakest_link',
      p_cadence := 'daily',
      p_timezone := 'Asia/Kolkata'
    ) AS id
  `,
      [ids.bob],
    )
  ).rows[0].id;

  await asUser(
    ids.bob,
    `SELECT public.accept_duo_challenge($1, 'Asia/Kolkata')`,
    [duoWLId],
  );
  await asUser(
    ids.alice,
    `SELECT public.forfeit_oath($1, 'Alice forfeits weakest link')`,
    [duoWLId],
  );

  const wlOath = (
    await db.query("SELECT status FROM public.oaths WHERE id = $1", [duoWLId])
  ).rows[0];
  assert.equal(wlOath.status, "failed");

  const bobAfterWL = Number(
    (
      await db.query("SELECT balance FROM public.wallets WHERE user_id = $1", [
        ids.bob,
      ])
    ).rows[0].balance,
  );
  // Bob paid 20 stake + 2 fee = 22, and got his 20 stake refunded upon Alice's forfeit
  assert.equal(bobAfterWL, bobBeforeWL - 2);

  // 3. Survival Duo Forfeit: Clear Alice's 3-failure penalty box, then test Surviving partner continuing solo and auto-verifying without nagging the forfeited partner
  await db.query(
    "UPDATE public.profiles SET loss_streak = 0, penalty_box_until = NULL WHERE id = $1",
    [ids.alice],
  );
  const duoSurvId = (
    await asUser(
      ids.alice,
      `
    SELECT public.create_oath_with_stake(
      p_oath_statement := 'Survival Duo Continuation Test',
      p_deadline := now() + interval '1 day',
      p_oath_type := 'duo',
      p_verification_method := 'peer',
      p_consequence_type := 'fiat',
      p_stake_amount := 20,
      p_opponent_id := $1,
      p_group_mode := 'survival',
      p_cadence := 'once',
      p_timezone := 'Asia/Kolkata'
    ) AS id
  `,
      [ids.bob],
    )
  ).rows[0].id;

  await asUser(
    ids.bob,
    `SELECT public.accept_duo_challenge($1, 'Asia/Kolkata')`,
    [duoSurvId],
  );
  await asUser(
    ids.alice,
    `SELECT public.forfeit_oath($1, 'Alice forfeits survival duo')`,
    [duoSurvId],
  );

  // Bob submits proof as the sole surviving member -> auto-verifies and completes the oath!
  await asUser(
    ids.bob,
    `SELECT public.submit_oath_proof($1, 'text', NULL, 'Bob completed the survival challenge solo!')`,
    [duoSurvId],
  );

  const survOath = (
    await db.query("SELECT status FROM public.oaths WHERE id = $1", [duoSurvId])
  ).rows[0];
  assert.equal(survOath.status, "completed");

  const aliceNagCount = (
    await db.query(
      "SELECT count(*)::int AS cnt FROM public.notifications WHERE user_id = $1 AND oath_id = $2 AND type = 'verify_proof' AND status = 'pending'",
      [ids.alice, duoSurvId],
    )
  ).rows[0].cnt;
  assert.equal(aliceNagCount, 0);
});

test("Hardening 5: Proof review, rejection (no premature oath erasure), and re-submission across Solo, Duo, and Squad", async () => {
  // Clear any penalty box
  await db.query(
    "UPDATE public.profiles SET loss_streak = 0, penalty_box_until = NULL WHERE id IN ($1, $2)",
    [ids.alice, ids.bob],
  );

  // 1. Solo Daily Oath with Nominee
  const soloId = (
    await asUser(
      ids.alice,
      `
    SELECT public.create_oath_with_stake(
      p_oath_statement := 'Solo Daily Proof Rejection Test',
      p_deadline := now() + interval '5 days',
      p_oath_type := 'solo',
      p_verification_method := 'nominee',
      p_consequence_type := 'public_shame',
      p_stake_amount := 0,
      p_nominee_email := '@bob_user',
      p_cadence := 'daily',
      p_timezone := 'UTC'
    ) AS id
  `,
    )
  ).rows[0].id;

  const proof1 = (
    await asUser(
      ids.alice,
      `
    SELECT public.submit_oath_proof($1, 'text', NULL, 'Proof attempt 1 (blurry)') AS id
  `,
      [soloId],
    )
  ).rows[0].id;

  // Bob rejects proof 1 with p_fail_oath = false
  const rej1 = (
    await asUser(
      ids.bob,
      `
    SELECT public.reject_proof(p_oath_id := $1, p_proof_id := $2, p_reason := 'Blurry, please resubmit', p_fail_oath := false) AS res
  `,
      [soloId, proof1],
    )
  ).rows[0].res;
  assert.equal(rej1.success, true);
  assert.equal(rej1.status, "rejected");

  const soloAfterRej = (
    await db.query("SELECT status FROM public.oaths WHERE id = $1", [soloId])
  ).rows[0];
  assert.equal(
    soloAfterRej.status,
    "active",
    "Oath MUST remain active after proof rejection!",
  );

  const nomineeAfterRej = (
    await db.query(
      "SELECT verified, verdict FROM public.nominees WHERE oath_id = $1",
      [soloId],
    )
  ).rows[0];
  assert.equal(
    nomineeAfterRej.verified,
    false,
    "Nominee verified must remain false so nominee can review resubmission!",
  );

  // Alice submits proof attempt 2
  const proof2 = (
    await asUser(
      ids.alice,
      `
    SELECT public.submit_oath_proof($1, 'text', NULL, 'Proof attempt 2 (crystal clear)') AS id
  `,
      [soloId],
    )
  ).rows[0].id;

  // Bob approves proof 2 via pass_today_work
  const pass1 = (
    await asUser(
      ids.bob,
      `
    SELECT public.pass_today_work(p_oath_id := $1, p_note := 'Approved attempt 2', p_proof_id := $2) AS res
  `,
      [soloId, proof2],
    )
  ).rows[0].res;
  assert.equal(pass1.success, true);

  const nomineeAfterPass = (
    await db.query(
      "SELECT verified, verdict FROM public.nominees WHERE oath_id = $1",
      [soloId],
    )
  ).rows[0];
  assert.equal(
    nomineeAfterPass.verified,
    false,
    "Nominee verified must be false for non-final day!",
  );

  // Also test nominee verification token route
  await assert.rejects(
    asUser(
      ids.alice,
      "select submit_oath_proof($1,'text',null,'Too early for day two')",
      [soloId],
    ),
  );
  await db.query(
    "update oaths set last_verified_at=now()-interval '1 day' where id=$1",
    [soloId],
  );
  await asUser(
    ids.alice,
    "select submit_oath_proof($1,'text',null,'Day 2 proof')",
    [soloId],
  );
  const nomToken = (
    await db.query("select verification_token from nominees where oath_id=$1", [
      soloId,
    ])
  ).rows[0].verification_token;
  const tokenVerify = (
    await asUser(
      ids.bob,
      "select verify_nominee($1,true,'Token approved') res",
      [nomToken],
    )
  ).rows[0].res;
  await assert.rejects(
    asUser(ids.bob, "select verify_nominee($1,true)", [nomToken]),
  );
  assert.equal(tokenVerify.success, true);
  assert.equal(tokenVerify.current_day, 3);

  // 2. Duo Daily Challenge with Peer Rejection
  const duoId = (
    await asUser(
      ids.alice,
      `
    SELECT public.create_oath_with_stake(
      p_oath_statement := 'Duo Proof Rejection Flow Test',
      p_deadline := now() + interval '3 days',
      p_oath_type := 'duo',
      p_verification_method := 'peer',
      p_consequence_type := 'public_shame',
      p_stake_amount := 0,
      p_opponent_id := $1,
      p_cadence := 'daily',
      p_timezone := 'UTC'
    ) AS id
  `,
      [ids.bob],
    )
  ).rows[0].id;

  await asUser(ids.bob, `SELECT public.accept_duo_challenge($1)`, [duoId]);

  const duoProof1 = (
    await asUser(
      ids.alice,
      `
    SELECT public.submit_oath_proof($1, 'text', NULL, 'Alice gym photo (dark)') AS id
  `,
      [duoId],
    )
  ).rows[0].id;

  // Bob rejects proof 1
  const duoRej = (
    await asUser(
      ids.bob,
      `
    SELECT public.reject_proof(p_oath_id := $1, p_proof_id := $2, p_reason := 'Too dark to verify gym badge', p_fail_oath := false) AS res
  `,
      [duoId, duoProof1],
    )
  ).rows[0].res;
  assert.equal(duoRej.success, true);

  const duoOathAfter = (
    await db.query("SELECT status FROM public.oaths WHERE id = $1", [duoId])
  ).rows[0];
  assert.equal(
    duoOathAfter.status,
    "active",
    "Duo oath MUST remain active on proof rejection!",
  );

  const aliceMember = (
    await db.query(
      "SELECT status, proof_submitted FROM public.group_members WHERE oath_id = $1 AND user_id = $2",
      [duoId, ids.alice],
    )
  ).rows[0];
  assert.equal(aliceMember.status, "joined", "Alice must remain joined!");
  assert.equal(
    aliceMember.proof_submitted,
    false,
    "proof_submitted must be reset so Alice can submit again!",
  );

  // Alice resubmits
  const duoProof2 = (
    await asUser(
      ids.alice,
      `
    SELECT public.submit_oath_proof($1, 'text', NULL, 'Alice gym photo with badge visible') AS id
  `,
      [duoId],
    )
  ).rows[0].id;

  // Bob approves Alice's resubmitted proof
  const duoPass = (
    await asUser(
      ids.bob,
      `
    SELECT public.pass_today_work(p_oath_id := $1, p_note := 'Badge verified and clear', p_proof_id := $2) AS res
  `,
      [duoId, duoProof2],
    )
  ).rows[0].res;
  assert.equal(duoPass.success, true);

  // 3. Squad Quorum Flow
  const squadId = (
    await asUser(
      ids.alice,
      `
    SELECT public.create_oath_with_stake(
      p_oath_statement := 'Squad Quorum Proof Flow Test',
      p_deadline := now() + interval '3 days',
      p_oath_type := 'squad',
      p_verification_method := 'quorum',
      p_consequence_type := 'public_shame',
      p_stake_amount := 0,
      p_min_players := 2,
      p_max_players := 4,
      p_group_mode := 'survival',
      p_cadence := 'daily',
      p_timezone := 'UTC'
    ) AS id
  `,
    )
  ).rows[0].id;

  await asUser(ids.bob, `SELECT public.join_squad($1, 0, 'UTC')`, [squadId]);
  await db.query("UPDATE public.oaths SET status = 'active' WHERE id = $1", [
    squadId,
  ]);

  await asUser(
    ids.alice,
    `
    SELECT public.submit_oath_proof($1, 'text', NULL, 'Alice squad proof') AS id
  `,
    [squadId],
  );

  const aliceSquadMemberId = (
    await db.query(
      "SELECT id FROM public.group_members WHERE oath_id = $1 AND user_id = $2",
      [squadId, ids.alice],
    )
  ).rows[0].id;

  // Bob casts quorum vote approving Alice
  const voteRes = (
    await asUser(
      ids.bob,
      `
    SELECT public.cast_squad_vote(p_oath_id := $1, p_member_id := $2, p_approve := true) AS res
  `,
      [squadId, aliceSquadMemberId],
    )
  ).rows[0].res;
  assert.equal(voteRes.success, true);
  assert.equal(voteRes.verdict, "approved");

  // 4. Test Final Day / Single-Deadline pass_today_work invoking handle_profile_completion
  const singleOathId = (
    await asUser(
      ids.alice,
      `
    SELECT public.create_oath_with_stake(
      p_oath_statement := 'Single Deadline Completion Test',
      p_deadline := now() + interval '1 day',
      p_oath_type := 'solo',
      p_verification_method := 'nominee',
      p_consequence_type := 'public_shame',
      p_stake_amount := 0,
      p_nominee_email := '@bob_user',
      p_cadence := 'once',
      p_timezone := 'UTC'
    ) AS id
  `,
    )
  ).rows[0].id;

  const singleProofId = (
    await asUser(
      ids.alice,
      `
    SELECT public.submit_oath_proof($1, 'text', NULL, 'Finished whole task!') AS id
  `,
      [singleOathId],
    )
  ).rows[0].id;

  // Bob clicks "Pass Today's Work"
  const passRes = (
    await asUser(
      ids.bob,
      `
    SELECT public.pass_today_work(p_oath_id := $1, p_note := 'Passed final work', p_proof_id := $2) AS res
  `,
      [singleOathId, singleProofId],
    )
  ).rows[0].res;
  assert.equal(passRes.success, true);

  const completedOath = (
    await db.query("SELECT status FROM public.oaths WHERE id = $1", [
      singleOathId,
    ])
  ).rows[0];
  assert.equal(completedOath.status, "completed");

  const aliceAfterComp = (
    await db.query(
      "SELECT oaths_completed FROM public.profiles WHERE id = $1",
      [ids.alice],
    )
  ).rows[0];
  assert.ok(
    Number(aliceAfterComp.oaths_completed) >= 1,
    "Alice oaths_completed must be incremented by handle_profile_completion!",
  );
});

const scalar = async (user, sql, args = []) =>
  (await asUser(user, "select (" + "select " + sql + ") as value", args))
    .rows[0]?.value;
const balance = async (user) =>
  Number(await scalar(user, "balance from wallets where user_id=$1", [user]));
const create = (kind, method, extra = "", args = []) =>
  scalar(
    ids.alice,
    `create_oath_with_stake('Regression challenge',now()+interval '2 days','${kind}','${method}','fiat',10,p_cadence:='once'${extra})`,
    args,
  );
const submit = (id) =>
  scalar(
    ids.alice,
    "submit_oath_proof($1,'text',null,'Finished my assignment')",
    [id],
  );
const expire = async (id) => {
  await db.query(
    "update oaths set deadline=now()-interval '1 minute' where id=$1",
    [id],
  );
  await scalar(null, "auto_resolve_expired_oaths()");
};
test("Cancellation only returns funded positions, never an invite", async () => {
  await db.exec(
    "update wallets set balance=500;update profiles set penalty_box_until=null,loss_streak=0",
  );
  const id = await create("duo", "peer", ",p_opponent_id:=$1", [ids.bob]);
  await scalar(ids.alice, "cancel_pending_oath($1)", [id]);
  assert.equal(await balance(ids.bob), 500);
  assert.equal(await balance(ids.alice), 499);
  await assert.rejects(scalar(ids.alice, "cancel_pending_oath($1)", [id]));
});
test("Pending review survives expiry, stale proof and oath-id credentials fail", async () => {
  const id = await create("solo", "nominee", ",p_nominee_email:='@bob_user'");
  const proof = await submit(id);
  await assert.rejects(submit(id));
  await expire(id);
  assert.equal(
    await scalar(null, "status from oaths where id=$1", [id]),
    "active",
  );
  await assert.rejects(scalar(ids.bob, "verify_nominee($1,true)", [id]));
  await assert.rejects(
    scalar(ids.charlie, "pass_today_work($1,null,$2)", [id, proof]),
  );
  await scalar(ids.bob, "pass_today_work($1,null,$2)", [id, proof]);
  await assert.rejects(
    scalar(ids.bob, "pass_today_work($1,null,$2)", [id, proof]),
  );
  assert.equal(
    await scalar(null, "count(*)::int from wall_entries where oath_id=$1", [
      id,
    ]),
    0,
  );
});
test("Joining twice charges once and capacity and price are enforced", async () => {
  const id = await create(
    "lobby",
    "quorum",
    ",p_min_players:=2,p_max_players:=2",
  );
  const before = await balance(ids.bob);
  await assert.rejects(scalar(ids.bob, "join_squad($1,5)", [id]));
  const join = () => scalar(ids.bob, "join_squad($1,10)", [id]);
  assert.equal(await join(), await join());
  assert.equal(await balance(ids.bob), before - 11);
  await assert.rejects(scalar(ids.charlie, "join_squad($1,10)", [id]));
  const proof = await submit(id);
  await assert.rejects(
    scalar(ids.bob, "pass_today_work($1,null,$2)", [id, proof]),
  );
  await scalar(
    ids.bob,
    "cast_squad_vote($1,(select id from group_members where oath_id=$1 and user_id=$2),true)",
    [id, ids.alice],
  );
  const paid = await balance(ids.alice);
  await expire(id);
  assert.equal(await balance(ids.alice), paid);
  assert.equal(
    await scalar(null, "status from oaths where id=$1", [id]),
    "completed",
  );
});
test("Withdrawal terminal states are exclusive and refunds are unique", async () => {
  const before = await balance(ids.bob);
  const withdraw = async () =>
    (await scalar(ids.bob, "withdraw_funds(10,'sandbox')")).transaction_id;
  await assert.rejects(scalar(ids.bob, "withdraw_funds(0.001,'sandbox')"));
  const tx = await withdraw();
  await assert.rejects(scalar(ids.admin, "admin_process_withdrawal($1)", [tx]));
  await scalar(ids.admin, "admin_record_payout($1,'manual-test')", [tx]);
  await assert.rejects(scalar(ids.admin, "admin_reject_withdrawal($1)", [tx]));
  const tx2 = await withdraw();
  await scalar(ids.admin, "admin_reject_withdrawal($1)", [tx2]);
  await assert.rejects(scalar(ids.admin, "admin_reject_withdrawal($1)", [tx2]));
  await assert.rejects(
    scalar(ids.admin, "admin_record_payout($1,'late')", [tx2]),
  );
  assert.equal(await balance(ids.bob), before - 10);
});
test("Pause, block, permissions and private storage are enforced", async () => {
  await scalar(ids.admin, "admin_pause(true,'maintenance')");
  await assert.rejects(scalar(null, "auto_resolve_expired_oaths()"));
  await scalar(ids.admin, "admin_pause(false,'recovered')");
  await scalar(ids.admin, "admin_set_blocked($1,true)", [ids.bob]);
  await assert.rejects(scalar(ids.bob, "withdraw_funds(10,'sandbox')"));
  await scalar(ids.admin, "admin_set_blocked($1,false)", [ids.bob]);
  assert.equal(
    await scalar(null, "public from storage.buckets where id='oath-proofs'"),
    false,
  );
  const id = await create("solo", "nominee", ",p_nominee_email:='@bob_user'");
  const key = id + "/" + ids.alice + "/photo.jpg";
  await db.exec("set role authenticated");
  try {
    await asUser(
      ids.alice,
      "insert into storage.objects(bucket_id,name) values('oath-proofs',$1)",
      [key],
    );
    await scalar(ids.alice, "submit_oath_proof($1,'photo',$2)", [id, key]);
    assert.equal(
      await scalar(ids.charlie, "count(*)::int from storage.objects"),
      0,
    );
    assert.equal(
      await scalar(ids.bob, "count(*)::int from storage.objects"),
      1,
    );
    await assert.rejects(scalar(ids.alice, "auto_resolve_expired_oaths()"));
    await assert.rejects(
      scalar(ids.alice, "settle_oath($1,'completed')", [id]),
    );
    await assert.rejects(asUser(ids.charlie, "update wallets set balance=100"));
    await assert.rejects(
      asUser(
        ids.charlie,
        "insert into notifications(user_id,type) values($1,'system')",
        [ids.alice],
      ),
    );
    await db.exec("reset role;set role anon");
    await assert.rejects(scalar(null, "auto_resolve_ghosted_proofs()"));
    assert.equal(await scalar(null, "count(*)::int from storage.objects"), 0);
  } finally {
    await db.exec("reset role");
  }
});
test("Daily lobby deadlines and abandoned duo invitations release only the correct escrow", async () => {
  await db.exec("update profiles set penalty_box_until=null,loss_streak=0");
  const id = await scalar(
    ids.alice,
    "create_oath_with_stake('Local midnight',now()+interval '3 days','lobby','peer','fiat',10,2,3,p_timezone:='Asia/Kolkata',p_daily_deadline:=now()+interval '1 year')",
  );
  await scalar(ids.bob, "join_squad($1,10)", [id]);
  assert.equal(
    await scalar(null, "verification_method from oaths where id=$1", [id]),
    "quorum",
  );
  assert.equal(
    await scalar(
      null,
      "daily_deadline<now()+interval '25 hours' from oaths where id=$1",
      [id],
    ),
    true,
  );
  await db.query(
    "update group_members set daily_deadline=now()-interval '1 hour' where oath_id=$1 and user_id=$2",
    [id, ids.bob],
  );
  await scalar(null, "auto_resolve_expired_oaths()");
  assert.equal(
    await scalar(
      null,
      "status from group_members where oath_id=$1 and user_id=$2",
      [id, ids.bob],
    ),
    "failed",
  );
  assert.equal(
    await scalar(null, "status from oaths where id=$1", [id]),
    "active",
  );
  const before = await balance(ids.alice);
  const invite = await create("duo", "peer", ",p_opponent_id:=$1", [ids.bob]);
  await expire(invite);
  assert.equal(await balance(ids.alice), before - 1);
  assert.equal(
    await scalar(null, "status from oaths where id=$1", [invite]),
    "cancelled",
  );
});
test("Completed duo reviewers can finish a pending peer review without another payout", async () => {
  const id = await create("duo", "peer", ",p_opponent_id:=$1", [ids.bob]);
  await scalar(ids.bob, "accept_duo_challenge($1)", [id]);
  const first = await submit(id);
  const second = await scalar(
    ids.bob,
    "submit_oath_proof($1,'text',null,'Second participant evidence')",
    [id],
  );
  await scalar(ids.bob, "pass_today_work($1,null,$2)", [id, first]);
  const paid = await balance(ids.alice);
  await assert.rejects(
    scalar(ids.bob, "pass_today_work($1,null,$2)", [id, first]),
  );
  await scalar(ids.alice, "pass_today_work($1,null,$2)", [id, second]);
  assert.equal(await balance(ids.alice), paid);
  assert.equal(
    await scalar(null, "status from oaths where id=$1", [id]),
    "completed",
  );
});
test("Ghosted reviews and duplicate sweeps never seize unrelated escrow", async () => {
  const id = await create("solo", "nominee", ",p_nominee_email:='@bob_user'");
  const proof = await submit(id);
  const before = Number(
    await scalar(ids.alice, "escrow_locked from wallets where user_id=$1", [
      ids.alice,
    ]),
  );
  await db.query(
    "update proofs set review_deadline=now()-interval '1 minute' where id=$1",
    [proof],
  );
  await scalar(null, "auto_resolve_ghosted_proofs()");
  assert.equal(await scalar(null, "auto_resolve_ghosted_proofs()"), 0);
  assert.equal(
    Number(
      await scalar(ids.alice, "escrow_locked from wallets where user_id=$1", [
        ids.alice,
      ]),
    ),
    before - 10,
  );
});
test("Reversal events deduplicate and prevent pending credit", async () => {
  await db.query(
    "insert into payment_orders(provider,provider_order_id,user_id,gateway_amount,wallet_amount,currency) values('paypal','cancel-test',$1,10,10,'USD')",
    [ids.charlie],
  );
  for (let i = 0; i < 2; i++)
    await scalar(
      null,
      "payment_event('paypal','evt','cancel-test','reversal')",
    );
  assert.equal(
    await scalar(
      null,
      "count(*)::int from oath_internal.payment_events where event_id='evt'",
    ),
    1,
  );
  await assert.rejects(
    scalar(
      null,
      "credit_verified_payment('paypal','cancel-test','capture',$1,10,'USD')",
      [ids.charlie],
    ),
  );
});

test("Private group consequences are mode-specific and never charge a stake", async () => {
  await db.exec("update profiles set penalty_box_until=null, is_blocked=false");
  const duo = (consequence, stake=0) => scalar(ids.alice,
    "create_oath_with_stake('Repeat 5K', now()+interval '1 day','duo','peer',$1,$2,p_opponent_id:=$3)",
    [consequence,stake,ids.bob]);
  const squad = (size, consequence="squad_duty") => scalar(ids.alice,
    "create_oath_with_stake('Lift',now()+interval '1 day','squad','quorum',$1,0,3,$2,p_opponent_ids:=array[$3,$4]::uuid[])",
    [consequence,size,ids.bob,ids.charlie]);
  await assert.rejects(duo("squad_duty"),/Invalid consequence/);
  await assert.rejects(duo("rematch",10),/Invalid consequence/);
  await assert.rejects(squad(3,"rematch"),/Invalid consequence/);
  for(const size of [2,4,101]) await assert.rejects(squad(size),/Squad size/);
  const before=await balance(ids.alice);
  const id=await duo("rematch");
  await scalar(ids.bob,"accept_duo_challenge($1)",[id]);
  await scalar(ids.alice,"forfeit_oath($1)",[id]);
  assert.equal(await scalar(null,"count(*)::int from notifications where oath_id=$1 and title='Rematch due'",[id]),2);
  const team=await squad(3);
  for(const user of [ids.bob,ids.charlie]) await scalar(user,"join_squad($1,0)",[team]);
  await scalar(ids.alice,"forfeit_oath($1)",[team]);
  assert.equal(await scalar(null,"count(*)::int from notifications where oath_id=$1 and title='Squad duty'",[team]),3);
  assert.equal(await balance(ids.alice),before);
  assert.equal(await scalar(null,"count(*)::int from wall_entries where oath_id in ($1,$2)",[id,team]),0);
});

test("Seven, ten and one hundred players include the organizer and reserve one seat each", async()=>{
 const members=(await db.query(`insert into auth.users(id,email,raw_user_meta_data)
 select gen_random_uuid(),'seat'||i||'@test.com',jsonb_build_object('username','seat_'||i)
 from generate_series(1,99) i returning id`)).rows.map(r=>r.id)
 for(const size of [7,10,100]){
 const id=await scalar(ids.bob,"create_oath_with_stake('Group run',now()+interval '1 day','squad','quorum','squad_duty',0,$1,$1,p_opponent_ids:=$2::uuid[])",[size,'{'+members.slice(0,size-1).join(',')+'}'])
 assert.equal(await scalar(null,"count(*)::int from group_members where oath_id=$1",[id]),size)
 assert.equal(await scalar(null,"min_players=max_players and max_players=$2 from oaths where id=$1",[id,size]),true)
 }
})

test("Dare Pact requires a named group and a free, agreed dare",async()=>{
 await db.exec("update profiles set penalty_box_until=null,is_blocked=false");
 const duo=(dare,stake=0)=>scalar(ids.alice,
 "create_oath_with_stake('Race', now()+interval '1 day','duo','peer','dare',$1,p_opponent_id:=$2,p_dare:=$3)",[stake,ids.bob,dare]);
 await assert.rejects(duo("  "),/Write a dare/);
 await assert.rejects(duo("a".repeat(201)),/Write a dare/);
 await assert.rejects(duo("Sing",1),/Invalid consequence/);
 await assert.rejects(scalar(ids.alice,"create_oath_with_stake('Test',now()+interval '1 day','solo','solo_lonely','dare',p_dare:='Sing')"),/Invalid consequence/);
 const id=await duo("  Sing the weather forecast  ");
 const inbox=async user=>(await scalar(user,"my_oath_inbox()")).filter(n=>n.oath_id===id);
 assert.equal((await inbox(ids.bob))[0].title,"Challenge invitation");
 await scalar(ids.bob,"accept_duo_challenge($1)",[id]);
 assert.deepEqual(await inbox(ids.bob),[]);
 await scalar(ids.bob,"forfeit_oath($1)",[id]);
 assert.equal((await inbox(ids.alice))[0].title,"Dare due");
 assert.equal((await scalar(ids.bob,"my_oath_results($1)",[id]))[0].dare_text,"Sing the weather forecast");
 assert.deepEqual(await scalar(ids.charlie,"my_oath_results($1)",[id]),[]);
 const team=await scalar(ids.alice,"create_oath_with_stake('Squat',now()+interval '1 day','squad','quorum','dare',0,3,3,p_opponent_ids:=array[$1,$2]::uuid[],p_dare:='Sing',p_group_mode:='weakest_link')",[ids.bob,ids.charlie]);
 await db.exec("set role authenticated");
 try{
   assert.equal(await scalar(ids.bob,"dare_text from oaths where id=$1",[team]),"Sing");
   assert.equal(await scalar(null,"count(*)::int from oaths where id=$1",[team]),0);
 }finally{await db.exec("reset role")}
 for(const user of [ids.bob,ids.charlie]) await scalar(user,"join_squad($1,0)",[team]);
 await scalar(ids.charlie,"forfeit_oath($1)",[team]);
 const result=(await scalar(ids.alice,"my_oath_results($1)",[team]))[0];
 assert.equal(result.disposition,"refund");
 assert.equal(result.failed_users.length,1);
});

test("Social Ransom is private to the owner even with a nominee",async()=>{
 await db.exec("update profiles set penalty_box_until=null,is_blocked=false");
 const photo="data:image/jpeg;base64,/9j/2Q==";
 const create=img=>scalar(ids.alice,"create_oath_with_stake('Walk',now()+interval '1 day','solo','nominee','social_ransom',p_nominee_email:='@bob_user',p_social_phone:='1234567890',p_social_msg:='I missed it',p_social_photo:=$1)",[img]);
 await assert.rejects(create('data:image/svg+xml;base64,abc'),/JPEG/);
 await assert.rejects(create(photo+'A'.repeat(800000)),/JPEG/);
 const id=await create(photo);
 await db.exec("set role authenticated");
 try{
 const read=user=>scalar(user,"social_ransom_photo from oath_private_details where oath_id=$1",[id]);
 assert.equal(await read(ids.alice),photo);
 assert.equal(await scalar(ids.bob,"count(*)::int from oath_private_details where oath_id=$1",[id]),0);
 await scalar(ids.alice,"forfeit_oath($1)",[id]);
 assert.equal((await scalar(ids.alice,"my_oath_results($1)",[id]))[0].has_photo,true);
 assert.deepEqual(await scalar(ids.bob,"my_oath_results($1)",[id]),[]);
 assert.match((await scalar(ids.alice,"my_oath_inbox()")).find(n=>n.oath_id===id).title,/Confession due/);
 }finally{await db.exec("reset role")}
});

test("MCP scopes, AI review, recurring windows, group creation and revocation", async () => {
 await db.exec("update profiles set penalty_box_until=null,is_blocked=false");
 const resource="https://oath.test/api/mcp";
 for(const token of ["alice","bob"])await db.query(
 "insert into mcp_connections (owner_id,client_id,redirect_uri,challenge,access_hash,resource) values ($1,'client','callback','challenge',$2,$3)",[ids[token],token,resource]);
 const call=(action,args={},token='alice',aud=resource)=>scalar(null,'oath_mcp($1,$2,$3,$4)',[token,aud,action,JSON.stringify(args)]);
 await assert.rejects(call('clock',{},'alice','wrong'),/Reconnect/);
 await db.exec("set role authenticated");
 try{
  await assert.rejects(call("clock"),/permission denied/);
  await assert.rejects(asUser(ids.alice,"select * from mcp_connections"),/permission denied/);
 }finally{await db.exec("reset role")}
 const now=Date.parse((await call('clock')).server_time);
 const date=min=>new Date(now+min*60000).toISOString();
 const base={confirmed:true,request_id:"test-ai-01",goal:"Show the paper star",mode:"solo",timezone:"Asia/Kolkata",opens_at:date(-2),closes_at:date(45),days:1,consequence:"anti_charity",cause:"Test pledge"};
 await assert.rejects(call("create",{...base,confirmed:false}),/Confirm/);
 await assert.rejects(call("create",{...base,consequence:"fiat"}),/consequence/);
 const {oath_id}=await call("create",base);
 assert.equal((await call("create",base)).oath_id,oath_id);
 await assert.rejects(call("create",{...base,goal:"Different"}),/already used/);
 assert.ok((await call("list")).oaths.some(o=>o.id===oath_id));
 assert.ok(!(await call("list",{},"bob")).oaths.some(o=>o.id===oath_id));
 const proof={oath_id,text:"Folded a five-pointed star"};
 await assert.rejects(call("submit",proof,"bob"));
 const {proof_id}=await call("submit",proof);
 await assert.rejects(scalar(ids.alice,"pass_today_work($1,null,$2)",[oath_id,proof_id]),/Connected judge/);
 const judgement={oath_id,proof_id,decision:"more",reason:"Need to see the actual star"};
 await assert.rejects(call("judge",judgement),/Inspect/);
 assert.equal((await call("evidence",{oath_id})).text,proof.text);
 await call("inspected",{oath_id,proof_id});
 assert.equal((await call("judge",judgement)).status,"needs_more_proof");
 const path=(await call("upload",{oath_id})).prefix+"star.jpg";
 await db.query("insert into storage.objects(bucket_id,name) values('oath-proofs',$1)",[path]);
 const second=await call("submit",{oath_id,photo_path:path});
 assert.equal((await call("evidence",{oath_id})).photo_path,path);
 await call("inspected",{oath_id,proof_id:second.proof_id});
 await assert.rejects(call("judge",judgement),/Inspect/);
 const final={oath_id,proof_id:second.proof_id,decision:"approve",reason:"A paper star is visible"};
 await call("judge",final);
 await assert.rejects(call("judge",final));
 assert.equal((await call("history")).find(o=>o.id===oath_id).disposition,"completed");
 const future=await call("create",{...base,request_id:"test-ai-02",opens_at:date(20)});
 await assert.rejects(call("submit",{...proof,oath_id:future.oath_id}),/Outside proof window/);
 await db.query("update oaths set daily_deadline=now()-interval '1 minute',deadline=now()-interval '1 minute' where id=$1",[future.oath_id]);
 await assert.rejects(call("submit",{...proof,oath_id:future.oath_id}),/deadline/);
 const daily=await call("create",{...base,request_id:"test-ai-03",timezone:"UTC",opens_at:new Date(now).toISOString().slice(0,10)+"T00:00:00Z",closes_at:new Date(now).toISOString().slice(0,10)+"T23:59:59.999Z",days:3});
 const d=await call("submit",{...proof,oath_id:daily.oath_id});
 const attempt={oath_id:daily.oath_id,proof_id:d.proof_id};
 await call("inspected",attempt);
 await call("judge",{...final,...attempt});
 const updated=(await call("list")).oaths.find(o=>o.id===daily.oath_id);
 assert.equal(updated.current_day,2);
 assert.equal(Date.parse(updated.daily_deadline)-Date.parse(daily.first_deadline),86400000);
 await assert.rejects(call("submit",{...proof,oath_id:daily.oath_id}));
 const group=await call("create",{...base,request_id:"test-duo",mode:"duo",players:["@bob_user"],consequence:"dare",dare:"Sing the news"});
 assert.ok((await call("list",{},"bob")).oaths.some(o=>o.id===group.oath_id));
 await assert.rejects(call("submit",{...proof,oath_id:group.oath_id}));
 await db.exec("delete from mcp_connections");
 await assert.rejects(call("wallet"),/Reconnect/);
});

test("MCP contract is scoped, immutable and single-use. Mixed evidence, reminders, appeal and completed day",async()=>{
 await db.exec("update profiles set penalty_box_until=null,is_blocked=false");
 const aud="https://oath.test/api/mcp";
 for(const token of ['alice','bob'])await db.query("insert into mcp_connections(owner_id,client_id,redirect_uri,challenge,access_hash,resource) values ($1,'client','callback','challenge',$2,$3)",[ids[token],"contract-"+token,aud]);
 const call=(action,args={},who="alice")=>scalar(null,"oath_mcp($1,$2,$3,$4)",["contract-"+who,aud,action,JSON.stringify(args)]);
 const now=Date.parse((await call('clock')).server_time);
 const date=m=>new Date(now+m*60000).toISOString();
 const base={mode:'solo',goal:"Launch MYLO",criteria:["Working public app"],exclusions:["Waitlist only"],consequence:"anti_charity",cause:"Test cause",frequency:"once",count:1,opens_at:date(-7200),closes_at:date(45),timezone:"UTC",remind:true};
 const draft=await call('draft',base);
 assert.equal(draft.terms.schedule.required_submissions,1);
 const confirm={draft_id:draft.draft_id,confirmed:true};
 await assert.rejects(call("confirm",confirm,"bob"));
 await assert.rejects(call("confirm",{...confirm,confirmed:false}));
 const {oath_id}=await call("confirm",{...confirm,criteria:["Waitlist"]});
 assert.equal((await call("confirm",confirm)).oath_id,oath_id);
 assert.deepEqual((await call("get",{oath_id})).criteria,base.criteria);
 await assert.rejects(call('get',{oath_id},'bob'));
 await assert.rejects(call('cancel',{oath_id,confirmed:true}));
 assert.equal(await scalar(ids.bob,"my_oath_contract($1)",[oath_id]),null);
 assert.equal((await scalar(ids.alice,"my_oath_contract($1)",[oath_id])).frequency,'once');
 await scalar(null,'oath_reminders()');
 assert.equal(await scalar(null,'oath_reminders()'),0);
 const inbox=()=>scalar(ids.alice,"my_oath_inbox()");
 assert.ok((await inbox()).some(i=>i.oath_id===oath_id));
 const {prefix}=await call('upload',{oath_id});
 const paths=[prefix+"one.jpg",prefix+"two.jpg"];
 for(const path of paths)await db.query("insert into storage.objects(bucket_id,name) values('oath-proofs',$1)",[path]);
 const bundle={oath_id,paths,text:'Public launch',links:['https://example.org'],pdf:Buffer.from('%PDF-1.5\n%%EOF').toString('base64'),hashes:['one','two']};
 await assert.rejects(call('submit',{...bundle,paths:[paths[0],'wrong']}),/attachment/);
 const {proof_id}=await call('submit',bundle);
 assert.ok(!(await inbox()).some(i=>i.oath_id===oath_id));
 const evidence=await call("evidence",{oath_id});
 for(const key of ['paths','text','links','pdf'])assert.deepEqual(evidence[key],bundle[key]);
 const attempt={oath_id,proof_id};
 await call('inspected',attempt);
 const check={criterion:base.criteria[0],result:'met',reason:'Working sign-in and application visible'};
 const verdict={...attempt,decision:'approve',reason:'Working public sign-in',findings:[check],exclusions_clear:true};
 await assert.rejects(call('judge',{...verdict,findings:[]}),/criterion/);
 await assert.rejects(call('judge',{...verdict,exclusions_clear:false}),/exclusion/);
 await assert.rejects(call('judge',{...verdict,findings:[{...check,criterion:'Waitlist only'}]}),/criteria/);
 await assert.rejects(call('judge',{...verdict,findings:[{...check,result:'missing'}]}),/criteria/);
 const more=await call('judge',{...verdict,decision:'more',findings:[{...check,result:'uncertain'}]});
 assert.equal(more.current_day,1);
 await call('appeal',{...attempt,reason:'Inspect second photo please'});
 await assert.rejects(call("judge",verdict),/Inspect/);
 await call('inspected',attempt);
 const result=await call("judge",verdict);
 assert.equal(result.current_day,1);assert.equal(result.oath_status,'completed');assert.equal(result.next_window,null);
 assert.equal((await call("get",{oath_id})).findings[0].result,'met');
 const report=await call('report');
 const demo=(operation,args={})=>call('demo',{operation,...args});
 const {demo_id}=await demo('start');
 const sample=await demo('submit',{demo_id,text:'Practice only'});
 const review={demo_id,proof_id:sample.proof_id,decision:'approve',reason:'Demo ok'};
 await assert.rejects(demo('judge',review));
 await demo('inspect',{demo_id});await demo('judge',review);
 await demo('reset',{demo_id});await assert.rejects(demo('status',{demo_id}));
 assert.deepEqual(await call("report"),report);
 const plan={...base,frequency:'custom',count:2,windows:[{opens_at:date(-1),closes_at:date(1)},{opens_at:date(60),closes_at:date(90),milestone:'Publish release'}]};
 await assert.rejects(call('draft',{...plan,windows:plan.windows.slice().reverse()}));
 const activate=async args=>call("confirm",{draft_id:(await call("draft",args)).draft_id,confirmed:true});
 const duo={...base,mode:'duo',consequence:'rematch',remind:false,players:['@bob_user']};
 await assert.rejects(call('draft',{...duo,players:['@missing_user']}));
 const invite=await activate(duo);
 assert.equal((await call('get',{oath_id:invite.oath_id},'bob')).mode,'duo');
 assert.equal((await call('cancel',{oath_id:invite.oath_id,confirmed:true})).status,'cancelled');
 const next=await activate(plan);
 const nextProof=await call('submit',{...bundle,paths:[],oath_id:next.oath_id});
 const step={proof_id:nextProof.proof_id,oath_id:next.oath_id};
 await call('inspected',step);
 const progress=await call('judge',{...verdict,...step});
 assert.equal(progress.current_day,2);assert.equal(Date.parse(progress.next_window.opens_at),now+3600000);
 assert.equal((await call('get',step)).criteria[1],'Publish release');
 // Simulate step two opening while the previous proof was verified today.
 const web=(user,evidence)=>scalar(user,'submit_ai_bundle($1,$2)',[step.oath_id,JSON.stringify(evidence)]);
 const browserPath=step.oath_id+'/'+ids.alice+'/browser.png';
 await db.query("insert into storage.objects(bucket_id,name,owner_id) values('oath-proofs',$1,$2)",[browserPath,ids.alice]);
 const body={text:'Working launch',links:bundle.links,paths:[browserPath],pdf:bundle.pdf};
 await assert.rejects(web(ids.alice,body),/Outside proof window/);
 await db.query("update oaths set proof_opens_at=now()-interval '10 seconds' where id=$1",[step.oath_id]);
 await assert.rejects(web(ids.bob,body));
 await assert.rejects(web(ids.alice,{...body,paths:['missing']}));
 await assert.rejects(web(ids.alice,{...body,links:['http://example.org']}));
 await assert.rejects(web(ids.alice,{...body,pdf:'Not a PDF'}));
 const browser=await web(ids.alice,body);
 await assert.rejects(web(ids.alice,body));
 const saved=await call('evidence',{oath_id:step.oath_id});
 assert.deepEqual(saved.paths,body.paths);
 assert.deepEqual(saved.links,body.links);
 assert.equal(saved.pdf,body.pdf);
 await call('inspected',{oath_id:step.oath_id,proof_id:browser.proof_id});
 const final={...verdict,oath_id:step.oath_id,proof_id:browser.proof_id};
 await assert.rejects(call('judge',final),/criterion/);
 assert.equal((await call('judge',{...final,findings:[check,{...check,criterion:'Publish release'}]})).oath_status,'completed');
 const future=await activate({...base,opens_at:date(15),frequency:'weekly',count:2});
 assert.equal((await call("cancel",{oath_id:future.oath_id,confirmed:true})).status,'cancelled');
});
test("Streamable HTTP MCP contract, real JPEG and PDF round trip against local migrations", async () => {
  const { createRequire } = await import("node:module");
  const require = createRequire(import.meta.url);
  const ts = require("typescript");
  const sharp = require("sharp");
  const token = "s".repeat(43);
  const blobs = new Map();
  const client = {
    async rpc(name, { token_hash, audience, action, args }) {
      if (name === "issue_stake_link") return { data:await scalar(null,"issue_stake_link($1,$2,$3)",[token_hash,audience,JSON.stringify(args)]) };
      assert.equal(name, "oath_mcp");
      try {
        return {
          data: await scalar(null, "oath_mcp($1,$2,$3,$4)", [
            token_hash,
            audience,
            action,
            JSON.stringify(args),
          ]),
        };
      } catch (error) {
        return { error };
      }
    },
    storage: {
      from: () => ({
        async upload(path, bytes) {
          await db.query(
            "insert into storage.objects(bucket_id,name) values('oath-proofs',$1)",
            [path],
          );
          blobs.set(path, new Blob([bytes]));
          return {};
        },
        async download(path) {
          return { data: blobs.get(path) };
        },
        async remove(paths) {
          for (const p of paths) blobs.delete(p);
        },
      }),
    },
  };
  // Load the actual route and SDK. Substitute only the Supabase network boundary.
  const load = (id) => {
    if (id === "@/lib/supabase/server")
      return { createAdminClient: () => client };
    if (!id.startsWith("@/")) return require(id);
    const source = require("node:fs").readFileSync(
      "src/" + id.slice(2) + ".ts",
      "utf8",
    );
    const js = ts.transpileModule(source, {
      compilerOptions: {
        target: ts.ScriptTarget.ES2022,
        module: ts.ModuleKind.CommonJS,
        esModuleInterop: true,
      },
    }).outputText;
    const exports = {};
    new Function("require", "exports", js)(load, exports);
    return exports;
  };
  const { digest, resource } = load("@/lib/mcp/oauth");
  const { POST } = load("@/app/api/mcp/route");
  await db.query(
    "insert into mcp_connections(owner_id,client_id,redirect_uri,challenge,access_hash,resource) values ($1,'client','callback','challenge',$2,$3)",
    [ids.alice, digest(token), resource],
  );
  const send = async (method, params = {}) => {
    const res = await POST(
      new Request(resource, {
        method: "POST",
        headers: {
          authorization: "Bearer " + token,
          accept: "application/json, text/event-stream",
          "content-type": "application/json",
        },
        body: JSON.stringify({ id: 1, jsonrpc: "2.0", method, params }),
      }),
    );
    assert.equal(res.status, 200);
    const data = await res.json();
    assert.ok(!data.error, JSON.stringify(data.error));
    return data.result;
  };
  const tools = (await send("tools/list")).tools;
  assert.equal(tools.length, 18);
  const call = async (name, args = {}) => {
    const result = await send("tools/call", { name, arguments: args });
    assert.ok(!result.isError, result.content[0].text);
    return {
      ...JSON.parse(result.content[0].text),
      attachments: result.content.slice(1),
    };
  };
  const terms = {
    goal: "Show a square",
    mode: "solo",
    consequence: "private",
    timezone: "UTC",
    criteria: ["A blue square"],
    schedule: {
      frequency: "once",
      opens_at: new Date(Date.now() - 60000).toISOString(),
      closes_at: new Date(Date.now() + 3600000).toISOString(),
    },
  };
  const proposal={goal:"Run five kilometres",currency:"INR",amount:"500.00",deadline:terms.schedule.closes_at};
  const link=await call("get_financial_oath_link",proposal);
  assert.deepEqual([link.stake_per_person,link.fee_per_person,link.total_per_person],["500.00","50.00","550.00"]);
  assert.ok((await call("get_consequences")).choices.solo.includes("private"));
  const url=new URL(link.review_url);
  assert.match(url.pathname,/^\/connect\/stake\/[a-f0-9-]{36}$/);
  assert.equal(url.search,"");
  const key=url.pathname.split("/").pop();
  const read=who=>scalar(who,"read_stake_link($1)",[key]);
  assert.equal(await read(ids.bob),null);
  assert.equal((await read(ids.alice)).amount,proposal.amount);
  assert.equal((await read(ids.alice)).goal,proposal.goal);
  const checkout=(who,changes={})=>scalar(who,"create_from_stake_link($1,$2)",[key,JSON.stringify({
    p_oath_statement:proposal.goal,p_oath_type:"solo",p_deadline:proposal.deadline,p_stake_amount:1,
    p_consequence_type:"fiat",p_timezone:"UTC",p_nominee_email:"@bob_user",p_cadence:"once",
    p_min_players:1,p_max_players:1,p_verification_method:"nominee",...changes
  })]);
  await assert.rejects(checkout(ids.bob),/expired/);
  await assert.rejects(checkout(ids.alice,{p_verification_method:"ai"}),/human reviewer/);
  assert.ok(await read(ids.alice));
  await db.query("update wallets set balance=100 where user_id=$1",[ids.alice]);
  await assert.rejects(checkout(ids.alice,{p_stake_currency:"INR",p_stake_fx:91,p_stake_amount:500}));
  const paid=await checkout(ids.alice,{p_stake_currency:"INR",p_stake_fx:90,p_stake_amount:500});
  const ledger=await db.query("select type,round(amount*90,2) as inr from transactions where oath_id=$1 order by type::text",[paid]);
  assert.deepEqual(ledger.rows.map(t=>[t.type,Number(t.inr)]),[["escrow_lock",500],["house_cut",50]]);
  for(const name of ["inspect_proof","get_upload_link","cancel_oath"]){
    const out=await send("tools/call",{name,arguments:{oath_id:paid,confirmed:true}});
    assert.ok(out.isError);
  }
  await assert.rejects(checkout(ids.alice),/expired/);
  assert.equal(await read(ids.alice),null);
  assert.equal(Number((await db.query("select round(balance*90,2) as inr from wallets where user_id=$1",[ids.alice])).rows[0].inr),8450);
  await db.query("select oath_internal.finish($1,$2,'completed','QA complete')",[paid,ids.alice]);
  assert.equal(Number((await db.query("select round(balance*90,2) as inr from wallets where user_id=$1",[ids.alice])).rows[0].inr),8950);
  for(const amount of ["-10","0","0.001","1e3","99999999"]){
    const bad=await send("tools/call",{name:"get_financial_oath_link",arguments:{...proposal,amount}});
    assert.ok(bad.isError);
  }
  for(const mode of ["duo","squad"]){
    const group=await call("get_financial_oath_link",{...proposal,mode,currency:"USD",amount:"7.25"});
    const id=new URL(group.review_url).pathname.split("/").pop();
    const saved=await scalar(ids.alice,"read_stake_link($1)",[id]);
    assert.equal(saved.mode,mode);
    assert.equal(saved.currency,"USD");
    await db.query("update oath_internal.stake_links set expires_at=now()-interval '1 minute' where id=$1",[id]);
    assert.equal(await scalar(ids.alice,"read_stake_link($1)",[id]),null);
    await scalar(null,"oath_reminders()");
    assert.equal((await db.query("select id from oath_internal.stake_links where id=$1",[id])).rows.length,0);
  }
  const { draft_id } = await call("draft_oath", terms);
  const { oath_id, oath_url } = await call("confirm_oath", {
    draft_id,
    confirmed: true,
  });
  assert.equal(new URL(oath_url).searchParams.get("oath"), oath_id);
  const photo_base64 = (
    await sharp({
      create: { width: 64, height: 64, channels: 3, background: "blue" },
    })
      .png()
      .toBuffer()
  ).toString("base64");
  const pdf_base64 = Buffer.from("%PDF-1.5\n%%EOF").toString("base64");
  const { proof_id } = await call("submit_proof", {
    oath_id,
    photo_base64,
    pdf_base64,
    text: "A blue square",
    links: ["https://example.org"],
  });
  const inspected = await call("inspect_proof", { oath_id });
  assert.equal(inspected.text, "A blue square");
  assert.equal(inspected.attachments[0].resource.blob, pdf_base64);
  assert.equal(inspected.attachments[1].mimeType, "image/jpeg");
  assert.equal(inspected.links[0], "https://example.org");
  const result = await call("judge_proof", {
    oath_id,
    proof_id,
    decision: "approve",
    reason: "Blue square visible",
    findings: [
      {
        criterion: terms.criteria[0],
        result: "met",
        reason: "Blue square visible",
      },
    ],
  });
  assert.equal(result.oath_status, "completed");
  assert.equal(result.current_day, 1);
  assert.ok(
    (
      await send("tools/call", { name: "get_history", arguments: {} })
    ).content[0].text.includes(oath_url),
  );
  assert.ok(
    (
      await call("get_wallet", { currency: "INR" })
    ).display.INR.available.includes("₹"),
  );
});

test("INR partners fund the same native amount and one fee each; refunds keep only fees", async () => {
  await db.query("update wallets set balance=100 where user_id in ($1,$2)", [ids.alice,ids.bob]);
  await db.query("update profiles set penalty_box_until=null where id in ($1,$2)", [ids.alice,ids.bob]);
  for (const mode of ["duo","lobby"]) {
    const duo = mode === "duo";
    const oid = await scalar(ids.alice, `create_oath_with_stake('Read ten pages',now()+interval '1 day',
      $1,$2,'fiat',500,p_min_players:=2,p_max_players:=2,p_opponent_id:=$3,
      p_stake_currency:='INR',p_stake_fx:=90)`, [mode,duo?"peer":"quorum",duo?ids.bob:null]);
    const join = () => duo
      ? scalar(ids.bob,"accept_duo_challenge($1)",[oid])
      : scalar(ids.bob,"join_squad($1,5.5555555556)",[oid]);
    await join();
    const tx = await db.query("select wallet_id,round(sum(amount)*90,2) as debit,count(*)::int as n from transactions where oath_id=$1 group by wallet_id",[oid]);
    assert.equal(tx.rows.length,2);
    for (const row of tx.rows) {
      assert.equal(row.n,2);
      assert.equal(Number(row.debit),550);
    }
    await db.query("select oath_internal.finish($1,null,'refund','QA refund')",[oid]);
    const refunds = await db.query("select round(amount*90,2) as amount from transactions where oath_id=$1 and type='escrow_release'",[oid]);
    assert.deepEqual(refunds.rows.map(r=>Number(r.amount)),[500,500]);
  }
});

test("A private solo loss has no public result, charge or external consequence", async () => {
  const make = (amount) => scalar(ids.alice,`create_oath_with_stake('Read a page',now()+interval '1 day',
    'solo','nominee','private',$1,p_nominee_email:='@bob_user')`,[amount]);
  await assert.rejects(make(5));
  const oid=await make(0);
  await db.query("select oath_internal.finish($1,$2,'failed','Private miss')",[oid,ids.alice]);
  for (const table of ["wall_entries","transactions"]) {
    assert.equal(await scalar(null,`count(*)::int from ${table} where oath_id=$1`,[oid]),0);
  }
});
