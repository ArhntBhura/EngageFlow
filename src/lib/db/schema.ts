import {
  pgTable,
  uuid,
  jsonb,
  integer,
  timestamp,
  text,
  boolean,
  pgEnum,
  index,
  uniqueIndex,
  type AnyPgColumn,
  type PgColumnBuilderBase,
} from "drizzle-orm/pg-core";
const time = (name: string) => timestamp(name, { withTimezone: true });
const base = () => ({
  id: uuid().defaultRandom().primaryKey(),
  createdAt: time("created_at").defaultNow().notNull(),
  updatedAt: time("updated_at")
    .defaultNow()
    .notNull()
    .$onUpdate(() => new Date()),
  data: jsonb().notNull().default({}),
});
export const role = pgEnum("role", [
  "OWNER",
  "ADMIN",
  "MARKETER",
  "ANALYST",
  "VIEWER",
]);
export const state = pgEnum("campaign_status", [
  "Draft",
  "Running",
  "Scheduled",
  "Paused",
  "Completed",
  "Cancelled",
  "Archived",
]);
export const jobState = pgEnum("job_status", [
  "Pending",
  "Claimed",
  "Done",
  "Cancelled",
  "Failed",
]);
export const workspaces = pgTable("workspaces", {
  ...base(),
  name: text().notNull(),
  revision: integer().notNull().default(0),
}).enableRLS();
export const profiles = pgTable("user_profiles", {
  ...base(),
  email: text().unique().notNull(),
}).enableRLS();
const ref = (key: AnyPgColumn) =>
  uuid().references(() => key, { onDelete: "cascade" });
function scoped<T extends Record<string, PgColumnBuilderBase>>(
  name: string,
  columns: T,
) {
  return pgTable(
    name,
    { ...base(), workspace: ref(workspaces.id).notNull(), ...columns },
    (t) => [index().on(t.workspace)],
  ).enableRLS();
}
export const members = pgTable(
  "workspace_members",
  {
    ...base(),
    workspace: ref(workspaces.id).notNull(),
    user: ref(profiles.id).notNull(),
    role: role().notNull(),
  },
  (t) => [uniqueIndex().on(t.workspace, t.user)],
).enableRLS();
export const customers = scoped("customers", {
  name: text().notNull(),
  email: text().notNull(),
  phone: text(),
  location: text(),
  language: text(),
});
const customer = () => ref(customers.id).notNull();
export const preferences = scoped("customer_preferences", {
  customer: customer().unique(),
});
export const consents = scoped("customer_consents", {
  customer: customer(),
  channel: text(),
  allowed: boolean(),
  source: text(),
  at: time("at"),
  revoked: time("revoked"),
});
export const activity = scoped("customer_events", {
  customer: customer(),
  kind: text(),
  at: time("at"),
});
export const products = scoped("products", {
  name: text(),
  category: text(),
  price: integer(),
});
export const orders = scoped("orders", {
  customer: customer(),
  gross: integer(),
  discount: integer(),
  refund: integer(),
  cancelled: boolean(),
  at: time("at"),
});
const item = () => ({
  product: ref(products.id),
  quantity: integer().default(1),
  amount: integer(),
});
export const orderItems = scoped("order_items", {
  order: ref(orders.id),
  ...item(),
});
export const carts = scoped("carts", {
  customer: customer(),
  gross: integer(),
  at: time("at"),
});
export const cartItems = scoped("cart_items", {
  cart: ref(carts.id),
  ...item(),
});
export const segments = scoped("segments", { name: text(), rules: jsonb() });
export const memberships = scoped("segment_memberships", {
  customer: customer(),
  segment: ref(segments.id),
});
export const templates = scoped("message_templates", {
  channel: text(),
  body: text(),
});
export const campaigns = scoped("campaigns", {
  name: text(),
  status: state(),
  segment: ref(segments.id),
  start: time("start"),
  channel: text(),
  approved: boolean(),
});
const campaign = () => ref(campaigns.id);
export const variants = scoped("campaign_variants", {
  campaign: campaign(),
  arm: text(),
  body: text(),
});
export const recipients = scoped("campaign_recipients", {
  customer: customer(),
  campaign: campaign(),
  cost: integer(),
  arm: text(),
  at: time("at"),
});
export const events = scoped("message_events", {
  customer: customer(),
  campaign: campaign(),
  kind: text(),
  at: time("at"),
});
export const workflows = scoped("workflows", {
  name: text(),
  active: boolean(),
});
const workflow = () => ref(workflows.id);
export const versions = scoped("workflow_versions", {
  workflow: workflow(),
  version: integer(),
  nodes: jsonb(),
});
export const enrollments = scoped("workflow_enrollments", {
  workflow: workflow(),
  customer: customer(),
  version: integer(),
  done: boolean(),
});
export const executions = scoped("workflow_executions", {
  enrollment: ref(enrollments.id),
  node: text(),
  at: time("at"),
});
export const jobs = scoped("scheduled_jobs", {
  customer: customer(),
  workflow: workflow(),
  campaign: campaign(),
  due: time("due"),
  status: jobState(),
  attempts: integer().default(0),
  key: text().notNull(),
  claim: time("claim"),
  completed: time("completed"),
  error: text(),
});
export const experiments = scoped("experiments", {
  campaign: campaign().unique(),
  hypothesis: text(),
  control: integer(),
});
const experiment = () => ref(experiments.id);
export const assignments = scoped("experiment_assignments", {
  experiment: experiment(),
  customer: customer(),
  arm: text(),
});
export const outcomes = scoped("experiment_outcomes", {
  experiment: experiment(),
  customer: customer(),
  order: ref(orders.id),
});
export const attribution = scoped("attribution_records", {
  campaign: campaign(),
  order: ref(orders.id),
  event: ref(events.id),
  model: text(),
  amount: integer(),
});
export const suppression = scoped("suppression_entries", {
  customer: customer(),
  channel: text(),
  reason: text(),
});
export const feedback = scoped("feedback_events", {
  customer: customer(),
  campaign: campaign(),
  kind: text(),
});
export const insights = scoped("ai_insights", { name: text(), status: text() });
export const audit = scoped("audit_logs", {
  actor: ref(profiles.id),
  action: text(),
  at: time("at").defaultNow(),
});
