"use client";
import Link from "next/link";
import { experiment, outcomes, pct } from "@/lib/experiments";
import { useWorkspace } from "./context";
import { Panel, Action, Table } from "./ui/common";
import { Clock } from "./clock";
export function Experiments({ id }: { id?: string }) {
  const { db, cash } = useWorkspace(),
    idx = outcomes(db),
    rows = db.campaigns
      .filter((c) => c.experiment)
      .map((c) => ({ c, ...experiment(db, c, idx) })),
    row = rows.find((x) => x.c.id === id);
  if (!row)
    return (
      <>
        <div className="row between">
          <h1>Experiments</h1>
          <Action to="/dashboard/campaigns/new">New experiment</Action>
        </div>
        <Panel title="Controlled campaigns">
          <Table
            items={rows}
            search={(r) => r.c.name}
            columns={{
              Campaign: (r) => (
                <Link
                  className="link"
                  href={"/dashboard/experiments/" + r.c.id}
                >
                  {r.c.name}
                </Link>
              ),
              Status: (r) => r.status,
              Treatment: (r) => r.t.n,
              Control: (r) => r.control.n,
              Lift: (r) => pct(r.delta?.lift ?? null),
              "Incremental revenue": (r) =>
                r.delta ? cash(r.delta.revenue) : "—",
            }}
          />
        </Panel>
        <Clock />
      </>
    );
  const { arms, c, status, delta, t } = row;
  return (
    <>
      <div className="row between">
        <h1>{c.name}</h1>
        <span className="badge">{status}</span>
      </div>
      <Panel title={c.hypothesis}>
        <p>
          {c.metric} · Secondary: {c.secondary} · Guardrail: {c.guardrail} ·{" "}
          {c.window} days
        </p>
        <p>
          Target split: {c.control}% holdout · {c.split}% A ·{" "}
          {100 - c.control - c.split}% B
        </p>
        <p>
          A: {c.a}
          <br />
          B: {c.b}
        </p>
      </Panel>
      <Panel title="Assignment and outcomes">
        <Table
          items={arms}
          columns={{
            Arm: (r) => r.arm,
            Assigned: (r) => r.n,
            Delivered: (r) => r.delivered,
            Purchasers: (r) => r.purchasers,
            Conversion: (r) => pct(r.rate),
            "95% CI": (r) => r.ci?.map(pct).join(" – ") ?? "—",
            "Net / assigned": (r) => (r.rpc === null ? "—" : cash(r.rpc)),
            "Contribution / assigned": (r) =>
              r.contribution === null ? "—" : cash(r.contribution),
            "Opt-out": (r) => pct(r.unsub),
            Overlap: (r) => r.overlap,
          }}
        />
      </Panel>
      <Panel title="Estimated incrementality vs. control">
        <Table
          items={arms.slice(1)}
          columns={{
            Arm: (r) => r.arm,
            "Absolute lift": (r) => pct(r.delta?.lift ?? null),
            "95% difference interval": (r) =>
              r.delta ? pct(r.delta.lower) + " to " + pct(r.delta.upper) : "—",
            "Relative lift": (r) => pct(r.delta?.relative ?? null),
            Orders: (r) => r.delta?.orders.toFixed(1) ?? "—",
            Revenue: (r) => (r.delta ? cash(r.delta.revenue) : "—"),
            Contribution: (r) => (r.delta ? cash(r.delta.profit) : "—"),
            ROI: (r) => pct(r.delta?.roi ?? null),
          }}
        />
        <p className="mt-4">
          Analysis follows original assignment, including failed delivery.
          Overlap counts customers exposed to other campaigns. Aim for at least
          100 per arm and plan sample size for a meaningful effect. Small
          samples, open windows or intervals spanning zero are insufficient
          evidence of a conversion improvement. Intervals are exploratory and
          unadjusted for multiple comparisons.
        </p>
      </Panel>
      <Panel title="Treatment economics">
        <div className="tiles">
          {Object.entries({
            "Gross sales": t.gross,
            Discounts: t.discount,
            Refunds: t.refund,
            "Net revenue": t.revenue,
            "Cost of goods": t.cogs,
            Messaging: t.messaging,
            "Estimated AI": t.ai,
            "Campaign investment": t.investment,
          }).map(([k, v]) => (
            <div key={k}>
              {k} · <b>{cash(v)}</b>
            </div>
          ))}
        </div>
        <p>
          Break-even incremental conversion: {pct(delta?.breakEven ?? null)} ·
          COGS assumed at {db.settings.cogs}% of net revenue. ROI divides
          incremental contribution by messaging and AI spend. Discounts already
          reduce net sales.
        </p>
      </Panel>
      <Clock />
    </>
  );
}
