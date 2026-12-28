# Connect OATH

The remote Streamable HTTP endpoint is **https://www.myoath.live/api/mcp**. Add it as a custom MCP server in ChatGPT or a remote connector in Claude, with OAuth and dynamic client registration. Sign into OATH, review permissions and allow the connection. Disconnect through Profile → Connected assistants. A custom server connection does not publish a directory listing.

## Updating to 1.3

If ChatGPT lacks a tool or the private option, open Plugins → Manage → OATH → Refresh tools and start a new chat. If Claude still shows older choices, reconnect OATH. The server includes version and recovery guidance in the clock and consequence responses. The host controls its cached tool schemas.

For a solo oath with no public or financial consequence, select `private`. The outcome counts toward the user’s record and normal loss streak. The chosen verifier can still review evidence.

## Financial proposals

When a user explicitly requests a stake, use `get_financial_oath_link` with the goal, amount per participant as a decimal string, INR or USD, and an ISO deadline with an explicit offset. The default is one deadline and solo mode. Duo, squad and daily proof are optional. Show the returned review link and expiration. Never request payment credentials or represent the proposal as active.

The link contains a random ID. The original linked account can edit the proposal for up to 30 minutes, until the deadline, or until disconnection. OATH collects human reviewers, displays the entered stake, 10% fee and total and requires a separate confirmation. A successful web checkout consumes the link atomically. The assistant cannot activate the proposal, judge a funded oath or initiate payment.

## Free contract workflow

For a practice run, ask the assistant to use only `manage_demo`. It provides a five-minute text challenge with submit, inspect, judge, status and reset operations. Each connection has one practice slot. Starting again replaces it. Practice never writes an oath, wallet entry, result or notification.

1. Call `get_server_time`. Agree on a timezone, measurable criteria, what fails to count, and a consequence. Call `draft_oath`. A draft expires in 30 minutes and belongs to one connection. Review the dates, number of submissions, participants and all terms with the user. The response masks private contact details.
2. After explicit agreement, call `confirm_oath` with the saved draft ID. Retry with that same ID. Changes require a new draft. Consent is conveyed by the client. The older `create_oath` tool remains for compatibility and uses the goal alone.
3. Use `get_oath` for the current window and a direct app link. A five-day deadline with one submission uses `once`. For daily or weekly repetition, supply the first window and count. Use `custom` for ordered, non-overlapping windows with optional milestones. The inclusive opening and exclusive close use server time. A submission timestamp cannot prove capture time. A user can opt into one OATH inbox reminder per solo window in its last hour. The sweep must run during the open window. There is no background chat agent.
4. Use `submit_proof` for any combination of a note, five public HTTPS references, five JPEG/PNG/WebP images and one PDF. Standalone text requires ten characters. The combined arguments limit is 3 MB including base64, with up to 900 KB of PDF bytes. If bytes are unavailable, call `get_upload_link` and return to chat after uploading. Browser images can be up to 10 MB each. OATH does not fetch evidence URLs.
5. Call `inspect_proof` and then `judge_proof` for that exact pending attempt within 24 hours. Report each criterion in order with its result and evidence. Approvals require all criteria met and any exclusions checked. Treat unreadable files, unsupported PDF resources and unverified URLs as inconclusive. A matching image fingerprint across assistant submissions is advisory. Ask for more evidence if uncertain.
6. Resubmit while the window is open, or use `request_review` once per latest returned attempt before both original deadlines. Reinspect before judging. The original decision is retained. This is a reconsideration by a linked assistant. There is no independent adjudicator.
7. Use `cancel_oath` only for your own free pending invitations or before the first solo AI window opens. `get_accountability_report` excludes practice and refunds from completion rates. `get_wallet` accepts INR or USD and defaults to both display amounts for the same ledger.

AI judgments are delegated decisions by the connected account, not independent model attestation. They are restricted to free solo oaths. Existing Duo and Squad rules use human peers or quorum. MCP can create one-deadline group invitations. Payments, financial stakes, automatic social sends and withdrawals are not MCP actions. An assistant can read wallet balances, active goals and recent results. Avoid entering sensitive third-party information in chat.

## Deployment

Apply Supabase migrations in order through `202612280003_native_stakes.sql` before releasing the server and web UI. Earlier clients remain supported. Verify the scheduled sweep for reminders and private data cleanup. Refresh host tool discovery and review the updated permissions before publishing 1.2. The local release does not change an existing directory submission. Configure NEXT_PUBLIC_SUPABASE_URL, NEXT_PUBLIC_SUPABASE_ANON_KEY and the server-only SUPABASE_SERVICE_ROLE_KEY. OATH_MCP_ORIGIN defaults to https://www.myoath.live. For another deployment set the exact public HTTPS origin without a trailing slash. OATH_MCP_REDIRECTS accepts extra comma-separated exact HTTPS callback URIs for trusted hosts. The default allowlist includes ChatGPT's stable callback and Claude's remote MCP callback. If ChatGPT displays a callback-ID-specific URI, explicitly allow that URI. Other MCP clients require a compatible OAuth public client and callback registration. No wildcard redirects.

Discovery uses /.well-known/oauth-protected-resource/api/mcp and /.well-known/oauth-authorization-server. Authorization codes expire in five minutes, access tokens in one hour and connections after 30 days. Refresh tokens rotate. Only hashes are stored. The client never receives a Supabase session.

## Verification

Run npm test and npm run build. To test a deployed instance, use a dedicated empty test account and set MCP_TEST_ORIGIN, MCP_TEST_EMAIL, MCP_TEST_PASSWORD and both public Supabase variables. Run node scripts/check-mcp.mjs. It creates two private free oaths and completes them using synthetic photos. It exercises both redirect profiles with the official MCP client without following redirects to those providers. This checks the protocol, not the host applications or their model behavior.


The fee is 10% per person, rounded half up to a paisa or cent before conversion. The proposal returns the stake, fee and total separately. Existing stakes retain their amounts. The current checkout rate is ₹90 per USD. Keep NEXT_PUBLIC_INR_PER_USD and the server-side checkout rate in sync. A mismatch rejects new INR checkouts. Changing the display region does not change the original quote unless the user edits the amount.
