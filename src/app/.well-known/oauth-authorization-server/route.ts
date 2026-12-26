import { issuer, scope } from "@/lib/mcp/oauth";
export function GET() {
  return Response.json(
    {
      issuer,
      authorization_endpoint: issuer + "/connect",
      token_endpoint: issuer + "/api/connect/token",
      registration_endpoint: issuer + "/api/connect/register",
      response_types_supported: ["code"],
      grant_types_supported: ["authorization_code", "refresh_token"],
      code_challenge_methods_supported: ["S256"],
      token_endpoint_auth_methods_supported: ["none"],
      authorization_response_iss_parameter_supported: true,
      scopes_supported: [scope, "offline_access"],
    },
    { headers: { "Access-Control-Allow-Origin": "*" } },
  );
}
