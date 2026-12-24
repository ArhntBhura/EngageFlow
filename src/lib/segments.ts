import {
  operators,
  type Rule,
  type Store,
  type Draft,
  type Channel,
  day,
  segment,
  find,
} from "./model";
import type { Profile } from "./customers";
import { fromZonedTime } from "date-fns-tz";
export function matches(c: Profile, r: Rule, db: Store): boolean {
  if ("rules" in r)
    return r.join === "AND"
      ? r.rules.every((v) => matches(c, v, db))
      : r.rules.some((v) => matches(c, v, db));
  const raw = {
    "Total orders": c.count,
    "Lifetime spending": c.spend / 100,
    "Average order value": c.avg / 100,
    "Last purchase date": c.last,
    "Days since last purchase": c.days,
    "Cart value": c.open ? c.cart!.gross / 100 : 0,
    "Abandoned cart date": c.open ? c.cart!.at : null,
    "Product category": c.categories,
    Location: c.city,
    "Preferred language": c.language,
    "Customer tags": c.tags,
    "Marketing consent": c.consent,
    "Last campaign interaction": c.interaction?.at,
    "Campaign engagement": c.interaction?.kind,
    "Purchase frequency": c.frequency,
    "Customer lifetime stage": c.stage,
  }[r.field];
  const values = (Array.isArray(raw) ? raw : [raw])
      .filter((v) => v != null)
      .map((x) => String(x).toLowerCase()),
    v = r.value.trim().toLowerCase(),
    empty = !values.length;
  if (r.op === "Is empty") return empty;
  if (r.op === "Is not empty") return !empty;
  if (empty || !v) return false;
  const date = [
      "Abandoned cart date",
      "Last purchase date",
      "Last campaign interaction",
    ].includes(r.field),
    n = Number(raw),
    target = date ? fromZonedTime(v, db.settings.zone).getTime() : Number(v),
    list = v.split(",").map((x) => x.trim()),
    equal = date
      ? n >= target && n < target + day
      : typeof raw === "number"
        ? n === target
        : values.includes(v);
  switch (r.op) {
    case "Equals":
      return equal;
    case "Not equals":
      return !equal;
    case "Contains":
      return values.some((x) => x.includes(v));
    case "In":
      return values.some((x) => list.includes(x));
    case "Not in":
      return values.every((x) => !list.includes(x));
    case "After":
    case "Greater than":
      return n > target;
    case "Before":
    case "Less than":
      return n < target;
    case "Greater than or equal":
      return n >= target;
    case "Less than or equal":
      return n <= target;
    case "Within last N days":
      return n <= db.now && n >= db.now - Number(v) * day;
  }
}
const dates = [
  "Abandoned cart date",
  "Last purchase date",
  "Last campaign interaction",
];
const numeric = [
  "Total orders",
  "Lifetime spending",
  "Average order value",
  "Days since last purchase",
  "Cart value",
  "Purchase frequency",
];
export function allowed(field: string) {
  return operators.filter((op) => {
    if (["Equals", "Not equals", "Is empty", "Is not empty"].includes(op))
      return true;
    if (dates.includes(field))
      return ["Before", "After", "Within last N days"].includes(op);
    if (["In", "Not in"].includes(op)) return true;
    return numeric.includes(field) ? op.includes("than") : op === "Contains";
  });
}
export function validate(r: Rule, depth = 0) {
  if (depth > 5) throw Error("Use at most five nested groups");
  if ("rules" in r) {
    r.rules.forEach((x) => validate(x, depth + 1));
    return;
  }
  if (!allowed(r.field).includes(r.op))
    throw Error(`Choose a valid comparison for ${r.field}`);
  if (r.op.includes("empty")) return;
  if (!r.value.trim()) throw Error("Enter a value for " + r.field);
  if (r.op === "Within last N days") {
    if (!Number.isInteger(Number(r.value)) || Number(r.value) < 1)
      throw Error("Enter a positive number of days");
    return;
  }
  if (
    dates.includes(r.field) &&
    (!/^\d{4}-\d{2}-\d{2}$/.test(r.value) ||
      !Number.isFinite(Date.parse(r.value)))
  )
    throw Error("Use a date like 2026-05-01");
  if (
    numeric.includes(r.field) &&
    (r.op.toLowerCase().endsWith("in") ? r.value.split(",") : [r.value]).some(
      (v) => !v.trim() || !Number.isFinite(Number(v)),
    )
  )
    throw Error("Expected a number");
}
export function saveSegment(db: Store, input: unknown) {
  const s = segment.parse(input);
  validate(s.rule);
  db.segments = [s, ...db.segments.filter((x) => x.id !== s.id)];
}
const formatters = new Map<string, Intl.DateTimeFormat>();
export function quiet(at: number, zone: string, start: number, end: number) {
  if (!formatters.has(zone))
    formatters.set(
      zone,
      new Intl.DateTimeFormat("en-GB", {
        timeZone: zone,
        hour: "2-digit",
        hourCycle: "h23",
      }),
    );
  const h = Number(formatters.get(zone)!.format(at));
  return start > end ? h >= start || h < end : h >= start && h < end;
}
export function exclusion(
  db: Store,
  c: Profile,
  channel: Channel,
  d?: Draft,
  at = db.now,
) {
  const s = db.settings;
  if (!s.allow.includes(channel)) return "Channel disabled";
  if (c.suppressed) return "Suppression list";
  if (!c.consent.includes(channel))
    return c.history.find((h) => h.channel === channel)?.source ===
      "Unsubscribe"
      ? "Opted out"
      : "Missing consent";
  if (d?.exclude.some((id) => matches(c, find(db.segments, id).rule, db)))
    return "Excluded segment";
  if (d?.objective === "Cart recovery" && !c.open)
    return c.cart ? "Purchased since abandonment" : "No open cart";
  if (
    d?.objective === "Customer reactivation" &&
    (!c.last || at - c.last < 30 * day)
  )
    return "No prior order or recent purchase";
  if (c.sent.filter((e) => e.at > at - 7 * day).length >= s.cap)
    return "Frequency cap";
  if (
    quiet(at, s.zone, s.quiet, s.wake) ||
    (d && quiet(at, d.zone, d.quiet, d.wake))
  )
    return "Quiet hours";
  return "";
}
export function audience(
  db: Store,
  people: Profile[],
  r: Rule,
  channel: Channel,
  d?: Draft,
) {
  const matching = people.filter((c) => matches(c, r, db)),
    reasons: Record<string, number> = {},
    eligible = matching.filter((c) => {
      const reason = exclusion(
        db,
        c,
        channel,
        d,
        Math.max(db.now, d?.start ?? 0),
      );
      if (reason) reasons[reason] = (reasons[reason] ?? 0) + 1;
      return !reason;
    });
  return {
    matching,
    eligible,
    reasons,
    cost: Math.round(
      eligible.length *
        db.settings.cost[channel] *
        (d?.experiment ? 1 - d.control / 100 : 1),
    ),
  };
}
