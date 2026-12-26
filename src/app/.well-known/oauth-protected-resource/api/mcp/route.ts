import { issuer, resource, scope } from "@/lib/mcp/oauth";
export function GET() {
  return Response.json(
    {
      resource,
      resource_name: "OATH",
      authorization_servers: [issuer],
      bearer_methods_supported: ["header"],
      scopes_supported: [scope],
    },
    { headers: { "Access-Control-Allow-Origin": "*" } },
  );
}
