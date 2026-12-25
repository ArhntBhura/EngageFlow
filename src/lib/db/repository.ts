import { drizzle } from "drizzle-orm/postgres-js";
import { sql, eq, getTableName, getTableColumns } from "drizzle-orm";
import postgres from "postgres";
import * as schema from "./schema";
import { type Store, defaults, uid, day, net } from "../model";
import { profiles, group } from "../customers";
import { matches } from "../segments";
import { attribute } from "../analytics";
import { apply } from "../actions";
import { processDue } from "../execution";
import { permitted } from "../permissions";
export function connect() {
  if (!process.env.DATABASE_URL) throw Error("Database unavailable");
  const client = postgres(process.env.DATABASE_URL, {
    prepare: false,
    max: 1,
    idle_timeout: 2,
    connect_timeout: 6,
  });
  return { client, db: drizzle(client) };
}
type Database = ReturnType<typeof connect>["db"];
type Tx = Parameters<Parameters<Database["transaction"]>[0]>[0];
const keys = [
  "customers",
  "products",
  "consents",
  "orders",
  "carts",
  "segments",
  "templates",
  "campaigns",
  "recipients",
  "events",
  "workflows",
  "enrollments",
  "jobs",
] as const;
type Key = (typeof keys)[number];
const meta = ({ settings, now, seed, paused, insights, reminders }: Store) => ({
  settings,
  now,
  seed,
  paused,
  insights,
  reminders,
});
async function load(tx: Tx, workspace: string) {
  const [root] = await tx
    .select()
    .from(schema.workspaces)
    .where(eq(schema.workspaces.id, workspace))
    .for("update");
  if (!root) throw Error("Workspace not found");
  const state = {
    settings: { ...defaults, name: root.name },
    seed: 42,
    now: Date.now(),
    paused: false,
    insights: {},
    ...(root.data as object),
    workspace,
    revision: root.revision,
  } as Store;
  for (const key of keys) {
    const table = schema[key];
    const rows = await tx
      .select({ data: table.data })
      .from(table)
      .where(eq(table.workspace, workspace))
      .orderBy(sql`${table.createdAt} desc`, table.id);
    Object.assign(state, { [key]: rows.map((r) => r.data) });
  }
  return state;
}
function snapshot(state: Store) {
  const rows = new Map<string, string>();
  for (const k of keys)
    for (const row of state[k]) rows.set(k + row.id, JSON.stringify(row));
  return rows;
}
// Keep the domain payload alongside indexed relational columns. Table and column names come only from the schema.
async function writeRows(
  tx: Tx,
  state: Store,
  key: Key,
  before: Map<string, string>,
) {
  const table = schema[key],
    name = sql.identifier(getTableName(table)),
    columns = Object.values(getTableColumns(table))
      .map((c) => c.name)
      .filter((c) => !["created_at", "updated_at"].includes(c)),
    identifiers = sql.join(
      columns.map((x) => sql.identifier(x)),
      sql`, `,
    ),
    updates = sql.join(
      columns
        .filter((c) => !["id", "workspace"].includes(c))
        .map((c) => sql`${sql.identifier(c)}=excluded.${sql.identifier(c)}`),
      sql`, `,
    );
  const rows = state[key]
    .filter((x) => before.get(key + x.id) !== JSON.stringify(x))
    .map((row) => {
      const r: Record<string, unknown> = {
        ...row,
        workspace: state.workspace,
        data: row,
      };
      if (key === "customers") r.location = r.city;
      if (key === "segments") r.rules = r.rule;
      if (key === "consents" && !r.allowed) r.revoked = r.at;
      if (r.segment === "") r.segment = null;
      for (const k of ["at", "start", "due", "claim", "completed", "revoked"])
        if (typeof r[k] === "number")
          r[k] = new Date(r[k] as number).toISOString();
      return r;
    });
  if (!rows.length) return;
  const updated = await tx.execute(
    sql`insert into ${name} (${identifiers}) select ${identifiers} from jsonb_populate_recordset(null::${name}, ${JSON.stringify(rows)}::jsonb) on conflict (id) do update set ${updates}, updated_at=now() where ${name}.workspace=excluded.workspace returning id`,
  );
  if (updated.length !== rows.length)
    throw Error("Conflicting record identifier");
  const workspace = state.workspace;
  if (key === "customers") {
    const values = rows.map((r) => ({
      workspace,
      customer: String(r.id),
      data: { language: r.language, tags: r.tags },
    }));
    await tx
      .insert(schema.preferences)
      .values(values)
      .onConflictDoUpdate({
        target: schema.preferences.customer,
        set: { data: sql`excluded.data` },
      });
    const suppressed = rows
      .filter((r) => r.suppressed)
      .map((r) => ({
        workspace,
        customer: String(r.id),
        reason: "Workspace suppression",
      }));
    await tx.execute(
      sql`delete from suppression_entries where workspace=${workspace} and customer in (select jsonb_array_elements_text(${JSON.stringify(rows.map((r) => r.id))}::jsonb)::uuid)`,
    );
    if (suppressed.length)
      await tx.insert(schema.suppression).values(suppressed);
  }
  if (key === "consents") {
    await tx
      .insert(schema.activity)
      .values(
        rows.map((r) => ({
          workspace,
          customer: String(r.customer),
          at: new Date(String(r.at)),
          kind: `${r.channel} · ${r.allowed ? "Consent granted" : "Consent declined"}`,
        })),
      );
  }
  if (key === "events") {
    const feedback = rows
      .filter((r) => r.kind === "Unsubscribed")
      .map((r) => ({
        workspace,
        customer: String(r.customer),
        campaign: String(r.campaign),
        kind: String(r.kind),
        data: { at: r.at },
      }));
    if (feedback.length) await tx.insert(schema.feedback).values(feedback);
  }
  if (key === "enrollments") {
    const entries = rows.flatMap((r) => {
      const old = before.get(key + String(r.id));
      const offset = old ? JSON.parse(old).log.length : 0;
      return (r.log as string[])
        .slice(offset)
        .map((node) => ({
          workspace,
          enrollment: String(r.id),
          node,
          at: new Date(state.now),
        }));
    });
    if (entries.length) await tx.insert(schema.executions).values(entries);
  }
  if (key === "orders" || key === "carts") {
    const table = key === "orders" ? schema.orderItems : schema.cartItems;
    const items = rows
      .filter((r) => !before.has(key + String(r.id)))
      .map((r) => ({
        workspace: state.workspace,
        product: String(r.product),
        amount: Number(r.gross),
        [key === "orders" ? "order" : "cart"]: String(r.id),
      }));
    if (items.length) await tx.insert(table).values(items);
  }
  if (key === "campaigns")
    for (const row of rows) {
      const c = state.campaigns.find((c) => c.id === row.id)!;
      await tx
        .delete(schema.variants)
        .where(eq(schema.variants.campaign, c.id));
      await tx.insert(schema.variants).values(
        (c.experiment ? ["A", "B"] : ["A"]).map((arm) => ({
          workspace: state.workspace,
          campaign: c.id,
          arm,
          body: arm === "A" ? c.a : c.b,
        })),
      );
      if (c.experiment)
        await tx
          .insert(schema.experiments)
          .values({
            id: c.id,
            workspace: state.workspace,
            campaign: c.id,
            control: Math.round(c.control),
            hypothesis: c.hypothesis,
          })
          .onConflictDoUpdate({
            target: schema.experiments.id,
            set: { control: Math.round(c.control), hypothesis: c.hypothesis },
          });
      else
        await tx
          .delete(schema.experiments)
          .where(eq(schema.experiments.campaign, c.id));
    }
  if (key === "recipients") {
    const tests = new Set(
        state.campaigns.filter((c) => c.experiment).map((x) => x.id),
      ),
      assignments = rows
        .filter(
          (r) =>
            !before.has(key + String(r.id)) && tests.has(String(r.campaign)),
        )
        .map((r) => ({
          workspace: state.workspace,
          customer: String(r.customer),
          experiment: String(r.campaign),
          arm: String(r.arm),
        }));
    if (assignments.length)
      await tx.insert(schema.assignments).values(assignments);
  }
  if (key === "workflows")
    for (const row of rows) {
      const w = state.workflows.find((x) => x.id === row.id)!;
      await tx.insert(schema.versions).values({
        workspace: state.workspace,
        workflow: w.id,
        version: w.versions.length,
        nodes: w.versions.at(-1),
      });
    }
}
// Keep relational reporting snapshots consistent with the same rules used in the browser.
async function project(tx: Tx, state: Store, type: string) {
  const workspace = state.workspace;
  if (type === "insight") {
    await tx
      .delete(schema.insights)
      .where(eq(schema.insights.workspace, workspace));
    await tx
      .insert(schema.insights)
      .values(
        Object.entries(state.insights).map(([name, status]) => ({
          workspace,
          name,
          status,
        })),
      );
    return;
  }
  if (
    ![
      "seed",
      "settings",
      "segment",
      "customer",
      "launch",
      "simulate",
      "cron",
      "enroll",
    ].includes(type)
  )
    return;
  const people = profiles(state);
  const pairs = state.segments.flatMap((segment) =>
    people
      .filter((c) => matches(c, segment.rule, state))
      .map((c) => ({ segment: segment.id, customer: c.id })),
  );
  await tx.execute(sql`
    with wanted as (select * from jsonb_to_recordset(${JSON.stringify(pairs)}::jsonb) as x(customer uuid,segment uuid)),
    removed as (delete from segment_memberships m where workspace=${workspace} and not exists
      (select 1 from wanted w where w.customer=m.customer and w.segment=m.segment))
    insert into segment_memberships(workspace,customer,segment)
    select ${workspace},customer,segment from wanted w where not exists
      (select 1 from segment_memberships m where m.workspace=${workspace} and w.customer=m.customer and w.segment=m.segment)`);
  if (type === "customer" || type === "segment") return;
  const clicks = attribute(state);
  const credits = state.orders.flatMap((order) => {
    const event = clicks.get(order.id);
    return event
      ? [
          {
            workspace,
            order: order.id,
            campaign: event.campaign,
            event: event.id,
            model: state.settings.model,
            amount: net(order),
          },
        ]
      : [];
  });
  await tx
    .delete(schema.attribution)
    .where(eq(schema.attribution.workspace, workspace));
  if (credits.length) await tx.insert(schema.attribution).values(credits);
  const orders = group(state.orders.filter((o) => !o.cancelled));
  const tests = new Map(
    state.campaigns.filter((c) => c.experiment).map((c) => [c.id, c]),
  );
  const outcomes = state.recipients.flatMap((r) => {
    const c = tests.get(r.campaign);
    return c
      ? (orders.get(r.customer) ?? [])
          .filter(
            (o) =>
              o.at >= r.at && o.at < r.at + c.window * day && o.at <= state.now,
          )
          .map((o) => ({
            workspace,
            experiment: c.id,
            customer: r.customer,
            order: o.id,
            data: { net: net(o) },
          }))
      : [];
  });
  await tx
    .delete(schema.outcomes)
    .where(eq(schema.outcomes.workspace, workspace));
  if (outcomes.length) await tx.insert(schema.outcomes).values(outcomes);
}
export async function initialize(
  db: Database,
  state: Store,
  user: string,
  email: string,
) {
  await db.transaction(async (tx) => {
    await tx
      .insert(schema.profiles)
      .values({ id: user, email })
      .onConflictDoNothing();
    await tx.insert(schema.workspaces).values({
      id: state.workspace,
      name: state.settings.name,
      data: meta(state),
    });
    await tx
      .insert(schema.members)
      .values({ workspace: state.workspace, user, role: "OWNER" });
    for (const key of keys) await writeRows(tx, state, key, new Map());
    await project(tx, state, "seed");
  });
}
export type Command = { type: string; input?: unknown; revision?: number };
export function workspace(
  db: Database,
  workspace: string,
  actor: string | null,
  command?: Command,
) {
  return db.transaction(async (tx) => {
    const state = await load(tx, workspace);
    if (!command) {
      if (!actor) throw Error("Permission denied");
      const [member] = await tx
        .select()
        .from(schema.members)
        .where(sql`workspace=${workspace} and "user"=${actor}`);
      if (!member) throw Error("Permission denied");
      return state;
    }
    const { type, input, revision } = command;
    if (actor) {
      const [member] = await tx
        .select()
        .from(schema.members)
        .where(sql`workspace=${workspace} and "user"=${actor}`)
        .for("share");
      if (!member || !permitted(member.role, type, state.settings.approval))
        throw Error("Permission denied");
      if (revision !== undefined && revision !== state.revision)
        throw Error("Workspace changed. Reload and retry.");
    }
    const before = snapshot(state);
    if (actor) apply(state, type, input);
    else {
      state.now = Math.max(state.now, Date.now());
      processDue(
        state,
        Math.min(100, Number(process.env.JOB_BATCH_SIZE || 50)),
        Number(process.env.JOB_MAX_ATTEMPTS || 3),
      );
    }
    state.revision++;
    for (const key of keys) await writeRows(tx, state, key, before);
    await project(tx, state, type);
    await tx
      .update(schema.workspaces)
      .set({
        name: state.settings.name,
        data: meta(state),
        revision: state.revision,
      })
      .where(eq(schema.workspaces.id, workspace));
    await tx.insert(schema.audit).values({ workspace, actor, action: type });
    return state;
  });
}
export async function cron(db: Database) {
  const due = await db.execute<{ workspace: string }>(
    sql`select j.workspace from scheduled_jobs j join workspaces w on w.id=j.workspace
        left join campaigns c on j.campaign=c.id left join workflows f on j.workflow=f.id
        where ((j.status='Pending' and j.due<=now()) or (j.status='Claimed' and j.claim<now()-interval '15 minutes'))
        and (c.status in ('Running','Scheduled') or f.active)
        and not coalesce((w.data->>'paused')::boolean,false)
        order by w.updated_at,j.due limit 1`,
  );
  if (due[0]) await workspace(db, due[0].workspace, null, { type: "cron" });
  return { workspaces: due.length };
}
export async function reserve(
  db: Database,
  workspace: string,
  actor: string,
  digest: string,
) {
  return db.transaction(async (tx) => {
    await tx.execute(sql`select pg_advisory_xact_lock(hashtext(${actor}))`);
    const recent = await tx
      .select()
      .from(schema.audit)
      .where(
        sql`actor=${actor} and action='ai' and at>now()-interval '1 minute'`,
      );
    if (
      recent.length >= 5 ||
      recent.some((x) => (x.data as { digest: string }).digest === digest)
    )
      return false;
    await tx
      .insert(schema.audit)
      .values({ workspace, actor, action: "ai", data: { digest } });
    return true;
  });
}
export function randomize(state: Store) {
  const ids = new Map<string, string>();
  return JSON.parse(
    JSON.stringify(state).replace(
      /00000000-0000-4000-8000-[a-f0-9]{12}/g,
      (k) => {
        if (!ids.has(k)) ids.set(k, uid());
        return ids.get(k)!;
      },
    ),
  ) as Store;
}
