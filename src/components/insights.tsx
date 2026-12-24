"use client";
import { useState } from "react";
import Link from "next/link";
import { health, evidence } from "@/lib/insights";
import { useWorkspace } from "./context";
import { Panel, Action, Table, Select } from "./ui/common";
import { Button } from "./ui/button";
export function Insights() {
  const { db, people, when, save, groq, api, notify } = useWorkspace(),
    [view, set] = useState("Open"),
    [summary, show] = useState(""),
    items = evidence(db, people),
    rows = items.filter((i) => (db.insights[i.title] || "Open") === view);
  return (
    <>
      <div className="row between">
        <h1>AI insights</h1>
        <Select
          label="Status"
          value={view}
          options={["Open", "Saved", "Dismissed", "Investigated"]}
          onChange={set}
        />
      </div>
      <Panel
        title={groq ? "Groq analysis" : "Mock AI · Rules-based observations"}
      >
        <p>
          Evidence uses simulated records. Recommendations are hypotheses for
          testing.
        </p>
        {groq && (
          <Button
            onClick={async () => {
              try {
                const result = (await api("ai/insights", {
                  brief: items.map((x) => x.metric).join("; "),
                })) as { summary: string; action: string };
                show(result.summary + " " + result.action);
              } catch {
                notify("Unable to summarize evidence");
              }
            }}
          >
            Summarize evidence
          </Button>
        )}
        <p>{summary}</p>
      </Panel>
      <div className="tiles">
        {!rows.length && <p>No insights in this view.</p>}
        {rows.map((i) => (
          <Panel
            key={i.title}
            title={i.title}
            extra={<span className="badge">{i.priority}</span>}
          >
            <div className="stack">
              <b>{i.metric}</b>
              <p>
                {i.segment} · {i.action}
              </p>
              <p>Hypothesis: {i.hypothesis}</p>
              {i.campaign && (
                <Link
                  className="link"
                  href={"/dashboard/campaigns/" + i.campaign}
                >
                  {db.campaigns.find((c) => c.id === i.campaign)?.name}
                </Link>
              )}
              <div className="row">
                <Action
                  to={"/dashboard/copilot?goal=" + encodeURIComponent(i.action)}
                >
                  Create campaign
                </Action>
                <Action
                  secondary
                  to={
                    "/dashboard/campaigns/new?segment=" +
                    (db.segments.find((x) => x.name === i.segment)?.id ?? "") +
                    "&hypothesis=" +
                    encodeURIComponent(i.hypothesis)
                  }
                >
                  Experiment
                </Action>
              </div>
              <div className="row">
                {Object.entries({
                  Saved: "Save",
                  Dismissed: "Dismiss",
                  Investigated: "Investigated",
                  Open: "Reopen",
                })
                  .filter(
                    ([v]) => v !== view && !(v === "Open" && view === "Open"),
                  )
                  .map(([status, label]) => (
                    <button
                      className="link text-xs"
                      key={status}
                      onClick={() =>
                        save("insight", { title: i.title, status })
                      }
                    >
                      {label}
                    </button>
                  ))}
              </div>
            </div>
          </Panel>
        ))}
      </div>
      <Panel title="Customer engagement health">
        <p>
          Rolling cap: {db.settings.cap} sends / 7 days. Flag{" "}
          {db.settings.fatigue} consecutive unopened messages in 30 days,
          declining reads, overlapping campaigns and recent opt-outs.
        </p>
        <Table
          items={people}
          search={(c) => c.name + health(db, c)[0]}
          columns={{
            Customer: (c) => (
              <Link className="link" href={"/dashboard/customers/" + c.id}>
                {c.name}
              </Link>
            ),
            Status: (c) => health(db, c)[0],
            "7 days": (c) => c.week,
            "30 days": (c) => c.month,
            Engaged: (c) => when(c.interaction?.at),
            Recommendation: (c) => health(db, c)[1],
          }}
        />
      </Panel>
    </>
  );
}
