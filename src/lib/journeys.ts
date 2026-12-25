import { z } from "zod";
import {
  id,
  text,
  uid,
  find,
  type Step,
  type Store,
  type Job,
  day,
  hour,
  draft,
  hash,
} from "./model";
import { type Profile, profiles } from "./customers";
import { exclusion, matches } from "./segments";
import { validBody, render } from "./templates";
import { enqueue, simulation, simulatePurchase } from "./messaging";
export const triggers = [
  "Cart abandoned",
  "Customer registered",
  "Order completed",
  "Customer inactive",
  "Product back in stock",
  "Customer enters segment",
];
export const conditions = [
  "Order completed?",
  "Customer eligible?",
  "Customer clicked?",
  "Customer purchased?",
  "Cart value above threshold?",
  "Customer opted out?",
  "Customer belongs to segment?",
  "Branch",
  "Percentage split",
];
export const actions = [
  "Send WhatsApp",
  "Send email",
  "Apply tag",
  "Remove tag",
  "Create reminder",
  "Assign variant",
  "Wait hours",
  "Wait until",
  "Exit",
];
export const types = [...triggers, ...conditions, ...actions];
export const needsValue = [
  "Customer inactive",
  "Customer enters segment",
  "Product back in stock",
  "Cart value above threshold?",
  "Customer belongs to segment?",
  "Percentage split",
  "Branch",
  ...actions.slice(0, -1),
];
const schema = z.object({
  id,
  name: text,
  active: z.boolean(),
  steps: z
    .array(
      z.object({
        id: text,
        type: z.enum(types),
        value: z.string().max(1000),
        x: z.number(),
        y: z.number(),
        next: z.string(),
        no: z.string(),
      }),
    )
    .min(2)
    .max(50),
});
export function check(steps: Step[], db: Store) {
  const roots = steps.filter((x) => triggers.includes(x.type));
  if (roots.length !== 1) throw Error("Use exactly one trigger");
  const seen = new Set<string>(),
    stack = new Set<string>();
  function visit(node: Step) {
    const { id, type, value, next, no } = node;
    if (stack.has(id)) throw Error("Cycles are not allowed");
    if (seen.has(id)) return;
    seen.add(id);
    stack.add(id);
    if (needsValue.includes(type) && !value.trim())
      throw Error("Configure " + type);
    if (type.includes("segment")) find(db.segments, value);
    if (type === "Wait until" && !Number.isFinite(Date.parse(value)))
      throw Error("Enter an ISO date and time");
    if (
      [
        "Wait hours",
        "Cart value above threshold?",
        "Customer inactive",
        "Percentage split",
      ].includes(type) &&
      (!(Number(value) > 0) ||
        Number(value) >= (type === "Percentage split" ? 100 : 100000))
    )
      throw Error("Invalid threshold or percentage");
    if (type === "Assign variant" && !["A", "B"].includes(value))
      throw Error("Choose A or B for the variant");
    if (type.startsWith("Send") && !validBody(value))
      throw Error("Invalid message variables");
    if (
      type === "Exit"
        ? next || no
        : !next || (conditions.includes(type) ? !no || next === no : !!no)
    )
      throw Error("Connect all outputs on " + type);
    for (const target of [next, no]) if (target) visit(find(steps, target));
    stack.delete(id);
  }
  visit(roots[0]);
  if (seen.size !== steps.length)
    throw Error("Remove duplicate or unreachable nodes");
  return roots[0];
}
export function saveJourney(db: Store, input: unknown) {
  const w = schema.parse(input);
  if (w.active) check(w.steps, db);
  const old = db.workflows.find((x) => x.id === w.id);
  db.workflows = [
    {
      id: w.id,
      name: w.name,
      active: w.active,
      versions: [...(old?.versions ?? []), w.steps],
    },
    ...db.workflows.filter((x) => x.id !== w.id),
  ];
}
export function triggered(db: Store, p: Profile, t: Step) {
  switch (t.type) {
    case "Cart abandoned":
      return p.open;
    case "Customer registered":
      return db.now - p.joined <= 7 * day;
    case "Order completed":
      return !!p.count;
    case "Customer inactive":
      return p.days !== null && p.days >= Number(t.value);
    case "Product back in stock":
      return p.tags.includes(t.value);
    case "Customer enters segment":
      return matches(p, find(db.segments, t.value).rule, db);
    default:
      return false;
  }
}
export function enroll(db: Store, input: unknown) {
  const { workflow, customer } = z
      .object({ workflow: id, customer: id.optional() })
      .parse(input),
    w = find(db.workflows, workflow),
    version = w.versions.length,
    t = check(w.versions[version - 1], db);
  if (!w.active) throw Error("Activate a workflow first");
  const enrolled = new Set(
    db.enrollments
      .filter((x) => x.workflow === workflow && x.version === version)
      .map((x) => x.customer),
  );
  const candidates = profiles(db)
    .filter(
      (p) =>
        (!customer || p.id === customer) &&
        !enrolled.has(p.id) &&
        triggered(db, p, t),
    )
    .slice(0, 25);
  if (!candidates.length)
    throw Error("No new matching customers for this version");
  for (const { id: customer } of candidates) {
    const enrollment = uid();
    db.enrollments.unshift({
      id: enrollment,
      workflow,
      customer,
      version,
      log: [],
      done: false,
      at: db.now,
    });
    enqueue(db, {
      workflow,
      customer,
      due: db.now,
      enrollment,
      node: t.id,
      key: enrollment + t.id,
    });
  }
}
export function stepJourney(db: Store, j: Job, p: Profile) {
  const w = find(db.workflows, j.workflow!),
    e = find(db.enrollments, j.enrollment!),
    steps = w.versions[e.version - 1];
  if (!w.active || e.done) return;
  let cursor = j.node!;
  for (let i = 0; i < steps.length; i++) {
    const node = find(steps, cursor),
      { type, value } = node;
    let yes = true;
    const c = find(db.customers, p.id);
    let detail = "";
    switch (type) {
      case "Exit":
        e.done = true;
        e.log.push("Exit");
        return;
      case "Wait hours":
      case "Wait until": {
        const due =
          type === "Wait hours"
            ? db.now + Number(value) * hour
            : Math.max(db.now, Date.parse(value));
        enqueue(db, {
          workflow: w.id,
          customer: p.id,
          enrollment: e.id,
          node: node.next,
          key: e.id + node.next,
          due,
        });
        e.log.push(type + " · " + value);
        return;
      }
      case "Order completed?":
        yes = p.count > 0;
        break;
      case "Customer purchased?":
        yes =
          !!p.last &&
          p.last >=
            (steps.some((x) => x.type === "Cart abandoned")
              ? (p.cart?.at ?? e.at)
              : e.at);
        break;
      case "Customer eligible?":
        yes = !exclusion(db, p, "WhatsApp");
        break;
      case "Customer clicked?":
        yes = p.events.some((x) => x.kind === "Clicked" && x.at >= e.at);
        break;
      case "Cart value above threshold?":
        yes = p.open && p.cart!.gross > Number(value) * 100;
        break;
      case "Customer opted out?":
        yes = p.suppressed || !p.consent.includes("WhatsApp");
        break;
      case "Customer belongs to segment?":
        yes = matches(p, find(db.segments, value).rule, db);
        break;
      case "Branch":
        yes = c.tags.includes(value);
        break;
      case "Percentage split":
        yes = hash(w.id + p.id + node.id) * 100 < Number(value);
        break;
      case "Apply tag":
        p.tags = c.tags = [...new Set([...c.tags, value])];
        break;
      case "Remove tag":
        p.tags = c.tags = c.tags.filter((x) => x !== value);
        break;
      case "Assign variant":
        e.arm = value === "B" ? "B" : "A";
        break;
      case "Create reminder":
        detail = " · " + value;
        db.reminders ??= [];
        db.reminders.push({
          id: uid(),
          customer: p.id,
          at: db.now,
          text: value,
        });
        break;
      case "Send WhatsApp":
      case "Send email": {
        const channel = type === "Send email" ? "Email" : "WhatsApp",
          reason =
            exclusion(db, p, channel) ||
            (steps.some((x) => x.type === "Cart abandoned") && !p.open
              ? "Cart closed"
              : "");
        if (reason) {
          detail = " · Skipped: " + reason;
          break;
        }
        const campaign = uid(),
          r = {
            id: uid(),
            campaign,
            customer: p.id,
            arm: e.arm ?? ("A" as const),
            at: db.now,
            message: "",
            cost: 0,
            reason: "",
          };
        db.campaigns.unshift({
          ...draft(db.settings, campaign),
          name: w.name + " · " + type,
          objective: "Customer retention",
          channel,
          a: value,
          experiment: false,
          approved: true,
          status: "Completed",
          created: db.now,
          start: db.now,
          aiCost: 0,
        });
        db.recipients.push(r);
        const result = simulation.send(
          db,
          r,
          channel,
          render(value, p, db),
          w.id + e.version + node.id,
        );
        simulatePurchase(
          db,
          p,
          r,
          result,
          `${db.seed}:${w.id}:${e.version}:${node.id}:${p.id}`,
        );
        p = find(profiles(db), p.id);
        break;
      }
    }
    e.log.push(
      type + (conditions.includes(type) ? (yes ? " · Yes" : " · No") : detail),
    );
    cursor = yes ? node.next : node.no;
  }
}
export function presets(db: Store, id: () => string) {
  function flow(name: string, lines: string[]) {
    const steps = lines.map((line, i) => {
      const [type, value = "", flag] = line.split("|"),
        last = String(lines.length - 1),
        next = String(i + 1);
      return {
        id: String(i),
        type,
        value,
        x: 240 + (i % 2) * 40,
        y: i * 112,
        next: type === "Exit" ? "" : flag === "exit" ? last : next,
        no: conditions.includes(type) ? (flag === "exit" ? next : last) : "",
      };
    });
    return { name, id: id(), versions: [steps], active: false };
  }
  return [
    flow("Abandoned cart recovery", [
      "Cart abandoned",
      "Wait hours|2",
      "Customer purchased?||exit",
      "Customer eligible?",
      "Send WhatsApp|Hi {{first_name}}, revisit your {{product_name}} at {{store_name}}.",
      "Wait hours|24",
      "Customer purchased?||exit",
      "Customer eligible?",
      "Send WhatsApp|Any questions about your cart, {{first_name}}?",
      "Exit",
    ]),
    flow("Customer reactivation", [
      "Customer inactive|60",
      "Order completed?",
      "Customer eligible?",
      "Send WhatsApp|Hi {{first_name}}, explore what’s new at {{store_name}}.",
      "Wait hours|72",
      "Customer purchased?||exit",
      "Send WhatsApp|We’d love to welcome you back, {{first_name}}.",
      "Exit",
    ]),
    flow("Post-purchase engagement", [
      "Order completed",
      "Wait hours|168",
      "Customer eligible?",
      "Send WhatsApp|How was your recent purchase, {{first_name}}?",
      "Exit",
    ]),
    flow("Cross-selling", [
      "Order completed",
      "Wait hours|48",
      "Customer eligible?",
      "Send WhatsApp|Pair your recent purchase with our accessories, {{first_name}}.",
      "Exit",
    ]),
    flow("VIP customer engagement", [
      "Customer enters segment|" + db.segments[2].id,
      "Customer eligible?",
      "Send WhatsApp|Hi {{first_name}}, explore your loyalty benefits at {{store_name}}.",
      "Exit",
    ]),
  ];
}
