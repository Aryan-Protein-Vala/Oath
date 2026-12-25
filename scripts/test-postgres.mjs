import pg from "pg";
import fs from "node:fs";
import assert from "node:assert/strict";
// Only run against a disposable local cluster. The three fixture roles are cluster-wide.
const host = process.env.OATH_TEST_SOCKET;
if (!host?.startsWith("/") || !process.env.OATH_TEST_PORT)
  throw new Error(
    "Set OATH_TEST_SOCKET and OATH_TEST_PORT to a disposable local PostgreSQL cluster",
  );
const opts = {
  host,
  port: Number(process.env.OATH_TEST_PORT),
  user: "postgres",
  database: "postgres",
};
const client = async () => {
  let c = new pg.Client(opts);
  await c.connect();
  return c;
};
const root = await client();
const db = "oath" + Date.now();
await root.query("create database " + db);
opts.database = db;
const a = await client(),
  b = await client();
let stage = "setup";
try {
  const setup = fs.readFileSync("tests/supabase-fixture.sql", "utf8");
  if (!(await a.query("select from pg_roles where rolname='anon'")).rowCount)
    await a.query(setup);
  else await a.query(setup.replace(/CREATE ROLE \w+;/g, ""));
  for (const file of fs.readdirSync("supabase/migrations").sort()) {
    if (file.startsWith("202612250001")) {
      // A real pending invitation created under the previous release.
      await a.query(
        "insert into auth.users(id) values('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa')",
      );
      await a.query(
        "insert into profiles(id,username) values('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa','existing_user') on conflict do nothing",
      );
      await a.query(
        "update wallets set balance=100;set request.jwt.claim.sub='aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa'",
      );
      await a.query(
        "select create_oath_with_stake('Existing invite',now()+interval '1 day','duo','peer','fiat',10)",
      );
    }
    stage = file;
    await a.query(fs.readFileSync("supabase/migrations/" + file, "utf8"));
  }
  stage = "upgrade";
  await a.query("select cancel_pending_oath(id) from oaths");
  assert.equal(
    (await a.query("select balance from wallets")).rows[0].balance,
    "99.00",
  );
  console.log("Existing pending invite upgrade passed");
  stage = "concurrency";
  const ids = [
    "11111111-1111-4111-8111-111111111111",
    "22222222-2222-4222-8222-222222222222",
    "26e5d445-0a36-4c77-a8e6-025dfb55af52",
  ];
  for (const id of ids)
    await a.query("insert into auth.users(id) values($1)", [id]);
  await a.query(
    "grant usage on schema auth to authenticated;update wallets set balance=100",
  );
  async function role(c, id) {
    await c.query(
      "set role authenticated; set request.jwt.claim.sub='" + id + "'",
    );
  }
  await role(a, ids[0]);
  const oid = (
    await a.query(
      "select create_oath_with_stake('Concurrent lobby',now()+interval '1 day','lobby','peer','fiat',10,2,2) id",
    )
  ).rows[0].id;
  for (const c of [a, b]) await role(c, ids[1]);
  const joins = await Promise.all(
    [a, b].map((c) => c.query("select join_squad($1,10) id", [oid])),
  );
  assert.equal(joins[0].rows[0].id, joins[1].rows[0].id);
  assert.equal(
    (await a.query("select balance from wallets")).rows[0].balance,
    "89.00",
  );
  console.log("Concurrent join passed");
  const tx = (await a.query("select withdraw_funds(10,'test') w")).rows[0].w
    .transaction_id;
  for (const c of [a, b]) await role(c, ids[2]);
  const race = await Promise.allSettled([
    a.query("select admin_record_payout($1,'test')", [tx]),
    b.query("select admin_reject_withdrawal($1)", [tx]),
  ]);
  assert.equal(race.filter((r) => r.status === "fulfilled").length, 1);
  console.log("Concurrent payout/rejection passed");
  await a.query("reset role");
  await b.query("reset role");
  await a.query(
    "insert into payment_orders(provider,provider_order_id,user_id,gateway_amount,wallet_amount,currency) values('paypal','test',$1,10,10,'USD')",
    [ids[1]],
  );
  const credits = await Promise.all(
    [a, b].map((c) =>
      c.query(
        "select credit_verified_payment('paypal','test','capture',$1,10,'USD') w",
        [ids[1]],
      ),
    ),
  );
  assert.equal(credits.filter((r) => r.rows[0].w.already_credited).length, 1);
  console.log("Concurrent payment credit passed");
} catch (e) {
  console.error(stage, e.message, e.where);
  process.exitCode = 1;
} finally {
  await a.end();
  await b.end();
  await root.query("drop database " + db);
  await root.end();
}
