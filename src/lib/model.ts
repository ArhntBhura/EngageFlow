import { z } from "zod";
export const day = 86400000,
  hour = day / 24;
export const channels = ["WhatsApp", "Email", "SMS"] as const;
export type Channel = (typeof channels)[number];
export const objectives = [
  "Cart recovery",
  "Customer reactivation",
  "Product launch",
  "Repeat purchase",
  "Cross-selling",
  "Upselling",
  "Seasonal promotion",
  "Customer retention",
  "Back-in-stock notification",
] as const;
export const fields = [
  "Total orders",
  "Lifetime spending",
  "Average order value",
  "Last purchase date",
  "Days since last purchase",
  "Cart value",
  "Abandoned cart date",
  "Product category",
  "Location",
  "Preferred language",
  "Customer tags",
  "Marketing consent",
  "Last campaign interaction",
  "Campaign engagement",
  "Purchase frequency",
  "Customer lifetime stage",
] as const;
export const operators = [
  "Equals",
  "Not equals",
  "Greater than",
  "Less than",
  "Greater than or equal",
  "Less than or equal",
  "Contains",
  "In",
  "Not in",
  "Before",
  "After",
  "Within last N days",
  "Is empty",
  "Is not empty",
] as const;
export const condition = z.object({
  field: z.enum(fields),
  op: z.enum(operators),
  value: z.string().max(200),
});
export type Rule =
  z.infer<typeof condition> | { join: "AND" | "OR"; rules: Rule[] };
export const rule: z.ZodType<Rule> = z.lazy(() =>
  z.union([
    condition,
    z.object({
      join: z.enum(["AND", "OR"]),
      rules: z.array(rule).min(1).max(15),
    }),
  ]),
);
export const text = z.string().trim().min(1).max(150),
  id = z.uuid(),
  percent = z.number().min(0).max(100),
  clock = z.number().int().min(0).max(23);
