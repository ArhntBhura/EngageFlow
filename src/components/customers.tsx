"use client";
import { matches } from "@/lib/segments";
import Link from "next/link";
import { useState } from "react";
import { categories, strategies, type Profile } from "@/lib/customers";
import { channels, find } from "@/lib/model";
import { Panel, Select, Table, Action } from "./ui/common";
import { Button } from "./ui/button";
import { useWorkspace } from "./context";
export function Customers({ id }: { id?: string }) {
  const { people, cash, when, db } = useWorkspace(),
    [stage, set] = useState("All customers"),
    [channel, filter] = useState("Any consent"),
    [sort, order] = useState("Recent activity");
  if (id) {
    const c = people.find((p) => p.id === id);
    return c ? <Customer c={c} /> : <p>Customer not found</p>;
  }
  const rows = people
    .filter(
      (c) =>
        (stage === "All customers" || c.stage === stage) &&
        (channel === "Any consent" ||
          (channel === "No consent"
            ? !c.consent.length
            : c.consent.some((x) => x === channel))),
    )
    .sort((a, b) =>
      sort === "Recent activity"
        ? b.active - a.active
        : sort === "Highest spend"
          ? b.spend - a.spend
          : b.count - a.count,
    );
  return (
    <>
      <h1>Customers</h1>
      <Panel
        title={`${rows.length.toLocaleString()} customers`}
        extra={
          <div className="row">
            <Select
              label="Lifecycle"
              options={["All customers", ...categories]}
              value={stage}
              onChange={set}
            />
            <Select
              label="Channel"
              options={["Any consent", ...channels, "No consent"]}
              value={channel}
              onChange={filter}
            />
            <Select
              label="Sort by"
              options={["Recent activity", "Highest spend", "Most purchases"]}
              value={sort}
              onChange={order}
            />
          </div>
        }
      >
        <Table
          items={rows}
          search={(c) =>
            [c.name, c.city, c.email, c.phone, ...c.tags].join(" ")
          }
          columns={{
            Customer: (c) => (
              <Link className="link" href={"/dashboard/customers/" + c.id}>
                {c.name}
                <p>{c.email}</p>
              </Link>
            ),
            Status: (c) =>
              c.suppressed
                ? "Suppressed"
                : c.consent.length
                  ? "Subscribed"
                  : "Opted out",
            Lifecycle: (c) => c.stage,
            Orders: (c) => c.count,
            Lifetime: (c) => cash(c.spend),
            "Last active": (c) => when(c.active),
            Language: (c) => c.language,
            Consent: (c) => c.consent.join(", "),
            Tags: (c) => c.tags.join(", "),
          }}
        />
      </Panel>
      <Panel title="RFM analysis">
        <p
          title={`Gain a recency point for each cutoff met or beaten in days: ${db.settings.thresholds[0].join(", ")}. Gain frequency and monetary points for reaching ${db.settings.thresholds[1].join(", ")} purchases and ${db.settings.thresholds[2].join(", ")} ${db.settings.currency} respectively.`}
        >
          Recency in days, purchase frequency and net spend over{" "}
          {db.settings.rfm} days. Scores range from 1 to 5. Movement compares
          membership with 30 days ago.
        </p>
        <Table
          items={categories.map((name, i) => ({
            name,
            i,
            list: people.filter((c) => c.stage === name),
          }))}
          columns={{
            Stage: (r) => (
              <span
                className="underline decoration-dotted underline-offset-4"
                title={
                  [
                    "R, F and M are all at least 4.",
                    "R ≥ 3 and F ≥ 4, outside Champions.",
                    "R ≥ 3 and F = 3.",
                    "R = 5 and F ≤ 2.",
                    "R is 3 or 4 and F ≤ 2.",
                    "R = 2 and F ≥ 3.",
                    "R = 2 and F ≤ 2.",
                    "R = 1 with a previous purchase.",
                    "No completed orders.",
                  ][r.i]
                }
              >
                {r.name}
              </span>
            ),
            Customers: (r) => r.list.length,
            Movement: (r) =>
              r.list.length - people.filter((c) => c.prior === r.name).length,
            Revenue: (r) => cash(r.list.reduce((v, c) => v + c.monetary, 0)),
            AOV: (r) =>
              cash(
                r.list.reduce((v, c) => v + c.monetary, 0) /
                  (r.list.reduce((v, c) => v + c.frequency, 0) || 1),
              ),
            Frequency: (r) =>
              (
                r.list.reduce((v, c) => v + c.frequency, 0) /
                (r.list.length || 1)
              ).toFixed(2),
            Strategy: (r) => strategies[r.i],
            Action: (r) => (
              <Link
                href={
                  "/dashboard/campaigns/new?stage=" + encodeURIComponent(r.name)
                }
                className="link"
              >
                Create campaign
              </Link>
            ),
          }}
        />
      </Panel>
    </>
  );
}
function Customer({ c }: { c: Profile }) {
  const { db, when, cash, save } = useWorkspace();
  const change = (fields: object) =>
    save("customer", { id: c.id, ...fields }, "Preferences updated");
  return (
    <>
      <div>
        <Action to="/dashboard/customers" secondary>
          All customers
        </Action>
        <h1 className="mt-4">{c.name}</h1>
        <p>
          {c.email} · {c.phone} · {c.city}
        </p>
      </div>
      <div className="cols">
        <Panel title={c.stage}>
          <div className="stack">
            <b>
              {cash(c.spend)} lifetime · {c.count} orders · {cash(c.avg)}{" "}
              average
            </b>
            <p>
              First purchase {when(c.first)} · Last {when(c.last)}
              <br />
              RFM {c.score} · {c.frequency} orders in {db.settings.rfm} days
              <br />
              Tags: {c.tags.join(", ") || "None"}
            </p>
            <Select
              label="Preferred language"
              options={["English", "Hindi", "Hinglish"]}
              value={c.language}
              onChange={(language) => change({ language })}
            />
          </div>
        </Panel>
        <Panel title="Marketing preferences">
          <div className="stack">
            {channels.map((channel) => (
              <div className="row between" key={channel}>
                {channel}
                <Button
                  variant="outline"
                  onClick={() =>
                    change({ channel, allowed: !c.consent.includes(channel) })
                  }
                >
                  {c.consent.includes(channel) ? "Opt out" : "Opt in"} ·{" "}
                  {channel}
                </Button>
              </div>
            ))}
            <Button
              variant="danger"
              onClick={() => change({ suppressed: !c.suppressed })}
            >
              {c.suppressed ? "Remove suppression" : "Suppress all channels"}
            </Button>
          </div>
        </Panel>
      </div>
      <Panel title="Segments">
        {db.segments
          .filter((s) => matches(c, s.rule, db))
          .map((s) => s.name)
          .join(" · ") || "No memberships"}
      </Panel>
      <Panel title="Order history">
        <Table
          items={c.orders}
          columns={{
            Date: (o) => when(o.at),
            Product: (o) => find(db.products, o.product).name,
            Status: (o) =>
              o.cancelled ? "Cancelled" : o.refund ? "Refunded" : "Completed",
            Gross: (o) => cash(o.gross),
            Discount: (o) => cash(o.discount),
            Refund: (o) => cash(o.refund),
          }}
        />
      </Panel>
      <Panel title="Abandoned carts">
        {c.cart
          ? `${when(c.cart.at)} · ${c.product?.name} · ${cash(c.cart.gross)} · ${c.open ? "Open" : "Purchased since"}`
          : "No carts"}
      </Panel>
      <Panel title="Activity & consent history">
        <Table
          items={[
            ...c.history.map((h) => ({
              at: h.at,
              event: `${h.channel} · ${h.allowed ? "Granted" : "Declined"} · ${h.source}`,
            })),
            ...c.events.map((e) => ({
              at: e.at,
              event: `${db.campaigns.find((x) => x.id === e.campaign)?.name ?? "Journey"} · ${e.kind}`,
            })),
            ...c.orders.map((o) => ({
              at: o.at,
              event: "Order · " + cash(o.gross),
            })),
            { at: c.joined, event: "Registered" },
          ].sort((a, b) => b.at - a.at)}
          columns={{ Time: (t) => when(t.at, true), Event: (t) => t.event }}
        />
      </Panel>
    </>
  );
}
