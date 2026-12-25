# EngageFlow

Reach the right customer, with the right message, at the right time.

EngageFlow is an outbound marketing simulator for commerce teams. Use it to decide who should receive a message, test whether a reminder changes purchase behaviour and compare the resulting contribution with campaign costs. A click can explain how a purchase was attributed. A randomized holdout provides a separate estimate of what the campaign added.

**All customers, messages, purchases and financial results in the demo are fictional.** The application has no live delivery adapter. Use synthetic data only, including in PostgreSQL mode.

## Run locally

Use Node.js 24 LTS, pnpm 10.34.10 and a current browser with IndexedDB. From the repository root:

```sh
pnpm install --frozen-lockfile
# On a new checkout only; preserve any existing local configuration.
cp -n .env.example .env
pnpm dev
```

Open [localhost:3000/demo](http://localhost:3000/demo). No accounts, network services or credentials are needed for the demo. `/` shows an illustrative product tour and a channel/variant preview. `/dashboard` opens the configured workspace. In PostgreSQL mode `/demo` selects the local demo for this tab; signing in returns to account mode.

### Try a complete campaign

1. In **Customers**, inspect order history, RFM, tags and consent. In **Segments**, create an AND group with `Cart value > 3000` and `Abandoned cart date within last 7 days`. Monetary filters use major currency units.
2. In **AI Copilot**, generate the example proposal. Inspect assumptions, exclusions and the cost estimate. Edit the content, control share, observation window and schedule. Save the draft or explicitly approve a simulation on Review.
3. In **Campaigns**, run due jobs until the pending batch is clear. For scheduled work, advance the virtual clock first. Pause, resume or cancel a campaign from its details. Toggle a customer's channel consent before a later batch to see revalidation.
4. In **Experiments**, compare each variant and pooled treatment with the original holdout. Advance through the observation window. In **Analytics**, filter the results or export campaign rows. In **AI Insights**, investigate a finding or start another test.
5. In **Automations**, open a preset, edit nodes, validate and activate. Enroll one matching shopper or a batch. For cart recovery, advance two hours, inspect the branch history and advance another day.
6. **Settings → Reset demo workspace** clears local changes and restores seeded fixtures. Browser profiles and origins are separate. Tabs using the same profile and origin share storage; reload after a revision conflict.

## Stack and architecture

Next.js App Router and React with strict TypeScript. The UI uses Tailwind CSS, shadcn/ui components, Lucide, Motion, React Hook Form, React Flow and Recharts. Shared TypeScript services validate inputs with Zod, apply deterministic policy and calculate financial results. Demo state lives in IndexedDB. In account mode, Route Handlers verify Supabase Auth users and apply commands through Drizzle and PostgreSQL. The optional Groq provider uses the Vercel AI SDK. No persistent worker is required.

- [Architecture and API](docs/ARCHITECTURE.md)
- [Database setup and access](docs/DATABASE.md)
- [Experiments](docs/EXPERIMENTS.md)
- [Metric definitions](docs/METRICS.md)
- [Product requirements](docs/PRD.md)

## Environment

Use [.env.example](.env.example) as the complete reference. Keep secrets in local `.env` or server environment settings. Never put a private key in `NEXT_PUBLIC_*`.

| Configuration                                                                                                       | Use                                                                                                                           |
| ------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------- |
| `DATA_MODE=demo`, `AI_PROVIDER=mock`, `MESSAGING_MODE=simulation`, `SCHEDULER_MODE=manual`                          | Safe defaults. Messaging supports simulation only.                                                                            |
| `SIMULATION_SEED`, `DEFAULT_CURRENCY`, `DEFAULT_TIMEZONE`, `DEFAULT_CONTROL_GROUP_PERCENT`, `DEFAULT_FREQUENCY_CAP` | Initial workspace values. Reset the demo to apply a new seed.                                                                 |
| `NEXT_PUBLIC_APP_URL`, `APP_NAME`                                                                                   | Deployment metadata. Use the actual site URL for authentication redirects.                                                    |
| `DATABASE_URL`, `DIRECT_URL`                                                                                        | Runtime connection and migration connection. Drizzle Kit falls back to `DATABASE_URL` if the direct URL is absent.            |
| `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY`                                                         | Public Supabase project configuration, required for account mode. `SUPABASE_SERVICE_ROLE_KEY` is reserved and can stay blank. |
| `GROQ_API_KEY`, `GROQ_MODEL`, `GROQ_FAST_MODEL`, `AI_MAX_OUTPUT_TOKENS`, `AI_REQUEST_TIMEOUT_MS`, `AI_MAX_RETRIES`  | Optional, server-side. Defaults: 1,024 output tokens, 30 seconds and two retries.                                             |
| `CRON_SECRET`, `JOB_BATCH_SIZE`, `JOB_MAX_ATTEMPTS`                                                                 | Optional protected scheduler. Default cron batch: 50 jobs; maximum three attempts by default.                                 |

### Manual PostgreSQL and Supabase setup

Create your own Supabase project, enable email/password authentication, allow the local and intended production URLs, and create a test owner account. Set `DATA_MODE=postgres`, both Supabase public variables and the server database URLs. Use a dedicated empty database and verify the selected target. The runtime role needs the access described in [DATABASE.md](docs/DATABASE.md).

```sh
# Apply the checked-in SQL manually, outside the application build.
pnpm migrate
# Optional: create a new fictional workspace and grant the test user ownership.
pnpm exec tsx scripts/seed.ts "$OWNER_UUID" "$OWNER_EMAIL"
```

Use the authenticated test user's UUID and email. Each seed run creates a separate workspace. `pnpm generate` is only for producing new migrations after schema edits. Restart Next.js after changing configuration. Sign in at `/login`. Account creation alone does not grant membership.

### Optional Groq setup

In account mode, set `AI_PROVIDER=groq` and supply `GROQ_API_KEY` on the server. Default models are `openai/gpt-oss-120b` for campaign proposals and insights and `openai/gpt-oss-20b` for copy. Model names identify open-weight models served by Groq. No OpenAI subscription is required. Check [model availability](https://console.groq.com/docs/models), [structured output support](https://console.groq.com/docs/structured-outputs) and [free-tier limits](https://console.groq.com/docs/rate-limits) before enabling. Use only anonymous briefs and aggregate metrics. Public demos always use mock AI. A failed call never switches to a paid provider.

### Verification

```sh
pnpm test
pnpm typecheck
pnpm lint
pnpm exec playwright install chromium --only-shell
pnpm e2e
pnpm build
pnpm start
```

Run these sequentially, especially type checking and building: Next regenerates route types during compilation. Playwright starts a local server on port 3210; stop other dev servers for this project first. See [DATABASE.md](docs/DATABASE.md) for the optional loopback integration check.

### Manual Vercel deployment

1. Review the local commits and publish your repository yourself. In Vercel, import that repository, choose Next.js, the repository root and Node.js 24. Use the pnpm lockfile and `pnpm build`.
2. Set the environment for each scope separately. Start with the four safe runtime defaults, `NEXT_PUBLIC_APP_URL` and no secrets. Keep preview environments isolated. Rebuild after changing public variables.
3. If using account mode, configure Supabase, migrations, owner membership and provider variables manually before enabling it. Add the deployed origin to Supabase's redirect allowlist. Keep direct migration credentials off the runtime where possible.
4. Deploy from the Vercel dashboard and verify `/demo`, a draft and an opt-out. No cron schedule is installed. To opt in later, configure `SCHEDULER_MODE=cron`, a private `CRON_SECRET` and a Vercel Cron GET for `/api/cron/process`. Check [plan limits](https://vercel.com/docs/cron-jobs/usage-and-pricing) and [timing guarantees](https://vercel.com/docs/cron-jobs/manage-cron-jobs). Hobby schedules can be limited to daily runs with hour-level timing variation. Batch size, cold starts, database latency and function duration also affect throughput.

## Limits

This is a simulator. Modelled outcomes do not establish real revenue, statistical power or deliverability. The mock assistant covers representative objectives and requires human review. Activation and enrollment are separate; triggers use synthetic customer state. Demo time starts on 30 June 2026. Scheduled runs process bounded batches; large audiences may need several runs. Browser storage is subject to quota and clearing. The current PostgreSQL adapter serializes workspace changes, hydrates a workspace snapshot and refreshes reporting projections. It is intended for the supplied data scale, with no large-tenant throughput guarantee. Supabase-hosted authentication, live Groq, Vercel deployment and managed cron require manual verification.
