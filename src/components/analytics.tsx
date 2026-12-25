"use client";
import { useState } from "react";
import Link from "next/link";
import {
  AreaChart,
  Area,
  CartesianGrid,
  Tooltip,
  XAxis,
  YAxis,
  ResponsiveContainer,
  Legend,
  BarChart,
  Bar,
} from "recharts";
import { formatInTimeZone, fromZonedTime } from "date-fns-tz";
import { Download, Sparkles } from "lucide-react";
import { day, channels, objectives } from "@/lib/model";
import { matches } from "@/lib/segments";
import { categories } from "@/lib/customers";
import { report } from "@/lib/analytics";
import { pct, ratio } from "@/lib/experiments";
import { useWorkspace } from "./context";
import { Panel, Action, Table } from "./ui/common";
import { Button } from "./ui/button";
import { Range, Create } from "./shell";
import { Clock } from "./clock";
import { Stats } from "./stats";
const colors = ["#0d9488", "#8b71e0", "#3282e3", "#ed9224"];
function Chart({
  data,
  keys,
  area = false,
}: {
  data: object[];
  keys: string[];
  area?: boolean;
}) {
  const grid = (
    <>
      <CartesianGrid vertical={false} strokeDasharray="4 4" />
      <XAxis dataKey="name" tickLine={false} axisLine={false} minTickGap={20} />
      <YAxis
        width={62}
        tickFormatter={(v) =>
          Intl.NumberFormat("en", { notation: "compact" }).format(v)
        }
        axisLine={false}
        tickLine={false}
      />
      <Tooltip />
      <Legend />
    </>
  );
  return (
    <div className="text-xs h-64">
      <ResponsiveContainer width="100%" height="100%" minWidth={0}>
        {area ? (
          <AreaChart data={data}>
            {grid}
            {keys.map((k, i) => (
              <Area
                isAnimationActive={false}
                type="monotone"
                dataKey={k}
                key={k}
                strokeWidth={2.4}
                fillOpacity={0.09}
                stroke={colors[i]}
                fill={colors[i]}
              />
            ))}
          </AreaChart>
        ) : (
          <BarChart data={data}>
            {grid}
            {keys.map((k, i) => (
              <Bar dataKey={k} key={k} fill={colors[i]} radius={[4, 4, 0, 0]} />
            ))}
          </BarChart>
        )}
      </ResponsiveContainer>
    </div>
  );
}
function csv(rows: Record<string, unknown>[]) {
  if (!rows.length) return;
  const cell = (v: unknown) => {
    const s = String(v ?? "");
    return (
      '"' +
      (typeof v === "string" && /^[=+@-]/.test(s) ? "'" : "") +
      s.replaceAll('"', '""') +
      '"'
    );
  };
  const url = URL.createObjectURL(
      new Blob(
        [
          [Object.keys(rows[0]), ...rows.map((r) => Object.values(r))]
            .map((row) => row.map(cell).join(","))
            .join("\n"),
        ],
        { type: "text/csv" },
      ),
    ),
    a = document.createElement("a");
  a.href = url;
  a.download = "engageflow-simulation.csv";
  a.click();
  URL.revokeObjectURL(url);
}
export default function Analytics({ full = false }: { full?: boolean }) {
  const { db, people, when, cash } = useWorkspace(),
    s = db.settings,
    local = (at: number) => formatInTimeZone(at, s.zone, "yyyy-MM-dd"),
    [range, set] = useState("Last 30 days"),
    [start, a] = useState(local(db.now - 29 * day)),
    [end, b] = useState(local(db.now)),
    [filters, filter] = useState<Record<string, string>>({}),
    custom = range === "Custom range",
    to = fromZonedTime(custom ? end : local(db.now), s.zone).getTime() + day,
    from = custom
      ? fromZonedTime(start, s.zone).getTime()
      : to - (parseInt(range.split(" ")[1]) || 1) * day,
    valid = from < to && to - from <= 366 * day;
  const results = valid
    ? [
        report(db, people, { from, to, ...filters }),
        report(db, people, { from: 2 * from - to, to: from, ...filters }),
      ]
    : null;
  const heading = (
    <div className="row between">
      <h1>{full ? "Analytics" : "Overview"}</h1>
      <div className="row">
        <Range value={range} change={set} />
        {custom && (
          <>
            <input
              aria-label="From"
              type="date"
              value={start}
              onChange={(e) => a(e.target.value)}
            />
            <input
              aria-label="To"
              type="date"
              value={end}
              onChange={(e) => b(e.target.value)}
            />
          </>
        )}
        {!full && <Create />}
      </div>
    </div>
  );
  if (!results)
    return (
      <>
        {heading}
        <p>Choose up to 366 days in chronological order.</p>
      </>
    );
  const [r, prev] = results,
    trend = r.trend.map((t) => ({
      ...t,
      name: formatInTimeZone(t.at, s.zone, "d MMM"),
      revenue: t.revenue / 100,
      attributed: t.attributed / 100,
      conversion: t.messages ? t.converted / t.messages : 0,
    })),
    funnel = Object.entries({
      Sent: r.sent,
      Delivered: r.delivered,
      Read: r.read,
      Clicked: r.clicked,
      Converted: r.converted,
    }).map(([name, count]) => ({ name, count })),
    comparison = r.comparison;
  const stats = (
    [
      ["Total revenue", "revenue", "revenue"],
      ["Attributed revenue", "attributed", "attributed"],
      ["Conversion rate", "conversion", "conversion"],
      ["Active customers", "active", "active"],
      ["Est. incremental revenue", "incremental"],
      ["Recovered carts", "recovered"],
      ["Messaging spend", "spend"],
      ["Campaign ROI", "roi"],
    ] as const
  ).map(([name, k, series]) => {
    const v = r[k],
      p = prev[k];
    return {
      name,
      value:
        v === null || (k === "incremental" && !r.testCount)
          ? "—"
          : ["roi", "conversion"].includes(k)
            ? pct(v)
            : ["active", "recovered"].includes(k)
              ? v.toLocaleString()
              : cash(v),
      change: p && v !== null ? ((v - p) * 100) / Math.abs(p) : undefined,
      points: series ? trend.map((t) => t[series]).slice(-30) : undefined,
    };
  });
  const segments = db.segments.map((seg) => {
    const list = people.filter((p) => matches(p, seg.rule, db));
    return {
      name: seg.name,
      customers: list.length,
      orders: list.reduce(
        (n, p) =>
          n +
          p.orders.filter((o) => !o.cancelled && o.at >= from && o.at < to)
            .length,
        0,
      ),
    };
  });
  return (
    <>
      {heading}
      {full && (
        <Panel>
          <div className="row items-end">
            {Object.entries({
              campaign: db.campaigns,
              segment: db.segments,
              channel: channels,
              objective: objectives,
              variant: ["Control", "A", "B"],
            }).map(([k, list]) => (
              <label key={k}>
                {k}
                <select
                  className="max-w-48"
                  onChange={(e) => filter({ ...filters, [k]: e.target.value })}
                >
                  <option value="">All</option>
                  {list.map((x) =>
                    typeof x === "string" ? (
                      <option key={x}>{x}</option>
                    ) : (
                      <option key={x.id} value={x.id}>
                        {x.name}
                      </option>
                    ),
                  )}
                </select>
              </label>
            ))}
            <Button
              variant="outline"
              disabled={!comparison.length}
              onClick={() =>
                csv(
                  comparison.map((x) => ({
                    ...x,
                    currency: s.currency,
                    ...Object.fromEntries(
                      (
                        [
                          "gross",
                          "discount",
                          "refund",
                          "revenue",
                          "messaging",
                          "ai",
                          "cogs",
                          "attributedContribution",
                        ] as const
                      ).map((k) => [k, x[k] / 100]),
                    ),
                  })),
                )
              }
            >
              <Download />
              Export CSV
            </Button>
          </div>
        </Panel>
      )}
      <Stats stats={stats.slice(0, 4)} />
      <div className="grid gap-5 lg:grid-cols-[1.8fr_1fr]">
        <Panel title={"Revenue overview · " + s.currency}>
          <Chart data={trend} keys={["revenue", "attributed"]} area />
        </Panel>
        {full ? (
          <Panel title="Conversion funnel">
            <Chart data={funnel} keys={["count"]} />
          </Panel>
        ) : (
          <Panel
            title={
              <span className="row">
                <Sparkles className="text-primary" />
                AI insights
              </span>
            }
          >
            <div className="stack">
              <div className="rounded-xl bg-teal-50 p-4">
                <b>Cart recovery opportunity</b>
                <p className="my-2">
                  {people.filter((p) => p.open).length} customers have an open
                  cart. Test a reminder against a holdout.
                </p>
                <Link
                  className="link"
                  href="/dashboard/copilot?goal=Recover%20abandoned%20carts"
                >
                  Create campaign →
                </Link>
              </div>
              <p>
                {people.filter((p) => p.stage === "At-risk customers").length}{" "}
                customers are in the at-risk lifecycle stage.
              </p>
              <Link className="link" href="/dashboard/insights">
                View insights →
              </Link>
            </div>
          </Panel>
        )}
      </div>
      <Stats stats={stats.slice(4)} />
      <p className="text-xs">
        Simulated data · Change vs. previous equal period. {s.model} credit over{" "}
        {s.window} days is observational. Incremental revenue and ROI compare
        assigned groups for experiments started in the period, including open
        windows. A dash indicates insufficient data.
      </p>
      <Panel
        title="Campaign performance"
        extra={
          !full && (
            <Action secondary to="/dashboard/analytics">
              Analytics
            </Action>
          )
        }
      >
        <Table
          items={comparison}
          size={5}
          search={(x) => x.name}
          columns={{
            Campaign: (x) => (
              <Link className="link" href={"/dashboard/campaigns/" + x.id}>
                {x.name}
              </Link>
            ),
            Channel: (x) => x.channel,
            Sent: (x) => x.messages,
            Conversions: (x) => x.conversions,
            Rate: (x) => pct(x.rate),
            Attributed: (x) => cash(x.revenue),
            Lift: (x) => pct(x.lift),
          }}
        />
      </Panel>
      {full && (
        <>
          <Panel title="Delivery metrics">
            <div className="tiles">
              {Object.entries({
                Campaigns: comparison.length,
                "Unique recipients": r.unique,
                Sent: r.sent,
                Delivered: r.delivered,
                Read: r.read,
                Clicks: r.clicked,
                Conversions: r.converted,
                "Delivery / sent": pct(ratio(r.delivered, r.sent)),
                "Reads / delivered": pct(ratio(r.read, r.delivered)),
                "Clicks / delivered": pct(ratio(r.clicked, r.delivered)),
                "Opt-outs / delivered": pct(ratio(r.unsub, r.delivered)),
                "Attributed / recipient": r.unique
                  ? cash(r.attributed / r.unique)
                  : "—",
                "Incremental contribution": r.testCount ? cash(r.profit) : "—",
              }).map(([k, v]) => (
                <span key={k}>
                  {k}: <b>{v}</b>
                </span>
              ))}
            </div>
            <p className="mt-4">
              Conversion rate divides distinct campaign–customer pairs with both
              a send and a credited order in the period by sends. Revenue uses
              order dates. Delivery counts events. Campaign, channel, objective
              and variant filters restrict sales to credited orders. Segment
              membership is current. Lifecycle and segment charts describe the
              workspace.
            </p>
          </Panel>
          <Panel title="Attributed contribution">
            <p className="mb-4">
              Click-credited sales less discounts, refunds, estimated goods
              cost, messaging and AI costs. Use randomized experiments to
              estimate incremental profit.
            </p>
            <Table
              items={comparison}
              size={6}
              columns={{
                Campaign: (x) => x.name,
                Gross: (x) => cash(x.gross),
                Discount: (x) => cash(x.discount),
                Refunds: (x) => cash(x.refund),
                Net: (x) => cash(x.revenue),
                COGS: (x) => cash(x.cogs),
                Messaging: (x) => cash(x.messaging),
                AI: (x) => cash(x.ai),
                Contribution: (x) => cash(x.attributedContribution),
              }}
            />
          </Panel>
          <div className="cols">
            <Panel title="Channel performance">
              <Chart data={r.channels} keys={["assigned", "converted"]} />
            </Panel>
            <Panel title="Variants · click attribution">
              <Chart data={r.variants} keys={["assigned", "converted"]} />
            </Panel>
            <Panel title="Cart recovery and repeat purchases">
              <Chart data={trend} keys={["recovered", "repeat"]} area />
            </Panel>
            <Panel title="Lifecycle movement">
              <Chart
                data={categories.map((name) => ({
                  name,
                  current: people.filter((p) => p.stage === name).length,
                  prior: people.filter((p) => p.prior === name).length,
                }))}
                keys={["current", "prior"]}
              />
            </Panel>
          </div>
        </>
      )}
      <div className="cols">
        <Panel title="Segment distribution">
          <Chart data={segments} keys={["customers", "orders"]} />
        </Panel>
        <Panel title="Opt-out events">
          <Chart area data={trend} keys={["optOut"]} />
        </Panel>
        {!full && (
          <>
            <Panel title="Conversion funnel">
              <Chart data={funnel} keys={["count"]} />
            </Panel>
            <Panel title="Recent activity">
              <Table
                items={[...r.events].sort((a, b) => b.at - a.at).slice(0, 5)}
                columns={{
                  Campaign: (e) =>
                    db.campaigns.find((c) => c.id === e.campaign)?.name,
                  Event: (e) => e.kind,
                  Time: (e) => when(e.at, true),
                }}
              />
            </Panel>
          </>
        )}
      </div>
      <Panel title="Scheduled campaigns">
        <Table
          items={db.campaigns.filter((c) => c.status === "Scheduled")}
          columns={{
            Campaign: (c) => c.name,
            Start: (c) => when(c.start, true),
          }}
        />
      </Panel>
      <Clock />
    </>
  );
}
