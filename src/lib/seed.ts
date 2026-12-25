import { presets } from "./journeys";
import {
  type Store,
  type Campaign,
  channels,
  day,
  hour,
  defaults,
  draft,
  hash,
  objectives,
  emptyRule,
  type Rule,
} from "./model";
export function seed(seed = 42): Store {
  let i = 0,
    n = seed;
  const random = () =>
      (n = (Math.imul(n, 1664525) + 1013904223) >>> 0) / 4294967296,
    int = (m: number) => Math.floor(random() * m),
    pick = <T>(arr: readonly T[]) => arr[int(arr.length)],
    id = () =>
      `00000000-0000-4000-8000-${(++i).toString(16).padStart(12, "0")}`;
  const now = Date.UTC(2026, 5, 30, 8, 30);
  const db: Store = {
    workspace: id(),
    revision: 0,
    seed,
    now,
    settings: structuredClone(defaults),
    customers: [],
    products: [],
    orders: [],
    carts: [],
    consents: [],
    events: [],
    recipients: [],
    templates: [],
    segments: [],
    campaigns: [],
    jobs: [],
    workflows: [],
    enrollments: [],
    insights: {},
    paused: false,
  };
  for (let j = 0; j < 100; j++) {
    const k = j % 4;
    db.products.push({
      id: id(),
      category: ["Clothing", "Shoes", "Bags", "Accessories"][k],
      name:
        pick(["Indigo", "Sand", "Slate", "Ivory", "Olive"]) +
        " " +
        ["Cotton Tee", "Street Sneaker", "Canvas Tote", "Everyday Cap"][k] +
        " " +
        (j + 1),
      price: (499 + int(50) * 100) * 100,
    });
  }
  for (let j = 0; j < 2000; j++) {
    const customer = id(),
      joined = now - (j < 100 ? int(7) + 1 : 91 + int(220)) * day;
    const name =
      pick([
        "Aarav",
        "Aditi",
        "Riya",
        "Meera",
        "Arjun",
        "Neha",
        "Kabir",
        "Priya",
        "Vikram",
        "Sana",
        "Nisha",
        "Ananya",
        "Ishaan",
        "Rahul",
        "Sneha",
        "Dev",
      ]) +
      " " +
      pick([
        "Kapoor",
        "Shah",
        "Patel",
        "Rao",
        "Joshi",
        "Sharma",
        "Singh",
        "Gupta",
        "Bose",
        "Das",
        "Verma",
        "Iyer",
      ]);
    const tags = random() < 0.26 ? ["Discount-sensitive"] : [];
    const c = {
      id: customer,
      name,
      email: `shopper${j + 1}@example.invalid`,
      phone: `+91 00000 ${String(j + 1).padStart(5, "0")}`,
      language: pick(["English", "English", "Hindi", "Hinglish"]),
      city: pick([
        "Mumbai",
        "Delhi",
        "Pune",
        "Chennai",
        "Bengaluru",
        "Jaipur",
        "Kolkata",
      ]),
      joined,
      active: Math.max(joined, now - int(91) * day),
      tags,
      suppressed: random() < 0.012,
    };
    db.customers.push(c);
    for (const channel of channels) {
      const allowed = random() < 0.87;
      db.consents.push({
        id: id(),
        customer,
        channel,
        at: joined,
        allowed,
        source: "Registration",
      });
      if (allowed && random() < 0.03)
        db.consents.push({
          id: id(),
          customer,
          channel,
          at: Math.max(joined + hour, now - int(5) * day),
          allowed: false,
          source: "Unsubscribe",
        });
    }
    const count = j < 100 ? int(2) : int(6);
    let spend = 0;
    for (let k = 0; k < count; k++) {
      const product = pick(db.products),
        at = now - int(Math.min(90 * 24, (now - joined) / hour)) * hour,
        gross = product.price,
        discount = random() < 0.2 ? Math.round(gross / 10) : 0,
        cancelled = random() < 0.02,
        refund = random() < 0.035 ? gross - discount : 0;
      db.orders.push({
        id: id(),
        customer,
        product: product.id,
        at,
        gross,
        discount,
        refund,
        cancelled,
      });
      if (!cancelled) {
        spend += gross - discount - refund;
        c.active = Math.max(at, c.active);
      }
    }
    if (spend >= 1200000) c.tags.push("VIP");
    if (j % 4 === 0) {
      const product = pick(db.products),
        at = now - (1 + int(Math.min(30 * 24, (now - joined) / hour))) * hour;
      db.carts.push({
        id: id(),
        customer,
        product: product.id,
        at,
        gross: product.price,
      });
      c.active = Math.max(at, c.active);
    }
  }
  const rules: Record<string, Rule> = {
    "New customers": { field: "Total orders", op: "Equals", value: "0" },
    "Repeat customers": {
      field: "Total orders",
      op: "Greater than",
      value: "1",
    },
    "High-value customers": {
      field: "Lifetime spending",
      op: "Greater than",
      value: "10000",
    },
    "At-risk customers": {
      field: "Days since last purchase",
      op: "Greater than",
      value: "30",
    },
    "Dormant customers": {
      field: "Days since last purchase",
      op: "Greater than",
      value: "60",
    },
    "Abandoned cart customers": {
      field: "Cart value",
      op: "Greater than",
      value: "0",
    },
    "Discount-sensitive customers": {
      field: "Customer tags",
      op: "Contains",
      value: "Discount-sensitive",
    },
    "Recently engaged customers": {
      field: "Last campaign interaction",
      op: "Within last N days",
      value: "14",
    },
    "VIP customers": { field: "Customer tags", op: "Contains", value: "VIP" },
    "First-time purchasers": {
      field: "Total orders",
      op: "Equals",
      value: "1",
    },
  };
  db.segments = Object.entries(rules).map(([name, rule]) => ({
    id: id(),
    name,
    rule,
  }));
  const names = [
    "Abandoned cart",
    "Product recommendation",
    "Welcome message",
    "Repeat purchase",
    "Customer reactivation",
    "Seasonal offer",
    "Back-in-stock",
    "Loyalty reward",
    "Product launch",
  ];
  const copy = [
    "Revisit your {{cart_value}} cart at {{store_name}}.",
    "Discover our {{product_name}} collection.",
    "Welcome to {{store_name}}. Find your everyday essentials.",
    "Thank you for shopping with us. Explore more styles.",
    "We miss you at {{store_name}}. See what’s new.",
    "Explore this season’s edit.",
    "Check availability for {{product_name}}.",
    "Explore your loyalty benefits.",
    "Discover our latest collection.",
  ];
  for (let j = 0; j < 15; j++) {
    const channel = channels[Math.floor(j / 5)],
      k = j % 9;
    db.templates.push({
      id: id(),
      name: names[k] + " · " + channel,
      category: names[k],
      channel,
      body: "Hi {{first_name}}, " + copy[k],
      tone: "Friendly",
      language: "English",
    });
  }
  const revoked = new Map(
    db.consents
      .filter((x) => !x.allowed)
      .map((x) => [x.customer + x.channel, x.at]),
  );
  const consent = new Set(
    db.consents.filter((x) => x.allowed).map((x) => x.customer + x.channel),
  );
  for (let j = 0; j < 20; j++) {
    const at = now - (j * 4 + 1) * day,
      channel = channels[j % 3],
      experiment = j % 4 === 1;
    const campaign: Campaign = {
      ...draft(db.settings, id()),
      name:
        [
          "Summer edit",
          "Welcome series",
          "Weekend essentials",
          "Loyalty rewards",
          "Sneaker spotlight",
          "Canvas collection",
          "Member favourites",
          "Seasonal picks",
          "Everyday carry",
          "Cotton classics",
        ][j % 10] + (j >= 10 ? " · Spring" : ""),
      channel,
      experiment,
      objective: objectives[2 + (j % 6)],
      a: copy[5],
      b: copy[8],
      cta: "Shop now",
      rule: emptyRule(),
      created: at,
      start: at,
      approved: true,
      status: "Completed",
      aiCost: 0,
    };
    db.campaigns.push(campaign);
    for (const c of db.customers) {
      if (
        c.joined > at ||
        c.suppressed ||
        !consent.has(c.id + channel) ||
        random() > 0.14 ||
        (revoked.get(c.id + channel) ?? Infinity) <= at
      )
        continue;
      const r = hash(campaign.id + c.id) * 100,
        arm = !experiment ? "A" : r < 10 ? "Control" : r < 55 ? "A" : "B",
        base = { customer: c.id, campaign: campaign.id };
      db.recipients.push({
        ...base,
        id: id(),
        at,
        arm,
        reason: "",
        cost: arm === "Control" ? 0 : defaults.cost[channel],
        message: arm === "Control" ? "" : arm === "A" ? campaign.a : campaign.b,
      });
      if (arm === "Control") continue;
      const add = (kind: Store["events"][number]["kind"], offset: number) =>
        db.events.push({ ...base, id: id(), kind, at: at + offset * 60000 });
      add("Sent", 0);
      if (random() > 0.95) {
        add("Failed", 1);
        continue;
      }
      add("Delivered", 1);
      if (random() < 0.65) {
        add("Read", 12);
        c.active = Math.max(c.active, at + 12 * 60000);
        if (random() < 0.32) add("Clicked", 30);
      }
    }
  }
  // Associate opt-outs with the most recent delivered campaign on that channel.
  const channelsById = new Map(db.campaigns.map((c) => [c.id, c.channel]));
  const deliveries = new Map<string, typeof db.events>();
  for (const e of db.events) {
    if (e.kind !== "Delivered") continue;
    const key = e.customer + channelsById.get(e.campaign);
    if (!deliveries.has(key)) deliveries.set(key, []);
    deliveries.get(key)!.push(e);
  }
  for (const h of db.consents) {
    if (h.source !== "Unsubscribe") continue;
    const last = deliveries
      .get(h.customer + h.channel)
      ?.find((e) => e.at <= h.at && h.at - e.at <= 7 * day);
    if (last)
      db.events.push({ ...last, at: h.at, kind: "Unsubscribed", id: id() });
  }
  db.workflows = presets(db, id);
  return db;
}
