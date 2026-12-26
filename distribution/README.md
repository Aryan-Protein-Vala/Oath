# OATH directory submissions

## Claude Directory

Use the [submission portal](https://claude.ai/directory/manage/new/plugin) and select a remote MCP server. A paid publisher plan is required. Use **OATH** in Productivity and the [brand icon](oath/assets/icon.png).

> Create a free commitment, check when proof is due and review past results. For solo goals, ask Claude to assess a photo or text against the goal. Duo and Squad commitments use human reviewers.

Use https://www.myoath.live/api/mcp with Streamable HTTP, OAuth and dynamic client registration. Users sign into OATH and approve the connection. The assistant can read balances but cannot move money. It can invite players and record solo decisions, including outcomes with public consequences. Use the [privacy policy](https://www.myoath.live/privacy), [terms](https://www.myoath.live/terms), [support form](https://www.myoath.live/contact) and [setup guide](https://www.myoath.live/#mcp).

## ChatGPT

Upload oath.zip in the [publisher portal](https://platform.openai.com/plugins) after developer verification. Rebuild from this directory with:

    (cd oath && zip -X ../oath.zip plugin.json mcp.json assets/icon.png)

The [OpenAI submission guide](https://developers.openai.com/plugins/deploy/submission) requires server-level extensions.com.openai.auth. The generic Agent Plugins 1.0.0 MCP schema rejects this vendor extension. Validate the portable transport separately and keep the extension for the OpenAI upload. Use the actual dashboard challenge for domain verification, connect and scan the server, resolve findings and submit for review. Keep reviewer credentials outside the package and Git.

## Reviewer walkthrough

Use a dedicated synthetic account with no money or personal data. Try “Which of my OATH goals need proof today?” and “Which consequences can I choose for a solo oath?” Empty accounts should show no commitments. The manifest contains five positive and three negative review cases.

For a write test, ask to create a free solo oath to write a two-line poem about rain, starting now and ending in one hour in Asia/Kolkata. Choose a private anti-charity pledge with a sample cause and confirm the details. Submit two lines of original text as proof. Check that the assistant inspects the evidence before recording a decision, then check recent results. No payment should occur. Revoke the connection in Profile → Connected assistants and verify the assistant must reconnect.
