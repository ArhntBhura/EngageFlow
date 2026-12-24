import { type Store, type Campaign, type Recipient, net, day } from "./model";
import { group } from "./customers";
export const ratio = (n: number, d: number) => (d ? n / d : null);
export const pct = (n: number | null) =>
  n === null ? "—" : (100 * n).toFixed(2) + "%";
export function wilson(k: number, n: number) {
  if (!n) return null;
  const z = 1.96,
    p = k / n,
    f = 1 + (z * z) / n,
    m = (p + (z * z) / (2 * n)) / f,
    w = (z * Math.sqrt((p * (1 - p) + (z * z) / (4 * n)) / n)) / f;
  return [Math.max(0, m - w), Math.min(1, m + w)];
}
export function outcomes(db: Store) {
  return {
    orders: group(db.orders.filter((o) => !o.cancelled)),
    events: group(db.events),
    recipients: Map.groupBy(db.recipients, (r) => r.campaign),
  };
}
export function experiment(
  db: Store,
  c: Campaign,
  index = outcomes(db),
  filter?: (r: Recipient) => boolean,
) {
  const assigned = (index.recipients.get(c.id) ?? []).filter(
      (r) => r.at <= db.now && r.reason !== "Cancelled",
    ),
    rows = assigned.filter((r) => !filter || filter(r)),
    treated = assigned.filter((r) => r.arm !== "Control").length;
  function summarize(arm: string) {
    const members = rows.filter((r) =>
        arm === "Treatment" ? r.arm !== "Control" : r.arm === arm,
      ),
      n = members.length;
    let delivered = 0,
      purchasers = 0,
      gross = 0,
      refund = 0,
      discount = 0,
      unsub = 0,
      overlap = 0,
      messaging = 0,
      orderCount = 0;
    for (const r of members) {
      const within = ({ at }: { at: number }) =>
          at >= r.at && at < r.at + c.window * day && at <= db.now,
        events = index.events.get(r.customer)?.filter(within) ?? [],
        orders = index.orders.get(r.customer)?.filter(within) ?? [];
      if (events.some((e) => e.campaign === c.id && e.kind === "Delivered"))
        delivered++;
      if (events.some((e) => e.campaign === c.id && e.kind === "Unsubscribed"))
        unsub++;
      if (events.some((e) => e.campaign !== c.id && e.kind === "Sent"))
        overlap++;
      messaging += r.cost;
      if (orders.some((o) => net(o) > 0)) purchasers++;
      for (const o of orders) {
        gross += o.gross;
        discount += o.discount;
        refund += o.refund;
        orderCount++;
      }
    }
    const revenue = gross - discount - refund,
      cogs = Math.round((revenue * db.settings.cogs) / 100),
      ai = arm === "Control" ? 0 : Math.round((c.aiCost * n) / (treated || 1)),
      investment = messaging + ai,
      profit = revenue - cogs - investment;
    return {
      arm,
      n,
      delivered,
      purchasers,
      rate: ratio(purchasers, n),
      ci: wilson(purchasers, n),
      revenue,
      rpc: ratio(revenue, n),
      gross,
      refund,
      discount,
      orderCount,
      cogs,
      ai,
      investment,
      profit,
      messaging,
      contribution: ratio(profit, n),
      unsub: ratio(unsub, n),
      overlap,
    };
  }
  const control = summarize("Control");
  function compare(t: ReturnType<typeof summarize>) {
    if (!t.n || !control.n) return null;
    const lift = t.rate! - control.rate!,
      profit = (t.contribution! - control.contribution!) * t.n,
      revenue = (t.rpc! - control.rpc!) * t.n,
      lower =
        lift - Math.hypot(t.rate! - t.ci![0], control.ci![1] - control.rate!),
      upper =
        lift + Math.hypot(t.ci![1] - t.rate!, control.rate! - control.ci![0]);
    return {
      lift,
      relative: ratio(lift, control.rate!),
      orders: lift * t.n,
      revenue,
      profit,
      roi: ratio(profit, t.investment),
      lower,
      upper,
      breakEven: ratio(t.investment * t.purchasers, (t.revenue - t.cogs) * t.n),
    };
  }
  const a = summarize("A"),
    b = summarize("B"),
    t = summarize("Treatment"),
    delta = compare(t),
    complete = c.status === "Completed" || c.status === "Archived",
    status =
      c.status === "Draft"
        ? "Draft"
        : c.status === "Cancelled"
          ? "Cancelled"
          : !complete
            ? "Running"
            : db.now < c.start + c.window * day
              ? "Collecting outcomes"
              : !delta ||
                  Math.min(control.n, t.n) < 100 ||
                  (delta.lower <= 0 && delta.upper >= 0)
                ? "Inconclusive"
                : "Completed";
  return {
    status,
    control,
    t,
    delta,
    arms: [control, a, b, t].map((arm) => ({
      ...arm,
      delta: arm === control ? null : compare(arm),
    })),
  };
}
