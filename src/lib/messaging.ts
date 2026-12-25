import type { Profile } from "./customers";
import {
  uid,
  hash,
  find,
  type Job,
  type Store,
  type Channel,
  type Recipient,
  type Event,
} from "./model";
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
interface MessagingAdapter {
  send(
    db: Store,
    recipient: Recipient,
    channel: Channel,
    body: string,
    seedKey?: string,
  ): { delivered: boolean; clicked: boolean };
}
export const simulation: MessagingAdapter = {
  send(db, r, channel, body, seedKey = r.campaign) {
    const s = db.settings,
      base = { customer: r.customer, campaign: r.campaign, at: db.now },
      roll = (k: string, v: number) =>
        hash(db.seed + seedKey + r.customer + k) * 100 < v,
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

export function simulatePurchase(
  db: Store,
  p: Profile,
  r: Recipient,
  { delivered, clicked }: { delivered: boolean; clicked: boolean },
  key: string,
  offer = 0,
) {
  const s = db.settings;
  const baseline =
    hash(key + "natural") * 100 < s.baseline + (delivered ? s.effect : 0);
  if (!baseline && !(clicked && hash(key + "sale") * 100 < s.purchase)) return;
  const product = p.product ?? db.products[0];
  if (!product) return;
  const gross = p.open
      ? p.cart!.gross
      : Math.round(s.average * (0.6 + 0.8 * hash(key + "value"))),
    discount = clicked && offer > 0 ? Math.round((gross * offer) / 100) : 0;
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
      campaign: r.campaign,
      at: db.now,
      kind: "Converted",
    });
}
