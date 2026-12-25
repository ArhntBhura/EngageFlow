# Database operations

## Manual setup

1. Select a dedicated Neon project and branch. Under **Connect**, copy the [pooled URL](https://neon.com/docs/connect/connect-from-any-app) (hostname includes `-pooler`) into `DATABASE_URL`, then disable pooling and copy the direct URL into `DIRECT_URL`. Preserve TLS settings. Check the branch, database and role. The migration command reads `.env` and shell variables; exported shell variables take precedence.
2. Enable Managed Better Auth on the same branch and configure email/password login. Copy the branch Auth URL into `NEON_AUTH_BASE_URL`. Set `NEON_AUTH_COOKIE_SECRET` to a unique private secret (generate locally with `openssl rand -base64 32`). Set `DATA_MODE=postgres`. Localhost is pre-approved. Add the exact deployed HTTPS origin under [trusted domains](https://neon.com/docs/auth/guides/configure-domains) before production sign-in. Keep credentials server-side.
3. Review `drizzle/0000_silky_domino.sql` and `drizzle/0001_reporting_keys.sql`. Run `pnpm migrate` manually. For schema changes use `pnpm generate`, review SQL and metadata, then migrate a test database first. Do not run migrations during a build.
4. Start `pnpm dev`, register at `/signup` and complete any email verification. The initial membership denial is expected. Use the new Neon Auth user UUID and email from the same branch. Run `pnpm exec tsx scripts/seed.ts "$OWNER_UUID" "$OWNER_EMAIL"` against the intended test database. This creates an owner profile, a workspace with new UUIDs, membership and fictional commerce data. Set those shell variables to the test Auth user's UUID and email. The seed command uses `DATABASE_URL`. Keep real customer information out of this system.
5. Sign in at `/login`. Switch workspaces in Settings. New Auth accounts have no implicit workspace access. Add further test users through an authorized database administration session. Substitute actual test IDs for the placeholders:

```sql
begin;
insert into user_profiles (id, email)
values ('<test-user-uuid>', '<test-email>') on conflict (id) do nothing;
insert into workspace_members (workspace, "user", role)
values ('<workspace-uuid>', '<test-user-uuid>', 'ANALYST');
commit;
```

All application tables have row-level security enabled and no public policies. Direct anonymous and authenticated browser table access is denied. The server connection must be a trusted table owner or appropriately restricted backend database role capable of accessing the rows despite RLS. The application enforces membership in the server layer. Never expose this connection to clients. Avoid adding broad public policies. Review access, backups and retention before using any hosted database.

## Roles

Owners and admins administer settings and operations. Marketers can manage campaigns, templates, segments and fictional preferences. With administrator approval enabled they cannot launch, change execution state, enroll, process jobs or write workflows. Analysts can record insight decisions. Viewers can read workspace information. All members can see the fictional records in their workspace. The cron secret is separate from user authentication.

## Schema and consistency

`src/lib/db/schema.ts` defines 32 tables. UUID foreign keys connect workspace membership, customers, consents, preferences, products, orders and carts, segments, campaigns, variants, recipients, interactions, workflows, enrollments, jobs, experiments, attribution, feedback, insights and audits. Timestamps are UTC instants. Monetary columns use integer minor units.

The repository persists a domain payload in each primary row alongside typed lookup columns. Order and cart items represent one product per fixture record. Preferences, suppression, membership, experiment assignments, outcomes and attribution have relational projections. Write through services to keep payloads and projections consistent. Updating one SQL column in isolation can leave the application view stale.

Campaign/customer uniqueness protects participation. Workspace/job keys protect scheduling. Workflow version and customer uniqueness prevents repeated enrollment. Credit is unique by workspace, order and attribution model. A transaction locks the workspace, checks permissions and revision, writes the batch, then commits audit and reporting records. Rollback is atomic. The simulation adapter has no network side effects.

## Optional local PostgreSQL integration check

Use a disposable loopback PostgreSQL database. The integration test checks for `127.0.0.1` without query parameters and cleans up its test workspace. It requires a migrated database and no Neon Auth credentials. Replace the example database name and port to suit the local installation.

```sh
export DATABASE_URL=postgresql://127.0.0.1:5432/engageflow_test
DIRECT_URL="$DATABASE_URL" pnpm migrate
pnpm exec tsx tests/postgres.ts
```

This exercises the repository directly, including non-member denial, projection writes, workflow consent rechecks and two concurrent processors. Hosted Neon Auth sessions, connection pooling and managed cron need separate verification.