export const segment = z.object({ id, name: text, rule });
export type Segment = z.infer<typeof segment>;
export const template = z.object({
  id,
  name: text,
  channel: z.enum(channels),
  body: z.string().trim().min(1).max(2000),
  category: text,
  tone: text,
  language: text,
});
export type Template = z.infer<typeof template>;
export const campaign = z.object({
  id,
  name: text,
  description: z.string().max(2000),
  objective: z.enum(objectives),
  channel: z.enum(channels),
  segment: z.string(),
  rule,
  exclude: z.array(id),
  a: template.shape.body,
  b: z.string().max(2000),
  cta: z.string().max(150),
  discount: percent,
  experiment: z.boolean(),
  control: percent,
  split: percent,
  metric: text,
  secondary: text,
  guardrail: text,
  hypothesis: text,
  window: z.number().int().min(1).max(90),
  start: z.number().int().min(0).max(4102444800000),
  zone: text,
  quiet: clock,
  wake: clock,
});
export type Draft = z.infer<typeof campaign>;
export type Campaign = Draft & {
  status:
    | "Draft"
    | "Scheduled"
    | "Running"
    | "Paused"
    | "Completed"
    | "Archived"
    | "Cancelled";
  approved: boolean;
  created: number;
  aiCost: number;
};
export const preferences = z.object({
  name: text,
  brand: text,
  currency: z.enum(["INR", "USD", "EUR", "GBP"]),
  zone: text,
  language: text,
  tone: text,
  discount: percent,
  cap: z.number().int().min(1).max(100),
  quiet: clock,
  wake: clock,
  window: z.number().int().min(1).max(90),
  control: percent,
  approval: z.boolean(),
  allow: z.array(z.enum(channels)),
  model: z.enum(["Last click", "First click"]),
  cost: z.record(z.enum(channels), z.number().int().min(0).max(100000)),
  ai: z.number().int().min(0).max(1000000),
  cogs: percent,
  delivery: percent,
  read: percent,
  click: percent,
  purchase: percent,
  unsubscribe: percent,
  baseline: percent,
  effect: z.number().min(-100).max(100),
  average: z.number().int().positive().max(100000000),
  rfm: z.number().int().min(1).max(365),
  fatigue: z.number().int().min(1).max(100),
  thresholds: z.array(z.array(z.number().nonnegative()).length(4)).length(3),
});
export type Settings = z.infer<typeof preferences>;
export const defaults: Settings = {
  name: "UrbanNest",
  brand: "Contemporary everyday essentials",
  zone: "Asia/Kolkata",
  currency: "INR",
  language: "English",
  tone: "Friendly",
  discount: 20,
  cap: 3,
  quiet: 21,
  wake: 9,
  window: 7,
  control: 10,
  approval: false,
  allow: [...channels],
  model: "Last click",
  cost: { WhatsApp: 80, Email: 10, SMS: 30 },
  ai: 0,
  cogs: 50,
  delivery: 95,
  read: 70,
  click: 30,
  purchase: 16,
  unsubscribe: 1,
  baseline: 3,
  effect: 1,
  average: 250000,
  rfm: 90,
  fatigue: 3,
  thresholds: [
    [7, 14, 30, 60],
    [1, 2, 3, 5],
    [1000, 3000, 6000, 12000],
  ],
};
export type Customer = {
  id: string;
  name: string;
  email: string;
  phone: string;
  city: string;
  language: string;
  tags: string[];
  joined: number;
  active: number;
  suppressed: boolean;
};
export type Consent = {
  id: string;
  customer: string;
  channel: Channel;
  at: number;
  allowed: boolean;
  source: string;
};
export type Product = {
  id: string;
  name: string;
  category: string;
  price: number;
};
export type Basket = {
  id: string;
  customer: string;
  product: string;
  at: number;
  gross: number;
};
export type Order = Basket & {
  discount: number;
  refund: number;
  cancelled: boolean;
};
export type Arm = "Control" | "A" | "B";
export type Recipient = {
  id: string;
  customer: string;
  campaign: string;
  arm: Arm;
  at: number;
  cost: number;
  reason: string;
  message: string;
};
export type Event = {
  id: string;
  customer: string;
  campaign: string;
  at: number;
  kind:
    | "Sent"
    | "Failed"
    | "Delivered"
    | "Read"
    | "Clicked"
    | "Converted"
    | "Unsubscribed";
};
export type Job = {
  id: string;
  due: number;
  customer: string;
  campaign?: string;
  workflow?: string;
  node?: string;
  status: "Pending" | "Claimed" | "Done" | "Cancelled" | "Failed";
  attempts: number;
  claim?: number;
  completed?: number;
  error?: string;
  key: string;
  enrollment?: string;
};
export type Step = {
  id: string;
  type: string;
  value: string;
  x: number;
  y: number;
  next: string;
  no: string;
};
export type Journey = {
  id: string;
  name: string;
  versions: Step[][];
  active: boolean;
};
export type Enrollment = {
  id: string;
  customer: string;
  workflow: string;
  version: number;
  at: number;
  log: string[];
  arm?: Arm;
  done: boolean;
};
export type Store = {
  workspace: string;
  revision: number;
  now: number;
  seed: number;
  settings: Settings;
  customers: Customer[];
  consents: Consent[];
  products: Product[];
  orders: Order[];
  carts: Basket[];
  segments: Segment[];
  templates: Template[];
  campaigns: Campaign[];
  recipients: Recipient[];
  events: Event[];
  jobs: Job[];
  workflows: Journey[];
  enrollments: Enrollment[];
  insights: Record<string, string>;
  paused: boolean;
  reminders?: { id: string; customer: string; at: number; text: string }[];
};
export const uid = () => crypto.randomUUID();
export function hash(s: string) {
  let n = 2166136261;
  for (const c of s) n = Math.imul(n ^ c.charCodeAt(0), 16777619);
  n = Math.imul(n ^ (n >>> 16), 0x45d9f3b);
  return ((n ^ (n >>> 16)) >>> 0) / 4294967296;
}
export function money(value: number, currency = "INR") {
  return (value / 100).toLocaleString("en-IN", {
    style: "currency",
    currency,
    minimumFractionDigits: 0,
    maximumFractionDigits: 2,
  });
}
export function date(
  at: number | undefined,
  zone = "Asia/Kolkata",
  time = false,
) {
  return at
    ? new Date(at).toLocaleString("en-GB", {
        timeZone: zone,
        day: "2-digit",
        month: "short",
        year: "numeric",
        ...(time ? { hour: "2-digit", minute: "2-digit" } : {}),
      })
    : "—";
}
export const net = (o: Order) =>
  o.cancelled ? 0 : o.gross - o.refund - o.discount;
export function find<T extends { id: string }>(items: T[], key: string) {
  const item = items.find((i) => i.id === key);
  if (!item) throw Error("Record not found in this workspace");
  return item;
}
export const emptyRule = (): Rule => ({
  field: "Total orders",
  op: "Greater than or equal",
  value: "0",
});
export function draft(s: Settings, key: string): Draft {
  return {
    id: key,
    name: "",
    description: "",
    objective: "Cart recovery",
    channel: "WhatsApp",
    segment: "",
    rule: emptyRule(),
    exclude: [],
    a: "Hi {{first_name}}, your {{product_name}} is still in your cart at {{store_name}}.",
    b: "Hello {{first_name}}, would you like to revisit your cart worth {{cart_value}}?",
    cta: "View cart",
    discount: 0,
    experiment: true,
    control: s.control,
    split: (100 - s.control) / 2,
    metric: "Conversion rate",
    secondary: "Revenue per customer",
    guardrail: "Opt-out rate",
    hypothesis: "A personalized reminder increases purchases.",
    window: 7,
    start: 0,
    zone: s.zone,
    quiet: s.quiet,
    wake: s.wake,
  };
}
