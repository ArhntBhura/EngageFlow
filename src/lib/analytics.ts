import { type Store, type Event, type Arm, day, net } from "./model";
import { group, type Profile } from "./customers";
import { matches } from "./segments";
import { experiment, outcomes, ratio } from "./experiments";
export function attribute(db: Store) {
  const clicks = group(db.events.filter((e) => e.kind === "Clicked")),
    credits = new Map<string, Event>();
  for (const o of db.orders) {
    if (o.cancelled) continue;
    const candidates = clicks
      .get(o.customer)
      ?.filter((e) => e.at <= o.at && o.at - e.at <= day * db.settings.window);
    const event =
      db.settings.model === "Last click" ? candidates?.[0] : candidates?.at(-1);
    if (event) credits.set(o.id, event);
  }
  return credits;
}
export type Filters = {
  from: number;
  to: number;
  campaign?: string;
  channel?: string;
  objective?: string;
  segment?: string;
  variant?: string;
};
export function report(db: Store, people: Profile[], f: Filters) {
  const period = (at: number) => at >= f.from && at < f.to && at <= db.now,
    segment = db.segments.find((x) => x.id === f.segment),
    members = segment
      ? people.filter((p) => matches(p, segment.rule, db))
      : people,
    ids = new Set(members.map((p) => p.id)),
    credits = attribute(db),
    campaigns = db.campaigns.filter(
      (c) =>
        (!f.campaign || c.id === f.campaign) &&
        (!f.channel || c.channel === f.channel) &&
        (!f.objective || c.objective === f.objective),
    ),
    selected = new Set(campaigns.map((x) => x.id)),
    recipients = db.recipients.filter(
      (r) =>
        selected.has(r.campaign) &&
        ids.has(r.customer) &&
        (!f.variant || f.variant === r.arm),
    ),
    arms = new Map(recipients.map((r) => [r.campaign + r.customer, r.arm])),
    events = db.events.filter(
      (e) => period(e.at) && arms.has(e.campaign + e.customer),
    ),
    sends = new Map(
      events
        .filter((e) => e.kind === "Sent")
        .map((e) => [e.campaign + e.customer, e.at]),
    ),
    filtered = f.campaign || f.variant || f.channel || f.objective,
    index = outcomes(db);
  const trend = Array.from(
      { length: Math.min(366, Math.ceil((f.to - f.from) / day)) },
      (_, i) => ({
        at: f.from + i * day,
        revenue: 0,
        attributed: 0,
        messages: 0,
        orders: 0,
        converted: 0,
        repeat: 0,
        optOut: 0,
        recovered: 0,
        active: 0,
      }),
    ),
    bucket = (at: number) => trend[Math.floor((at - f.from) / day)],
    sales = new Map<
      string,
      { gross: number; discount: number; refund: number; revenue: number }
    >(),
    buyers = new Set<string>(),
    recovered = new Set<string>(),
    customers = new Map(members.map((x) => [x.id, x]));
  let revenue = 0,
    attributed = 0;
  for (const o of db.orders) {
    if (!period(o.at) || !ids.has(o.customer) || o.cancelled) continue;
    const credit = credits.get(o.id),
      campaign =
        credit && arms.has(credit.campaign + o.customer)
          ? credit.campaign
          : undefined;
    if (!campaign && filtered) continue;
    const value = net(o),
      b = bucket(o.at);
    if (!b) continue;
    revenue += value;
    b.revenue += value;
    b.orders++;
    const c = customers.get(o.customer)!;
    if (c.first && c.first < o.at) b.repeat++;
    if (value > 0 && c.cart && c.cart.at < o.at && !recovered.has(c.id)) {
      b.recovered++;
      recovered.add(c.id);
    }
    if (campaign) {
      const totals = sales.get(campaign) ?? {
        gross: 0,
        discount: 0,
        refund: 0,
        revenue: 0,
      };
      totals.gross += o.gross;
      totals.discount += o.discount;
      totals.refund += o.refund;
      totals.revenue += value;
      sales.set(campaign, totals);
      // Revenue follows the order date. Conversion uses a matched send cohort.
      const key = campaign + o.customer,
        sentAt = sends.get(key);
      if (value > 0 && sentAt !== undefined && !buyers.has(key)) {
        buyers.add(key);
        bucket(sentAt).converted++;
      }
      attributed += value;
      b.attributed += value;
    }
  }
  const activeIds = new Set<string>();
  for (const e of events) {
    const b = bucket(e.at);
    if (!b) continue;
    if (e.kind === "Sent") b.messages++;
    if (e.kind === "Unsubscribed") b.optOut++;
    if (["Read", "Clicked"].includes(e.kind)) activeIds.add(e.customer);
  }
  for (const c of members)
    if (period(c.active) && (!filtered || activeIds.has(c.id))) {
      bucket(c.active).active++;
      activeIds.add(c.id);
    }
  const kind = (k: Event["kind"]) => events.filter((e) => e.kind === k).length,
    sent = kind("Sent"),
    delivered = kind("Delivered"),
    read = kind("Read"),
    clicked = kind("Clicked"),
    unsub = kind("Unsubscribed"),
    costs = new Map<string, number>();
  for (const r of recipients)
    if (sends.has(r.campaign + r.customer))
      costs.set(r.campaign, (costs.get(r.campaign) ?? 0) + r.cost);
  const spend = [...costs.values()].reduce((a, b) => a + b, 0);
  let incremental = 0,
    profit = 0,
    investment = 0,
    testCount = 0;
  const comparison = campaigns
    .map((c) => {
      const list = events.filter((e) => e.campaign === c.id),
        messages = list.filter((e) => e.kind === "Sent").length,
        conversions = [...buyers].filter((k) => k.startsWith(c.id)).length;
      let lift: number | null = null;
      if (
        c.experiment &&
        period(c.start) &&
        c.status !== "Cancelled" &&
        f.variant !== "Control"
      ) {
        const result = experiment(
          db,
          c,
          index,
          (r) =>
            ids.has(r.customer) &&
            (!f.variant || r.arm === f.variant || r.arm === "Control"),
        );
        if (result.delta) {
          testCount++;
          incremental += result.delta.revenue;
          profit += result.delta.profit;
          investment += result.t.investment;
          lift = result.delta.lift;
        }
      }
      const totals = sales.get(c.id) ?? {
        gross: 0,
        discount: 0,
        refund: 0,
        revenue: 0,
      };
      const messaging = costs.get(c.id) ?? 0,
        ai = period(c.start) ? c.aiCost : 0,
        cogs = Math.round((totals.revenue * db.settings.cogs) / 100);
      return {
        id: c.id,
        name: c.name,
        channel: c.channel,
        messages,
        conversions,
        rate: ratio(conversions, messages),
        ...totals,
        messaging,
        ai,
        cogs,
        attributedContribution: totals.revenue - cogs - messaging - ai,
        lift,
      };
    })
    .filter((r) => r.messages || r.gross || r.lift !== null)
    .sort((a, b) => b.revenue - a.revenue);
  const by = (key: "arm" | "channel", values: readonly string[]) =>
    values.map((name) => {
      const subset = recipients.filter(
        (r) =>
          period(r.at) &&
          (key === "arm"
            ? r.arm === name
            : campaigns.find((c) => c.id === r.campaign)?.channel === name),
      );
      return {
        name,
        assigned: subset.length,
        converted: subset.filter((r) => buyers.has(r.campaign + r.customer))
          .length,
      };
    });
  return {
    trend,
    events,
    revenue,
    attributed,
    active: activeIds.size,
    incremental,
    profit,
    investment,
    testCount,
    roi: ratio(profit, investment),
    spend,
    sent,
    unique: new Set(
      events.filter((e) => e.kind === "Sent").map((e) => e.customer),
    ).size,
    delivered,
    read,
    clicked,
    unsub,
    converted: buyers.size,
    conversion: ratio(buyers.size, sent),
    recovered: recovered.size,
    comparison,
    variants: by("arm", ["A", "B", "Control"] satisfies Arm[]),
    channels: by("channel", ["WhatsApp", "Email", "SMS"]),
  };
}
