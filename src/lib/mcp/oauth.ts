import { createHash, randomBytes } from "node:crypto";
import {
  createAdminClient,
  createServerSupabaseClient,
} from "@/lib/supabase/server";

export const issuer = process.env.OATH_MCP_ORIGIN || "https://www.myoath.live";
export const resource = issuer + "/api/mcp";
export const scope = "oath";
export const metadata =
  issuer + "/.well-known/oauth-protected-resource/api/mcp";
export const digest = (s: string) =>
  createHash("sha256").update(s).digest("base64url");
const secret = () => randomBytes(32).toString("base64url");
const redirects = [
  "https://chatgpt.com/connector_platform_oauth_redirect",
  "https://chatgpt.com/connector/oauth/2lzDbLfesd7n",
  "https://claude.ai/api/mcp/auth_callback",
  ...(process.env.OATH_MCP_REDIRECTS || "")
    .split(",")
    .map((s) => s.trim())
    .filter(Boolean),
].filter(
  (uri) =>
    /^https:\/\//.test(uri) ||
    (/^http:\/\/127\.0\.0\.1:/.test(uri) &&
      issuer.startsWith("http://127.0.0.1:")),
);
export const headers = {
  "Cache-Control": "no-store",
  "Referrer-Policy": "no-referrer",
};
export function json(data: unknown, status = 200) {
  return Response.json(data, { status, headers });
}
const clientId = (uri: string) => "oath-" + digest(uri);
export function parameters(q: URLSearchParams) {
  const redirect = q.get("redirect_uri") || "",
    client = q.get("client_id") || "",
    challenge = q.get("code_challenge") || "";
  if (
    !redirects.includes(redirect) ||
    client !== clientId(redirect) ||
    !/^[-_a-zA-Z0-9]{43}$/.test(challenge) ||
    q.get("code_challenge_method") !== "S256" ||
    q.get("response_type") !== "code" ||
    (q.has("resource") && q.get("resource") !== resource) ||
    q.getAll("resource").length > 1 ||
    (q.get("scope") || scope)
      .split(" ")
      .some((s) => ![scope, "offline_access"].includes(s))
  )
    return null;
  return { redirect, client, challenge };
}
export async function account() {
  const auth = await createServerSupabaseClient();
  const {
    data: { user },
  } = await auth.auth.getUser();
  return user;
}
export async function connect(req: Request, action: string) {
  if (new URL(req.url).origin !== issuer)
    return json({ error: "invalid_issuer" }, 400);
  if (Number(req.headers.get("content-length")) > 16384)
    return json({ error: "invalid_request" }, 413);
  if (action === "register") {
    const body = await req.json();
    const uris = body.redirect_uris;
    if (
      !Array.isArray(uris) ||
      uris.length !== 1 ||
      !redirects.includes(uris[0])
    )
      return json({ error: "invalid_redirect_uri" }, 400);
    return json(
      {
        client_id: clientId(uris[0]),
        redirect_uris: uris,
        grant_types: ["authorization_code", "refresh_token"],
        response_types: ["code"],
        token_endpoint_auth_method: "none",
      },
      201,
    );
  }
  if (
    !req.headers
      .get("content-type")
      ?.startsWith("application/x-www-form-urlencoded")
  )
    return json({ error: "invalid_request" }, 400);
  const q = new URLSearchParams(await req.text());
  const db = createAdminClient();
  if (action === "authorize" || action === "disconnect") {
    if (req.headers.get("origin") !== issuer)
      return json({ error: "invalid_origin" }, 403);
    const user = await account();
    if (!user) return json({ error: "login_required" }, 401);
    if (action === "disconnect") {
      const { error } = await db
        .from("mcp_connections")
        .delete()
        .eq("id", q.get("id"))
        .eq("owner_id", user.id);
      if (error) throw error;
      return Response.redirect(issuer + "/connect", 303);
    }
    const params = parameters(q);
    if (!params) return json({ error: "invalid_request" }, 400);
    const dest = new URL(params.redirect);
    if (q.has("state")) dest.searchParams.set("state", q.get("state")!);
    dest.searchParams.set("iss", issuer);
    if (q.get("choice") === "allow") {
      const code = secret();
      const { error } = await db
        .from("mcp_connections")
        .insert({
          owner_id: user.id,
          client_id: params.client,
          redirect_uri: params.redirect,
          challenge: params.challenge,
          code_hash: digest(code),
          resource,
        });
      if (error) throw error;
      dest.searchParams.set("code", code);
    } else dest.searchParams.set("error", "access_denied");
    return new Response(null, {
      status: 303,
      headers: { ...headers, location: dest.toString() },
    });
  }
  if (action === "token") {
    const grant = q.get("grant_type"),
      client = q.get("client_id");
    if (
      !client ||
      (q.has("resource") && q.get("resource") !== resource) ||
      q.getAll("resource").length > 1
    )
      return json({ error: "invalid_target" }, 400);
    const access = secret(),
      refresh = secret(),
      now = new Date().toISOString();
    // Compare and rotate in one UPDATE. A code or refresh token cannot win two exchanges.
    let exchange = db
      .from("mcp_connections")
      .update({
        access_hash: digest(access),
        refresh_hash: digest(refresh),
        code_hash: null,
        expires_at: new Date(Date.now() + 3600000).toISOString(),
      })
      .eq("client_id", client)
      .eq("resource", resource)
      .gt("refresh_until", now);
    if (grant === "authorization_code") {
      const verifier = q.get("code_verifier") || "";
      if (
        !/^[a-zA-Z0-9._~-]{43,128}$/.test(verifier) ||
        !q.get("code") ||
        !redirects.includes(q.get("redirect_uri") || "")
      )
        return json({ error: "invalid_grant" }, 400);
      exchange = exchange
        .eq("code_hash", digest(q.get("code")!))
        .eq("challenge", digest(verifier))
        .eq("redirect_uri", q.get("redirect_uri"))
        .gt("expires_at", now);
    } else if (grant === "refresh_token" && q.get("refresh_token")) {
      exchange = exchange.eq("refresh_hash", digest(q.get("refresh_token")!));
    } else return json({ error: "unsupported_grant_type" }, 400);
    const { data, error } = await exchange.select("id").maybeSingle();
    if (error) throw error;
    if (!data) return json({ error: "invalid_grant" }, 400);
    return json({
      access_token: access,
      refresh_token: refresh,
      expires_in: 3600,
      token_type: "Bearer",
      scope,
    });
  }
  return json({ error: "invalid_request" }, 400);
}
