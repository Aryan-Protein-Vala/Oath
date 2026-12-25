# OATH backend rollout and verification

## Release gates

These are local changes. Test a restored copy before enabling the release. Keep public traffic and scheduled jobs off during migration. Use a backup and a maintenance window because the upgrade changes grants, rotates review tokens and rebuilds open positions. If a migration fails, restore the staging snapshot and inspect the failed invariant before resuming.

- New databases need the Supabase auth and storage schemas and roles. Replay all migration files in filename order with the Supabase migration runner. The alternative psql entry point uses relative includes and does not record Supabase migration history. Use only one installation path.
- On databases already through 202611100002, verify the original baseline tables, wallet creation trigger and RLS are present. Mark 202609280001 as already applied in the migration history of that existing installation only, then apply the five 20261225 migrations in order. Never replay the historical chain against existing funds.
- The upgrade requires one matching lock for each positive open position and an exact match with total wallet escrow. Inspect unmatched payments, stale locks, prior penalties, unpaid refunds, and completed payouts separately. The migration cannot infer which historical discrepancies were legitimate. It recalculates withdrawn totals for wallets with pending requests from completed withdrawals.
- Check legacy objects and signed links, including the old fallback bucket named proofs. Only oath-proofs is managed here. The migration normalizes existing proof URLs for that bucket. It does not move files between buckets or retract information that was already downloaded.
- Configure the variables shown in README. INR_PER_USD is a configured quote recorded on the order. The current UI assumes 90 and shows rounded rupees. Keep the display and server quote aligned. Verify both providers with sandbox credentials before taking payments. Connect each provider to POST /api/payments/webhook with its own verification settings. Test capture, duplicates, refund and dispute events. An unmatched reversal needs operator investigation. A matched reversal creates a review hold on withdrawals, with no automatic debit of the user.
- Schedule GET /api/cron/sweep with CRON_SECRET every five minutes on a suitable scheduler. Monitor non-2xx responses, the oldest pending attempt, pending orders with repeated retries, outstanding review holds and overdue positions. Each call handles up to 100 expired positions, 100 stale reviews and 10 due orders. Increase worker frequency or capacity if the backlog grows.

## Audit cross-reference

| Finding | Backend change | Follow-up or assumption |
|---|---|---|
| 1 | Cancellation refunds funded positions once | Upfront fee stays with the platform |
| 2 | Settlement uses each user's own lock and references a terminal transaction | Individual buy-in, no winner-takes-all pot |
| 3 | Closed positions are excluded from later decisions | Weakest-link losses refund other open participants. Survival keeps other positions open |
| 4 | Oath row locks serialize joins, validate capacity and stake, and prevent double charges | Current lobby peer requests are normalized to quorum |
| 5 | Internal routines and workers have restricted execution. Manual verdicts require an admin | Recheck effective grants on the deployment |
| 6 | Nominees must resolve to another registered user. Token rotates per proof and expires with review | Existing links need replacement |
| 7 | Private storage checks path, ownership and membership | The old upload code still requests public URLs. Replace it with authorized signed reads in the frontend phase |
| 8 | Pending-only withdrawal transitions, unique refunds, payout references and reviewer audit | Use admin_record_payout(transaction_id, reference) after payment. The current dashboard cannot supply this reference |
| 9 | Expiry covers groups, invitations and open review windows | A missed 24-hour review retains the existing timeout penalty rule |
| 10 | Bounded scheduled sweeps with locking and payment retry reporting | Configure monitoring externally |
| 11 | One pending attempt per participant, current-day checks and peer voting | All eligible peers must approve. A completed peer may review a partner |
| 12 | Local calendar deadlines and submission-day progress | The selected final date is inclusive |
| 13 | Wall visibility and insertion require public_shame | Existing forfeit warning still says an excuse will be posted |
| 14 | Capture validation, verified events, idempotent credit and pending-order reconciliation | Reconciliation reads captured payments. It does not initiate new charges |
| 15 | admin_pause(boolean, reason), admin_set_blocked and admin-only settle_oath write audit history | Dashboard pause and dispute buttons still need integration. Test funding RPC removed |
| 16 | Versioned baseline and ordered installation | Validate a production-like upgrade in staging |
| 17 | Exact minor-unit parsing, persisted FX and rejection of sub-cent withdrawals | UI currency rounding still differs from accounting |
| 18 | Server creates review, invitation and proof events. Direct system notifications are restricted | Old client duplicate writes may be denied. Remove those when changing the frontend |
| 19 | Explicit mode and return origin, bounded provider waits, request validation and checkout throttling | A timed-out provider operation can still complete. Reconciliation remains necessary |
| 20 | Full-chain tests use the baseline. Separate PostgreSQL script checks upgrade and real concurrent transactions | Earlier partial-chain tests cover historical behavior only |

## Reproducing checks

Run npm ci, npm test, npx tsc --noEmit and npm run build. The full-chain PGlite tests use disposable auth and storage fixtures and include authenticated and anonymous database-role checks. For the concurrent checks, use a dedicated disposable PostgreSQL cluster with a private Unix socket and a postgres superuser. The script creates cluster roles and creates and drops its own test database.

```sh
OATH_TEST_SOCKET=/path/to/private/socket OATH_TEST_PORT=55112 node scripts/test-postgres.mjs
```

Browser testing used the unchanged Next.js app in the in-app browser with two temporary accounts. A loopback test adapter simulated Supabase sessions and a subset of REST reads and ran RPCs under the authenticated role against PGlite. The browser covered landing, sign-in, over-balance validation, creation, text evidence, refresh, notifications, referee approval, invitation cancellation before confirmation, duo acceptance, forfeit, both walls, profile, region switching and logout. The profile needed a refresh to show updated failure stats. This does not exercise hosted authentication, full PostgREST filtering, realtime, actual media storage, external checkout or a live payout. No real transactions were initiated.
