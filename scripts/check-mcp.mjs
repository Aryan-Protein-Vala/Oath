// Runs against a dedicated test account only. This creates and completes a private, free oath.
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StreamableHTTPClientTransport } from "@modelcontextprotocol/sdk/client/streamableHttp.js";
import { createServerClient } from "@supabase/ssr";
import { randomBytes, createHash } from "node:crypto";
import assert from "node:assert/strict";
import sharp from "sharp";

const env = process.env;
if (!env.MCP_TEST_ORIGIN || !env.MCP_TEST_EMAIL || !env.MCP_TEST_PASSWORD)
  throw Error(
    "Set MCP_TEST_ORIGIN, MCP_TEST_EMAIL and MCP_TEST_PASSWORD for a dedicated account.",
  );
const base = env.MCP_TEST_ORIGIN;
const endpoint = base + "/api/mcp";
const jar = new Map();
const auth = createServerClient(
  env.NEXT_PUBLIC_SUPABASE_URL,
  env.NEXT_PUBLIC_SUPABASE_ANON_KEY,
  {
    cookies: {
      getAll: () => Array.from(jar, ([name, value]) => ({ name, value })),
      setAll: (rows) => rows.forEach(({ name, value }) => jar.set(name, value)),
    },
  },
);
const login = await auth.auth.signInWithPassword({
  email: env.MCP_TEST_EMAIL,
  password: env.MCP_TEST_PASSWORD,
});
if (login.error) throw Error("Test login failed");
const cookie = Array.from(jar, ([k, v]) => k + "=" + v).join("; ");
const request = async (url, data, session = false) =>
  fetch(url, {
    method: "POST",
    redirect: "manual",
    body: new URLSearchParams(data),
    headers: session ? { cookie, origin: base } : {},
  });
