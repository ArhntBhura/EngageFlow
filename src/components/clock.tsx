"use client";
import { useState } from "react";
import { Clock3 } from "lucide-react";
import { useWorkspace } from "./context";
import { Button } from "./ui/button";
import { Panel, Table, Action } from "./ui/common";
import type { Campaign } from "@/lib/model";
export function Clock() {
  const { db, when, save } = useWorkspace(),
    [hours, set] = useState(24);
  return (
    <Panel
      title={
        <span className="row">
          <Clock3 />
          Virtual time · {when(db.now, true)}
        </span>
      }
      extra={
        <span className="badge">
          {db.jobs.filter((j) => j.status === "Pending").length} pending
        </span>
      }
    >
      <div className="row">
        <Button
          disabled={db.paused}
          onClick={() => save("simulate", {}, "Due batch processed")}
        >
          Run due jobs
        </Button>
        <input
          className="w-20"
          type="number"
          min={1}
          aria-label="Hours"
          value={hours}
          onChange={(e) => set(+e.target.value)}
        />
        <Button
          disabled={db.paused || hours <= 0}
          variant="outline"
          onClick={() => save("simulate", { hours }, "Clock advanced")}
        >
          Advance {hours}h
        </Button>
        <Button
          variant="outline"
          onClick={() => save("simulate", { paused: !db.paused })}
        >
          {db.paused ? "Resume" : "Pause"} simulation
        </Button>
      </div>
      <details className="mt-3">
        <summary>
          Job history · {db.jobs.filter((j) => j.status === "Failed").length}{" "}
          failed
        </summary>
        <Table
          items={[...db.jobs].reverse()}
          columns={{
            Due: (j) => when(j.due, true),
            Status: (j) => j.status,
            Attempts: (j) => j.attempts,
            Error: (j) => j.error || "—",
            Job: (j) => j.key,
          }}
        />
      </details>
    </Panel>
  );
}
export function Execution({ c }: { c: Campaign }) {
  const { db, when, save, people, cash } = useWorkspace(),
    rows = db.recipients.filter((r) => r.campaign === c.id),
    events = db.events.filter((e) => e.campaign === c.id),
    names = new Map(people.map((p) => [p.id, p.name]));
  return (
    <>
      <div className="row">
        {Object.entries({
          Paused: "Pause",
          Running: "Resume",
          Cancelled: "Cancel",
          Archived: "Archive",
        })
          .filter(([status]) =>
            status === "Paused"
              ? ["Running", "Scheduled"].includes(c.status)
              : status === "Running"
                ? c.status === "Paused"
                : status === "Cancelled"
                  ? ["Running", "Scheduled", "Paused"].includes(c.status)
                  : ["Completed", "Cancelled"].includes(c.status),
          )
          .map(([status, label]) => (
            <Button
              key={status}
              variant="outline"
              onClick={() =>
                confirm(label + " campaign?") &&
                save("transition", { campaign: c.id, status })
              }
            >
              {label}
            </Button>
          ))}
        {c.experiment && (
          <Action to={"/dashboard/experiments/" + c.id}>
            Experiment results
          </Action>
        )}
      </div>
      <Clock />
      <Panel title="Simulated recipients">
        <Table
          items={rows}
          search={(r) => names.get(r.customer) ?? ""}
          columns={{
            Customer: (r) => names.get(r.customer),
            Arm: (r) => r.arm,
            Outcome: (r) =>
              r.reason ||
              (r.arm === "Control"
                ? "Holdout"
                : events.findLast((e) => e.customer === r.customer)?.kind),
            Cost: (r) => cash(r.cost),
            Message: (r) => r.message,
          }}
        />
      </Panel>
      <Panel title="Event timeline">
        <Table
          items={[...events].reverse()}
          columns={{
            Time: (e) => when(e.at, true),
            Customer: (e) => names.get(e.customer),
            Event: (e) => e.kind,
            "Interaction ID": (e) => e.id,
          }}
        />
      </Panel>
    </>
  );
}
