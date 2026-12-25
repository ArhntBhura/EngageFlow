import {
  type Rule,
  type Settings,
  type Draft,
  objectives,
  channels,
  draft,
  uid,
  condition,
} from "./model";
import { suggestions } from "./templates";
import { z } from "zod";
export const proposal = z.object({
  name: z.string(),
  objective: z.enum(objectives),
  channel: z.enum(channels),
  conditions: z.array(condition),
  a: z.string(),
  b: z.string(),
  cta: z.string(),
  discount: z.number(),
  hypothesis: z.string(),
  metric: z.enum([
    "Conversion rate",
    "Revenue per customer",
    "Contribution per customer",
  ]),
  guardrail: z.string(),
});
export function propose(goal: string, s: Settings, output?: unknown) {
  const q = goal.toLowerCase().replace(/,(?=\d)/g, ""),
    cart = /cart|abandon/.test(q),
    inactive = /reactivat|inactive|dormant|win.?back/.test(q),
    repeat = /repeat|previous|return/.test(q),
    days = Number(
      q.match(/(\d+)\s*days?/)?.[1] ?? (/seven|week/.test(q) ? 7 : 0),
    ),
    amount = q.match(
      /(?:above|over|more than|worth|>|₹|rs\.?|inr)\s*(?:₹|rs\.?|inr)?\s*(\d+)/,
    )?.[1],
    discount = Math.min(s.discount, Number(q.match(/(\d+)\s*%/)?.[1] ?? 0));
  const rules: Rule[] = [];
  if (repeat || inactive)
    rules.push({ field: "Total orders", op: "Greater than", value: "0" });
  if (cart) {
    rules.push({
      field: "Cart value",
      op: "Greater than",
      value: amount ?? "0",
    });
    if (days)
      rules.push({
        field: "Abandoned cart date",
        op: "Within last N days",
        value: String(days),
      });
  } else if (inactive)
    rules.push({
      field: "Days since last purchase",
      op: "Greater than or equal",
      value: String(days || 60),
    });
  else if (/vip|high.value|spend/.test(q))
    rules.push({
      field: "Lifetime spending",
      op: "Greater than",
      value: amount ?? "10000",
    });
  else if (/new customer/.test(q))
    rules.push({ field: "Total orders", op: "Equals", value: "0" });
  else if (!rules.length)
    rules.push({
      field: "Total orders",
      op: "Greater than or equal",
      value: "0",
    });
  const d: Draft = {
    ...draft(s, uid()),
    name: cart
      ? "Bring shoppers back to checkout"
      : inactive
        ? "Reconnect with inactive customers"
        : repeat
          ? "Encourage a repeat purchase"
          : `Discover the ${s.name} collection`,
    description: goal,
    channel: q.includes("email")
      ? "Email"
      : q.includes("sms")
        ? "SMS"
        : "WhatsApp",
    objective: cart
      ? "Cart recovery"
      : inactive
        ? "Customer reactivation"
        : repeat
          ? "Repeat purchase"
          : "Product launch",
    cta: cart ? "Return to cart" : "Explore collection",
    rule: { join: "AND", rules },
    hypothesis: discount
      ? "Adding a discount increases contribution per assigned customer."
      : "Personalized copy increases purchases versus a holdout.",
    discount,
  };
  if (output) {
    const { conditions, ...v } = proposal.parse(output);
    return {
      ...d,
      ...v,
      rule: { join: "AND" as const, rules: conditions },
      discount: Math.min(discount, Math.max(0, v.discount)),
    };
  }
  return { ...d, ...suggestions(d, s.tone, s.language) };
}
