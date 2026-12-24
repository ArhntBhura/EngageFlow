import {
  channels,
  day,
  net,
  type Store,
  type Settings,
  find,
  uid,
  id,
} from "./model";
import { z } from "zod";
export const categories = [
  "Champions",
  "Loyal customers",
  "Potential loyalists",
  "New customers",
  "Promising customers",
  "At-risk customers",
  "Hibernating customers",
  "Lost customers",
  "No purchases",
];
export const strategies = [
  "Offer a loyalty benefit",
  "Recommend a complementary category",
  "Encourage another purchase",
  "Welcome and onboard",
  "Share a product guide",
  "Test a reminder",
  "Reduce contact frequency",
  "Try a single win-back",
  "Introduce the store",
];
export function group<T extends { customer: string; at: number }>(items: T[]) {
  const map = new Map<string, T[]>();
  for (const t of items) {
    if (!map.has(t.customer)) map.set(t.customer, []);
    map.get(t.customer)!.push(t);
  }
  for (const rows of map.values()) rows.sort((a, b) => b.at - a.at);
  return map;
}
function classify(orders: Store["orders"], s: Settings, now: number) {
  const window = orders.filter((o) => o.at >= now - s.rfm * day),
    days = orders.length ? Math.floor((now - orders[0].at) / day) : null,
    frequency = window.length,
    monetary = window.reduce((v, o) => v + net(o), 0);
  const [r, f, m] = [days ?? Infinity, frequency, monetary / 100].map(
    (v, i) => 1 + s.thresholds[i].filter((t) => (i ? v >= t : v <= t)).length,
  );
  const rank =
    days === null
      ? 8
      : r === 1
        ? 7
        : r <= 2
          ? f >= 3
            ? 5
            : 6
          : r >= 4 && f >= 4 && m >= 4
            ? 0
            : f >= 4
              ? 1
              : f >= 3
                ? 2
                : r === 5
                  ? 3
                  : 4;
  return {
    days,
    frequency,
    monetary,
    rank,
    stage: categories[rank],
    score: `${r}${f}${m}`,
  };
}
export function profiles(db: Store) {
  const orders = group(db.orders),
    carts = group(db.carts),
    events = group(db.events),
    consents = group(db.consents),
    products = new Map(db.products.map((p) => [p.id, p]));
  return db.customers.map((c) => {
    const purchases = orders.get(c.id) ?? [],
      completed = purchases.filter((o) => !o.cancelled),
      last = completed[0]?.at,
      first = completed.at(-1)?.at,
      spend = completed.reduce((n, o) => n + net(o), 0),
      cart = carts.get(c.id)?.[0],
      history = consents.get(c.id) ?? [],
      activity = events.get(c.id) ?? [],
      sent = activity.filter((e) => e.kind === "Sent"),
      interaction = activity.find((e) =>
        ["Read", "Clicked", "Converted"].includes(e.kind),
      ),
      rfm = classify(completed, db.settings, db.now),
      prior = classify(
        completed.filter((o) => o.at <= db.now - 30 * day),
        db.settings,
        db.now - 30 * day,
      );
    return {
      ...c,
      ...rfm,
      prior: prior.stage,
      first,
      last,
      spend,
      orders: purchases,
      count: completed.length,
      avg: Math.round(spend / (completed.length || 1)),
      cart,
      open: !!cart && (!last || cart.at > last),
      product: products.get(cart?.product ?? completed[0]?.product),
      categories: [
        ...new Set(
          [...completed, ...(cart ? [cart] : [])].map(
            (o) => products.get(o.product)?.category ?? "",
          ),
        ),
      ],
      history,
      consent: channels.filter(
        (ch) => history.find((x) => x.channel === ch)?.allowed,
      ),
      events: activity,
      sent,
      interaction,
      week: sent.filter((e) => e.at > db.now - 7 * day).length,
      month: sent.filter((e) => e.at > db.now - 30 * day).length,
    };
  });
}
export type Profile = ReturnType<typeof profiles>[number];
export function preference(db: Store, input: unknown) {
  const p = z
      .object({
        id,
        language: z.string().max(40).optional(),
        suppressed: z.boolean().optional(),
        channel: z.enum(channels).optional(),
        allowed: z.boolean().optional(),
      })
      .parse(input),
    c = find(db.customers, p.id);
  if (p.channel && p.allowed !== undefined)
    db.consents.unshift({
      customer: p.id,
      id: uid(),
      at: db.now,
      channel: p.channel,
      source: p.allowed ? "Preference center" : "Unsubscribe",
      allowed: p.allowed,
    });
  if (p.language) c.language = p.language;
  if (p.suppressed !== undefined) c.suppressed = p.suppressed;
  c.active = db.now;
}
