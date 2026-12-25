# Architecture

EngageFlow is a single Next.js App Router application. The public tour is prerendered with a small synthetic preview. The dashboard layout retains the selected workspace across client navigation. Views render paged tables and computed summaries. React Flow and Recharts load on demand.

```mermaid
flowchart TD
  UI[Dashboard] --> Mode{Workspace}
  Mode -->|Demo| Local[Browser commands]
  Local --> IDB[(IndexedDB)]
  Mode -->|Account| API[Next.js Route Handlers]
  API --> Auth[Neon Auth and membership]
  Auth --> PG[(Drizzle and PostgreSQL)]
  Auth --> AI[Optional Groq structured generation]
  Local --> Rules[Shared domain services]
  PG --> Rules
  Cron[Protected scheduler] --> PG
  Rules --> Sim[Simulation adapter]
  Sim --> Events[Events and orders]
  Events --> Metrics[Attribution, experiments and insights]
```

## Domain boundaries

- `src/lib/model.ts` defines records and validation schemas. `actions.ts` routes explicit operations. UI inputs are untrusted; the server repeats domain validation in account mode.
- `customers.ts` groups commerce records and consent history. `segments.ts` evaluates nested typed rules against derived profiles. Dates use the configured timezone, money filters use major units and list values are comma-separated. The first applicable exclusion reason wins. A campaign snapshots its inclusion rule; excluded segments are resolved by ID at evaluation time.
- `templates.ts` replaces recognized variables literally. Missing data uses safe fallbacks. `copilot.ts` interprets representative prompts locally. `ai.ts` uses the AI SDK and Zod for authenticated Groq proposals, content and summaries. Campaign data remains editable. Discount limits, consent, eligibility, assignment, scheduling and accounting remain deterministic.
- `execution.ts` freezes assignments, schedules work and rechecks policy. `messaging.ts` contains the only delivery implementation. An attempted send costs the configured amount even if delivery fails. A failure cannot be read or clicked. Read, click, unsubscribe and order outcomes use seeded draws. Customer-level outcomes are reproducible for the same seed, identifiers, clock and input state.
- `journeys.ts` validates a single trigger, reachable nodes, complete edges and branch outputs, required configuration and an acyclic graph. Saving creates a version. Enrollments retain their version through subsequent edits. Each branch is deterministic. An explicit enrollment evaluates the trigger against current synthetic state, once per customer and version. Batch enrollment accepts up to 25 matches. A stock event is represented by a configured customer tag. Wait nodes schedule continuations. A reminder appears in notifications. Sending requires fresh eligibility, including cart state. See [metrics](METRICS.md) and [experiments](EXPERIMENTS.md) for downstream calculations.

## Persistence and scheduling

The browser loads the seeded dataset once per dashboard layout. A command operates on a copy; IndexedDB checks the revision before committing. Separate origins and browser profiles have isolated demos. Clearing site storage removes local data. Public demos have no database or provider access through their UI.

PostgreSQL mode uses a session cookie and an optional workspace identifier. Each mutation runs under a workspace transaction lock, checks role and revision, updates changed rows and derived tables, records an audit entry and returns a compressed snapshot. This favours consistent economics at demo scale. At higher volumes replace snapshot transfers and full projection refreshes with bounded server-side reads and incremental updates before onboarding larger tenants.

Manual runs process at most 50 jobs. Advancing simulated time visits due instants up to the same budget. Process outstanding batches before advancing beyond the observation window. Paused work remains pending; cancelled work cannot send. A claim expires after 15 minutes. Retryable job failures move the due time forward one hour; terminal failures remain visible in job history. Transactions serialize competing processors, and unique keys backstop repeated scheduling. A crashed transaction rolls back its changes. Cron chooses one eligible workspace, uses the later of wall and virtual time and applies configured batch and attempt limits. Never mix a historical virtual clock with real cron timing without checking the dates first.

## HTTP interface

`src/app/api/[...path]/route.ts` serves the routes below in account mode. Demo operations stay local. The SDK proxies `/api/auth/*` to the configured Neon branch. Browser requests include the session cookie and optionally `X-Workspace: <uuid>`. Signed session data is cached for 60 seconds. The server checks membership on every account request and requires a matching Origin on writes. The scheduler alone uses a bearer secret. Workspace snapshots use `application/gzip` and the browser decodes them with `DecompressionStream` before parsing JSON. JSON list endpoints take a zero-based `page` of 25 rows.

| Route under `/api`                                                                    | Operation                                                                  |
| ------------------------------------------------------------------------------------- | -------------------------------------------------------------------------- |
| `GET memberships`, `GET workspace`                                                    | Authorized workspaces, or selected snapshot and role                       |
| `POST workspace`                                                                      | `{type, input, revision}`; launch also requires `confirm: true`            |
| `GET customers?q=`, `GET customers/:id`, `PATCH customers/:id`                        | Customer search, details and preferences                                   |
| `GET/POST segments`, `GET/PATCH segments/:id`, `POST segments/preview`                | Rules and audience counts                                                  |
| `GET/POST campaigns`, `GET/PATCH campaigns/:id`                                       | Read or save a complete draft                                              |
| `POST campaigns/:id/{launch,schedule,pause,resume,cancel}`                            | Lifecycle operations; launch/schedule require confirmation                 |
| `GET/POST templates`, `GET/PATCH templates/:id`                                       | Template management                                                        |
| `GET/POST workflows`, `PATCH workflows/:id`, `POST workflows/:id/{validate,simulate}` | Version management and execution                                           |
| `GET/POST experiments`, `GET experiments/:id`                                         | Experiments are campaign drafts with experiments enabled                   |
| `GET analytics`, `GET analytics/{revenue,segments}`                                   | Shared trailing 30-day summary; user-selected filters run in the dashboard |
| `POST simulation/{run,advance}`                                                       | Simulated job processing; reset is restricted to the local demo            |
| `POST ai/{campaign,content,insights}`                                                 | Optional authenticated structured generation                               |
| `GET cron/process`                                                                    | Requires cron mode and the scheduler bearer secret                         |

Groq requests are bounded to five per user per minute. Repeating the same brief and operation in a minute is rejected. A short input cap, explicit output token limit, overall deadline and bounded retry policy constrain spend. Do not include identifiers or contact details in prompts. Only aggregate evidence is supplied by the insights view.
