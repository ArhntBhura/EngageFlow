import {
  date,
  money,
  type Store,
  type Draft,
  template,
  campaign,
  find,
  day,
} from "./model";
import type { Profile } from "./customers";
import { validate, quiet } from "./segments";
export const variables = [
  "first_name",
  "product_name",
  "cart_value",
  "discount_code",
  "discount_percentage",
  "order_count",
  "last_purchase_date",
  "store_name",
  "offer_expiry",
];
export function validBody(body: string) {
  return !/[{}]/.test(
    body.replace(/{{(\w+)}}/g, (m, k) => (variables.includes(k) ? "" : m)),
  );
}
export function checkOffer(d: Draft) {
  const variants = d.experiment
    ? ([
        [d.a, 0],
        [d.b, d.discount],
      ] as const)
    : ([[d.a, d.discount]] as const);
  for (const [body, allowed] of variants) {
    const message = body + " " + d.cta;
    if (
      !allowed &&
      /{{(discount_percentage|discount_code|offer_expiry)}}/.test(message)
    )
      throw Error(
        "Discount variables require a configured offer. In an experiment, use them only in B.",
      );
    for (const match of message.matchAll(/(\d+(?:\.\d+)?)\s*%/g)) {
      if (Number(match[1]) !== allowed)
        throw Error(
          `The message advertises ${match[1]}%. This variant has a ${allowed}% discount.`,
        );
    }
  }
}
export function render(
  body: string,
  c: Profile | undefined,
  db: Store,
  d?: Draft,
) {
  const s = db.settings,
    discount = d?.discount ?? 0,
    values = [
      c?.name.split(" ")[0] || "there",
      c?.product?.name || "favourite items",
      c?.cart ? money(c.cart.gross, s.currency) : "your items",
      discount ? "NEST" + discount : "—",
      discount + "%",
      String(c?.count ?? 0),
      date(c?.last, s.zone),
      s.name,
      discount && d ? date((d.start || db.now) + d.window * day, s.zone) : "—",
    ];
  return body.replace(
    /{{(\w+)}}/g,
    (_, k) => values[variables.indexOf(k)] ?? "—",
  );
}
export function saveTemplate(db: Store, input: unknown) {
  const t = template.parse(input);
  if (!validBody(t.body)) throw Error("Unknown variable or invalid syntax");
  db.templates = [t, ...db.templates.filter((x) => x.id !== t.id)];
}
export function saveDraft(db: Store, input: unknown) {
  const d = campaign.parse(input),
    s = db.settings;
  const old = db.campaigns.find((x) => x.id === d.id);
  if (old && old.status !== "Draft") throw Error("Only drafts can be edited");
  validate(d.rule);
  quiet(db.now, d.zone, d.quiet, d.wake);
  if (d.segment) find(db.segments, d.segment);
  d.exclude.forEach((id) => find(db.segments, id));
  if (![d.a, d.b, d.cta].every(validBody))
    throw Error("Check template variables");
  if (d.discount > s.discount)
    throw Error(`Maximum discount is ${s.discount}%`);
  if (
    d.experiment &&
    (!d.b.trim() ||
      d.control <= 0 ||
      d.split <= 0 ||
      d.split + d.control >= 100)
  )
    throw Error(
      "Use positive allocations for control, A and B and write both variants",
    );
  db.campaigns = [
    {
      ...d,
      approved: false,
      status: "Draft",
      aiCost: s.ai,
      created: old?.created ?? db.now,
    },
    ...db.campaigns.filter((x) => x.id !== d.id),
  ];
}
export const tones = [
    "Professional",
    "Friendly",
    "Conversational",
    "Minimal",
    "Premium",
  ],
  languages = ["English", "Hindi", "Hinglish"];
export function suggestions(d: Draft, tone: string, lang: string) {
  const greeting =
      ["Dear", "Hi", "Hey", "Hello", "Welcome"][tones.indexOf(tone)] ?? "Hi",
    cart = d.objective === "Cart recovery",
    topic = {
      "Cart recovery": "revisit your cart at {{store_name}}",
      "Back-in-stock notification": "check availability for {{product_name}}",
      "Customer reactivation":
        "see what’s new since your last visit to {{store_name}}",
      "Customer retention": "explore your benefits at {{store_name}}",
      "Repeat purchase": "shop your favourites again at {{store_name}}",
      "Seasonal promotion": "browse this season’s edit at {{store_name}}",
      "Product launch": "explore the latest collection at {{store_name}}",
      "Cross-selling": "discover accessories to pair with your recent order",
      Upselling: "explore premium styles at {{store_name}}",
    }[d.objective],
    deal = d.discount
      ? " Use {{discount_code}} for {{discount_percentage}} off."
      : "";
  if (lang === "Hindi")
    return {
      a: `नमस्ते {{first_name}}, {{store_name}} पर ${cart ? "अपना कार्ट" : "नए उत्पाद"} देखें।`,
      b:
        "{{first_name}}, {{store_name}} पर फिर से आपका स्वागत है।" +
        (d.discount
          ? " {{discount_percentage}} छूट के लिए {{discount_code}} लगाएँ।"
          : ""),
    };
  if (lang === "Hinglish")
    return {
      a: `${greeting} {{first_name}}, {{store_name}} par ${cart ? "apna cart" : "naye styles"} dekhein.`,
      b: `{{first_name}}, aapke liye {{store_name}} ki collection.${deal}`,
    };
  return {
    a: `${greeting} {{first_name}}, ${topic}.`,
    b: `{{first_name}}, ready to ${topic}?${deal}`,
  };
}
