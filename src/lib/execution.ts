import { z } from "zod";
import {
  id,
  type Store,
  type Draft,
  type Job,
  type Event,
  type Channel,
  type Arm,
  type Recipient,
  hash,
  find,
  hour,
  uid,
  day,
} from "./model";
import { profiles, type Profile } from "./customers";
import { audience, exclusion, matches } from "./segments";
import { render, saveDraft } from "./templates";
export function assign(d: Draft, customer: string): Arm {
  const p = hash(d.id + customer) * 100;
  return !d.experiment
    ? "A"
    : p < d.control
      ? "Control"
      : p < d.control + d.split
        ? "A"
        : "B";
}
export function enqueue(
  db: Store,
  job: Pick<
    Job,
    "customer" | "due" | "key" | "workflow" | "campaign" | "node" | "enrollment"
  >,
) {
  if (!db.jobs.some((j) => j.key === job.key))
    db.jobs.push({ ...job, id: uid(), status: "Pending", attempts: 0 });
}
export function launch(db: Store, input: unknown) {
  saveDraft(db, input);
  const c = db.campaigns[0];
  if (c.start && c.start < db.now)
    throw Error("Choose a future date or clear the schedule");
  c.start = c.start || db.now;
  const { eligible } = audience(db, profiles(db), c.rule, c.channel, c);
  if (!eligible.length)
    throw Error("No eligible customers. Review your audience and quiet hours.");
  c.approved = true;
  c.status = c.start > db.now ? "Scheduled" : "Running";
  for (const p of eligible) {
    const key = c.id + p.id;
    if (db.recipients.some((r) => r.campaign === c.id && r.customer === p.id))
      continue;
    db.recipients.push({
      id: uid(),
      campaign: c.id,
      customer: p.id,
      arm: assign(c, p.id),
      at: c.start,
      cost: 0,
      reason: "Scheduled",
      message: "",
    });
    enqueue(db, { key, customer: p.id, campaign: c.id, due: c.start });
  }
  if (c.status === "Running") processDue(db);
}
export function transition(db: Store, input: unknown) {
  const { campaign, status } = z
      .object({
        campaign: id,
        status: z.enum(["Paused", "Running", "Cancelled", "Archived"]),
      })
      .parse(input),
    c = find(db.campaigns, campaign);
  const allowed = {
    Paused: ["Running", "Scheduled"],
    Running: ["Paused"],
    Cancelled: ["Paused", "Running", "Scheduled", "Draft"],
    Archived: ["Completed", "Cancelled"],
  };
  if (!allowed[status].includes(c.status))
    throw Error("Invalid campaign transition");
  c.status = status === "Running" && c.start > db.now ? "Scheduled" : status;
  if (status === "Cancelled") {
    for (const j of db.jobs)
      if (j.campaign === campaign && ["Pending", "Claimed"].includes(j.status))
        j.status = "Cancelled";
    db.recipients
      .filter((r) => r.campaign === campaign && r.reason === "Scheduled")
      .forEach((r) => (r.reason = "Cancelled"));
  }
}
interface MessagingAdapter {
  send(
    db: Store,
    recipient: Recipient,
    channel: Channel,
    body: string,
  ): { delivered: boolean; clicked: boolean };
}
export const simulation: MessagingAdapter = {
  send(db, r, channel, body) {
    const s = db.settings,
      base = { customer: r.customer, campaign: r.campaign, at: db.now },
      roll = (k: string, v: number) =>
        hash(db.seed + r.campaign + r.customer + k) * 100 < v,
      record = (kind: Event["kind"]) =>
        db.events.push({ ...base, id: uid(), kind });
    r.message = body;
    r.cost = s.cost[channel];
    record("Sent");
    const delivered = roll("delivery", s.delivery);
    if (!delivered) {
      record("Failed");
      return { delivered, clicked: false };
    }
    record("Delivered");
    const read = roll("read", s.read),
      clicked = read && roll("click", s.click);
    if (read) record("Read");
    if (clicked) record("Clicked");
    if (read && roll("unsubscribe", s.unsubscribe)) {
      record("Unsubscribed");
      db.consents.unshift({
        ...base,
        id: uid(),
        channel,
        allowed: false,
        source: "Unsubscribe",
      });
    }
    if (read) find(db.customers, r.customer).active = db.now;
    return { delivered, clicked };
  },
};
function dispatch(db: Store, j: Job, p: Profile) {
  const c = find(db.campaigns, j.campaign!),
    r = db.recipients.find((r) => r.campaign === c.id && r.customer === p.id);
  if (!r || r.reason !== "Scheduled" || !c.approved || c.status !== "Running")
    return;
  const s = db.settings,
    key = db.seed + c.id + p.id;
  r.reason =
    exclusion(db, p, c.channel, c) ||
    (!matches(p, c.rule, db)
      ? "Audience changed"
      : c.discount > s.discount
        ? "Discount limit"
        : db.now >= r.at + c.window * day
          ? "Window closed"
          : "");
  if (r.reason === "Window closed") return;
  const { clicked, delivered } =
    r.arm === "Control" || r.reason
      ? { clicked: false, delivered: false }
      : simulation.send(
          db,
          r,
          c.channel,
          render((r.arm === "A" ? c.a : c.b) + "\n" + c.cta, p, db, c),
        );
  const baseline =
    hash(key + "natural") * 100 < s.baseline + (delivered ? s.effect : 0);
  if (!baseline && !(clicked && hash(key + "sale") * 100 < s.purchase)) return;
  const product = p.product ?? db.products[0];
  if (!product) return;
  const gross = p.open
      ? p.cart!.gross
      : Math.round(s.average * (0.6 + 0.8 * hash(key + "value"))),
    discount =
      clicked && (!c.experiment || r.arm === "B")
        ? Math.round((gross * c.discount) / 100)
        : 0;
  db.orders.push({
    id: uid(),
    customer: p.id,
    at: db.now,
    product: product.id,
    gross,
    discount,
    cancelled: false,
    refund: 0,
  });
  find(db.customers, p.id).active = db.now;
  if (clicked)
    db.events.push({
      id: uid(),
      customer: p.id,
      campaign: c.id,
      at: db.now,
      kind: "Converted",
    });
}
export function processDue(db: Store, limit = 50, maxAttempts = 3) {
  if (db.paused) return 0;
  const active = db.campaigns.filter(
    (c) =>
      c.approved &&
      ["Running", "Scheduled"].includes(c.status) &&
      c.start <= db.now,
  );
  const ready = new Set(active.map((c) => c.id));
  for (const c of active) c.status = "Running";
  for (const j of db.jobs)
    if (j.status === "Claimed" && (j.claim ?? 0) <= db.now - hour / 4)
      j.status = j.attempts >= maxAttempts ? "Failed" : "Pending";
  const jobs = db.jobs
    .filter(
      (j) =>
        j.status === "Pending" &&
        j.due <= db.now &&
        j.campaign &&
        ready.has(j.campaign),
    )
    .sort((a, b) => a.due - b.due)
    .slice(0, limit);
  const seen = new Set<string>();
  let people = new Map(profiles(db).map((c) => [c.id, c]));
  for (const j of jobs) {
    if (seen.has(j.customer)) {
      people = new Map(profiles(db).map((c) => [c.id, c]));
      seen.clear();
    }
    seen.add(j.customer);
    j.claim = db.now;
    j.status = "Claimed";
    j.attempts++;
    try {
      const p = people.get(j.customer);
      if (!p) throw Error("Customer unavailable");
      dispatch(db, j, p);
      j.completed = db.now;
      j.status = "Done";
    } catch (e) {
      j.error = e instanceof Error ? e.message : "Job failed";
      j.status = j.attempts >= maxAttempts ? "Failed" : "Pending";
      j.due = db.now + hour;
    }
  }
  for (const c of active)
    if (
      !db.jobs.some(
        (j) => j.campaign === c.id && ["Pending", "Claimed"].includes(j.status),
      )
    )
      c.status = "Completed";
  return jobs.length;
}
export function simulate(db: Store, input: unknown) {
  const { hours, paused } = z
    .object({
      hours: z.number().int().min(0).max(2160).default(0),
      paused: z.boolean().optional(),
    })
    .parse(input ?? {});
  if (paused !== undefined) db.paused = paused;
  if (db.paused) return;
  db.now += hours * hour;
  processDue(db);
}