const discovery = await fetch(endpoint, { method: "POST" });
assert.equal(discovery.status, 401);
assert.ok(
  discovery.headers.get("www-authenticate").includes("resource_metadata"),
);
const resource = await (
  await fetch(base + "/.well-known/oauth-protected-resource/api/mcp")
).json();
assert.equal(resource.resource, endpoint);
const authz = await (
  await fetch(base + "/.well-known/oauth-authorization-server")
).json();
assert.equal(authz.issuer, base);
async function run(redirect_uri) {
  console.log("Testing callback profile", new URL(redirect_uri).hostname);
  const reg = await fetch(authz.registration_endpoint, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({
      redirect_uris: [redirect_uri],
      token_endpoint_auth_method: "none",
    }),
  });
  assert.equal(reg.status, 201, "register " + reg.status);
  const { client_id } = await reg.json();
  const code_verifier = randomBytes(48).toString("base64url");
  const code_challenge = createHash("sha256")
    .update(code_verifier)
    .digest("base64url");
  const params = {
    redirect_uri,
    client_id,
    code_challenge,
    code_challenge_method: "S256",
    response_type: "code",
    state: crypto.randomUUID(),
    scope: "oath",
    resource: endpoint,
  };
  const consent = await fetch(
    authz.authorization_endpoint + "?" + new URLSearchParams(params),
    { headers: { cookie }, redirect: "manual" },
  );
  assert.ok(
    (await consent.text()).includes("Allow access"),
    "Consent not available " + consent.status,
  );
  const deny = await request(
    base + "/api/connect/authorize",
    { ...params, choice: "deny" },
    true,
  );
  assert.equal(deny.status, 303);
  assert.equal(
    new URL(deny.headers.get("location")).searchParams.get("error"),
    "access_denied",
  );
  const linked = await request(
    base + "/api/connect/authorize",
    { ...params, choice: "allow" },
    true,
  );
  assert.equal(linked.status, 303, "link " + linked.status);
  const dest = new URL(linked.headers.get("location"));
  assert.equal(dest.origin + dest.pathname, redirect_uri);
  assert.ok(
    dest.searchParams.get("iss") === base &&
      dest.searchParams.get("state") === params.state,
  );
  const exchange = {
    code: dest.searchParams.get("code"),
    client_id,
    redirect_uri,
    code_verifier,
    grant_type: "authorization_code",
    resource: endpoint,
  };
  const response = await request(authz.token_endpoint, exchange);
  assert.equal(response.status, 200, "exchange " + response.status);
  assert.equal((await request(authz.token_endpoint, exchange)).status, 400);
  const tokens = await response.json();
  const renew = {
    client_id,
    refresh_token: tokens.refresh_token,
    grant_type: "refresh_token",
    resource: endpoint,
  };
  const rotated = await request(authz.token_endpoint, renew);
  assert.equal(rotated.status, 200);
  assert.equal((await request(authz.token_endpoint, renew)).status, 400);
  const { access_token } = await rotated.json();
  const headers = { Authorization: "Bearer " + access_token };
  const mcp = new Client({ name: "oath-integration-test", version: "1" });
  await mcp.connect(
    new StreamableHTTPClientTransport(new URL(endpoint), {
      requestInit: { headers },
    }),
  );
  const tools = await mcp.listTools();
  console.log("OAuth + rotation OK, tools:", tools.tools.length);
  assert.equal(tools.tools.length, 10);
  async function call(name, args = {}) {
    const out = await mcp.callTool({ name, arguments: args });
    if (out.isError)
      throw Error(name + ": " + out.content[0].text.slice(0, 180));
    return JSON.parse(out.content[0].text);
  }
  const time = Date.parse((await call("get_server_time")).server_time);
  await call("get_wallet");
  await call("get_consequences");
  const terms = {
    confirmed: true,
    request_id: crypto.randomUUID(),
    goal: "Show a blue square",
    mode: "solo",
    consequence: "anti_charity",
    cause: "Synthetic integration test only",
    timezone: "Asia/Kolkata",
    days: 1,
    opens_at: new Date(time - 60000).toISOString(),
    closes_at: new Date(time + 86400000).toISOString(),
  };
  const { oath_id } = await call("create_oath", terms);
  assert.equal((await call("create_oath", terms)).oath_id, oath_id);
  assert.ok((await call("get_my_oaths")).oaths.some((o) => o.id === oath_id));
  assert.ok(
    (await call("get_upload_link", { oath_id })).upload_url.endsWith(oath_id),
  );
  const photo_base64 = (
    await sharp({
      create: { width: 64, height: 64, channels: 3, background: "blue" },
    })
      .png()
      .toBuffer()
  ).toString("base64");
  const { proof_id } = await call("submit_proof", { oath_id, photo_base64 });
  const out = await mcp.callTool({
    name: "inspect_proof",
    arguments: { oath_id },
  });
  if (out.isError) throw Error(out.content[0].text);
  assert.equal(out.content[1].type, "image");
  const stats = await sharp(Buffer.from(out.content[1].data, "base64")).stats();
  assert.ok(stats.channels[2].mean > 245 && stats.channels[0].mean < 10);
  await call("judge_proof", {
    oath_id,
    proof_id,
    decision: "approve",
    reason: "The uploaded test image is a blue square.",
  });
  assert.equal(
    (await call("get_history")).find((o) => o.id === oath_id).disposition,
    "completed",
  );
  await mcp.close();
  console.log("Synthetic oath, JPEG evidence, decision and result OK");
  const account = await (
    await fetch(base + "/connect", { headers: { cookie } })
  ).text();
  const connection = account.match(/name="id" value="([\da-f-]{36})"/)?.[1];
  assert.ok(connection, "No connection found");
  assert.equal(
    (await request(base + "/api/connect/disconnect", { id: connection }, true))
      .status,
    303,
  );
  assert.equal(
    (await fetch(endpoint, { method: "POST", headers })).status,
    401,
  );
  console.log("Revocation OK");
}
try {
  for (const redirect of [
    "https://chatgpt.com/connector_platform_oauth_redirect",
    "https://claude.ai/api/mcp/auth_callback",
  ])
    await run(redirect);
} finally {
  await auth.auth.signOut({ scope: "local" });
}
