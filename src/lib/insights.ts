import { type Store, day, money, net } from "./model";
import { matches } from "./segments";
import { type Profile } from "./customers";
import { experiment, outcomes, pct } from "./experiments";
import { report } from "./analytics";
export function health(db: Store, c: Profile) {
  const threshold = db.settings.fatigue,
    reads = c.events.filter(
      (e) => e.kind === "Read" && e.at > db.now - 30 * day,
    ),
    recent = reads.filter((e) => e.at > db.now - 7 * day),
    ignored = c.sent
      .slice(0, threshold)
      .every((m) => !reads.some((e) => e.campaign === m.campaign)),
    revoked = c.history.some(
      (h) =>
        !h.allowed && h.source === "Unsubscribe" && h.at > db.now - 30 * day,
    );
  if (c.suppressed || !c.consent.length || revoked)
    return [
      "Opt-out or suppression",
      "Respect suppression and channel preferences",
    ];
  if (c.week >= db.settings.cap)
    return ["Frequency cap", "Pause promotional contact"];
  if (c.month >= threshold && ignored)
    return ["Unopened messages", "Try a new content strategy"];
  if (c.week && !recent.length && reads.length)
    return ["Declining engagement", "Reduce frequency"];
  if (c.week > 1) return ["Overlapping campaigns", "Coordinate campaigns"];
  return ["Within limits", "Monitor engagement"];
}
export function evidence(db: Store, people: Profile[]) {
  const r = report(db, people, { from: db.now - 30 * day, to: db.now + 1 }),
    index = outcomes(db),
    tests = db.campaigns
      .filter((c) => c.experiment && c.status === "Completed")
      .map((c) => ({ c, ...experiment(db, c, index) })),
    loss = tests.filter((t) => t.delta && t.delta.profit < 0),
    low = tests.find((t) => t.arms[1].rate !== null && t.arms[2].rate !== null),
    arms = low?.arms,
    orders = db.orders.filter((o) => !o.cancelled),
    counts = (name: string) => people.filter((p) => p.stage === name).length;
  const best = db.segments
    .map((s) => {
      const members = people.filter((c) => matches(c, s.rule, db));
      const sales = members.reduce(
        (sum, c) =>
          sum +
          c.orders.reduce(
            (n, o) => n + (o.at >= db.now - 30 * day ? net(o) : 0),
            0,
          ),
        0,
      );
      return {
        name: s.name,
        count: members.length,
        average: sales / (members.length || 1),
      };
    })
    .filter((x) => x.count >= 10)
    .sort((a, b) => b.average - a.average)[0];
  const items: [string, string, string, string, string, string, string?][] = [
    [
      "Cart recovery",
      "High",
      `${people.filter((p) => p.open).length} open carts`,
      "Abandoned cart customers",
      "Test a cart reminder against no message",
      "A reminder could recover sales without a discount.",
    ],
    [
      "Contact fatigue",
      "High",
      `${people.filter((p) => health(db, p)[0] !== "Within limits").length} profiles flagged`,
      "Recently engaged customers",
      "Compare weekly and fortnightly contact",
      "Lower frequency could protect engagement.",
    ],
    [
      "Discount reliance",
      "Medium",
      `${orders.filter((o) => o.discount).length} of ${orders.length} completed orders used discounts`,
      "Discount-sensitive customers",
      "Compare repeat purchase reminders with and without a discount",
      "Removing discounts may preserve margin.",
    ],
    [
      "Retention",
      "High",
      `${counts("At-risk customers")} at-risk customers`,
      "At-risk customers",
      "Reactivate inactive customers with a product guide",
      "Helpful content may improve repeat purchases.",
    ],
    [
      "Loyalty",
      "Medium",
      `${counts("Champions")} champions by RFM`,
      "VIP customers",
      "Compare VIP loyalty benefits with a standard reminder",
      "Recognition could improve retention.",
    ],
    [
      "Message timing",
      "Medium",
      `${r.sent} sends and ${r.read} reads in 30 days`,
      "Recently engaged customers",
      "Compare morning and afternoon campaigns",
      "Timing may change the read rate.",
    ],
    [
      "Opt-out review",
      r.unsub ? "High" : "Low",
      `${r.unsub} unsubscribe events from ${r.delivered} deliveries in 30 days`,
      "Repeat customers",
      "Test a lower frequency cap",
      "Fewer messages may reduce unsubscribe events.",
    ],
    [
      "Conversion gaps",
      "Medium",
      `${r.comparison.filter((c) => c.messages && !c.conversions).length} campaigns with sends but no credited orders`,
      "Repeat customers",
      "Compare a new call to action against existing copy",
      "A clearer next step could improve conversion.",
      r.comparison.find((c) => c.messages && !c.conversions)?.id,
    ],
    [
      "Profitability review",
      "High",
      `${loss.length} completed experiments with negative estimated contribution`,
      "High-value customers",
      "Compare a low-cost channel with current messaging",
      "Reducing spend could improve contribution.",
      loss[0]?.c.id,
    ],
    [
      "Variant comparison",
      "Medium",
      arms
        ? `Conversion A ${pct(arms[1].rate)} vs B ${pct(arms[2].rate)}`
        : "No closed comparisons yet",
      "Repeat customers",
      "Test message tone in a repeat purchase campaign",
      "Copy could change conversion; check uncertainty.",
      low?.c.id,
    ],
  ];
  if (best)
    items.unshift([
      "Leading segment",
      "Medium",
      `${best.name}: ${money(best.average, db.settings.currency)} net sales per member over 30 days (${best.count} members). Highest among segments with at least 10 members.`,
      best.name,
      "Compare a cross-sell with a repeat purchase reminder",
      "A complementary product may increase contribution.",
    ]);
  return items.map(
    ([title, priority, metric, segment, action, hypothesis, campaign]) => ({
      title,
      priority,
      metric,
      segment,
      action,
      hypothesis,
      campaign,
    }),
  );
}
