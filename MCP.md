# Connect OATH

The remote Streamable HTTP endpoint is **https://www.myoath.live/api/mcp**. Add it as a custom MCP server in ChatGPT or a remote connector in Claude, with OAuth and dynamic client registration. Sign into OATH, review permissions and allow the connection. Disconnect through Profile → Connected assistants. A custom server connection does not publish a directory listing.

Try asking the assistant to check OATH time and create a free solo oath to show a folded paper crane between 5 and 6 PM in Asia/Kolkata. Confirm the dates and choose a consequence before creating. For recurring goals, provide the first day's opening and closing times and the number of days. Openings are inclusive and closings exclusive. OATH measures submission time. A photograph alone cannot establish when it was taken.

Use `submit_proof` with text or JPEG, PNG or WebP bytes. If the host cannot supply actual attachment bytes, ask for `get_upload_link`, upload through the signed-in page and return to chat. The assistant calls `inspect_proof` and then `judge_proof` on that exact pending attempt. Uploads need review within 24 hours. Rejection or a request for more evidence allows another submission only inside the original window. The assistant does not run continuously.

AI judgments are delegated decisions by the connected account, not independent model attestation. They are restricted to free solo oaths. Existing Duo and Squad rules use human peers or quorum. MCP can create one-deadline group invitations. Payments, financial stakes, automatic social sends and withdrawals are not MCP actions. An assistant can read wallet balances, active goals and recent results. Avoid entering sensitive third-party information in chat.

## Deployment

Apply Supabase migrations in order. Configure NEXT_PUBLIC_SUPABASE_URL, NEXT_PUBLIC_SUPABASE_ANON_KEY and the server-only SUPABASE_SERVICE_ROLE_KEY. OATH_MCP_ORIGIN defaults to https://www.myoath.live. For another deployment set the exact public HTTPS origin without a trailing slash. OATH_MCP_REDIRECTS accepts extra comma-separated exact HTTPS callback URIs for trusted hosts. The default allowlist includes ChatGPT's stable callback and Claude's remote MCP callback. If ChatGPT displays a callback-ID-specific URI, explicitly allow that URI. Other MCP clients require a compatible OAuth public client and callback registration. No wildcard redirects.

Discovery uses /.well-known/oauth-protected-resource/api/mcp and /.well-known/oauth-authorization-server. Authorization codes expire in five minutes, access tokens in one hour and connections after 30 days. Refresh tokens rotate. Only hashes are stored. The client never receives a Supabase session.

## Verification

Run npm test and npm run build. To test a deployed instance, use a dedicated empty test account and set MCP_TEST_ORIGIN, MCP_TEST_EMAIL, MCP_TEST_PASSWORD and both public Supabase variables. Run node scripts/check-mcp.mjs. It creates two private free oaths and completes them using synthetic photos. It exercises both redirect profiles with the official MCP client without following redirects to those providers. This checks the protocol, not the host applications or their model behavior.
