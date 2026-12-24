"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { Plus, Trash2 } from "lucide-react";
import {
  type Rule,
  type Draft,
  type Channel,
  emptyRule,
  uid,
  channels,
  fields,
} from "@/lib/model";
import { allowed, audience, matches } from "@/lib/segments";
import { useWorkspace } from "./context";
import { Panel, Action, Table } from "./ui/common";
import { Button } from "./ui/button";
export function Rules({ rule, set }: { rule: Rule; set: (r: Rule) => void }) {
  if ("field" in rule)
    return (
      <div className="row flex-1">
        <select
          aria-label="Field"
          value={rule.field}
          onChange={(e) => {
            const field = e.target.value as typeof rule.field;
            set({
              ...rule,
              field,
              op: allowed(field).includes(rule.op) ? rule.op : "Equals",
            });
          }}
        >
          {fields.map((x) => (
            <option key={x}>{x}</option>
          ))}
        </select>
        <select
          aria-label="Operator"
          value={rule.op}
          onChange={(e) =>
            set({ ...rule, op: e.target.value as typeof rule.op })
          }
        >
          {allowed(rule.field).map((x) => (
            <option key={x}>{x}</option>
          ))}
        </select>
        {!rule.op.includes("empty") && (
          <input
            className="flex-1 w-28"
            aria-label="Value"
            placeholder="Value"
            value={rule.value}
            onChange={(e) => set({ ...rule, value: e.target.value })}
          />
        )}
      </div>
    );
  return (
    <div className="stack flex-1 border-l-2 pl-3">
      <div className="row">
        Match
        <select
          aria-label="Group logic"
          value={rule.join}
          onChange={(e) =>
            set({ ...rule, join: e.target.value as "AND" | "OR" })
          }
        >
          <option>AND</option>
          <option>OR</option>
        </select>
      </div>
      {rule.rules.map((r, i) => (
        <div className="row" key={i}>
          <Rules
            rule={r}
            set={(v) =>
              set({
                ...rule,
                rules: rule.rules.map((x, j) => (j === i ? v : x)),
              })
            }
          />
          {rule.rules.length > 1 && (
            <button
              aria-label="Remove condition"
              onClick={() =>
                set({ ...rule, rules: rule.rules.filter((_, j) => j !== i) })
              }
            >
              <Trash2 />
            </button>
          )}
        </div>
      ))}
      <div className="row">
        {["Condition", "Group"].map((t, i) => (
          <Button
            key={t}
            variant="outline"
            onClick={() =>
              set({
                ...rule,
                rules: [
                  ...rule.rules,
                  i ? { join: "OR", rules: [emptyRule()] } : emptyRule(),
                ],
              })
            }
          >
            <Plus />
            {t}
          </Button>
        ))}
      </div>
    </div>
  );
}
export function Preview({
  rule,
  channel,
  d,
}: {
  rule: Rule;
  channel: Channel;
  d?: Draft;
}) {
  const { db, people, cash } = useWorkspace();
  const { matching, eligible, reasons, cost } = audience(
    db,
    people,
    rule,
    channel,
    d,
  );
  return (
    <Panel title="Audience preview">
      <div className="stack">
        <div className="row between">
          <b>{matching.length} matching</b>
          <b className="text-primary">{eligible.length} eligible</b>
          <b>{matching.length - eligible.length} excluded</b>
          <b>{cash(cost)} estimated cost</b>
        </div>
        <p>
          {Object.entries(reasons)
            .map(([k, v]) => `${k}: ${v}`)
            .join(" · ") || "No exclusions"}
        </p>
        <p>
          {eligible
            .slice(0, 5)
            .map((x) => x.name)
            .join(" · ") ||
            "No eligible customers. Review rules, consent and quiet hours."}
        </p>
      </div>
    </Panel>
  );
}
export const grouped = (r: Rule): Rule =>
  "rules" in r ? r : { join: "AND", rules: [r] };
export function Segments({ id }: { id?: string }) {
  const { db, people, save } = useWorkspace(),
    router = useRouter(),
    s = db.segments.find((x) => x.id === id),
    [name, setName] = useState(s?.name ?? ""),
    [rule, set] = useState(grouped(s?.rule ?? emptyRule())),
    [channel, change] = useState<Channel>("WhatsApp");
  if (!id)
    return (
      <>
        <div className="row between">
          <h1>Segments</h1>
          <Action to="/dashboard/segments/new">
            <Plus />
            New segment
          </Action>
        </div>
        <Panel>
          <Table
            items={db.segments}
            search={(s) => s.name}
            columns={{
              Name: (s) => (
                <Link className="link" href={"/dashboard/segments/" + s.id}>
                  {s.name}
                </Link>
              ),
              Matching: (s) =>
                people.filter((c) => matches(c, s.rule, db)).length,
              Campaign: (s) => (
                <Action
                  secondary
                  to={"/dashboard/campaigns/new?segment=" + s.id}
                >
                  Create campaign
                </Action>
              ),
              Copy: (s) => (
                <button
                  onClick={() =>
                    save("segment", { ...s, id: uid(), name: s.name + " copy" })
                  }
                >
                  Duplicate
                </button>
              ),
            }}
          />
        </Panel>
      </>
    );
  return (
    <>
      <h1>{s ? "Edit" : "New"} segment</h1>
      <Panel>
        <div className="stack">
          <label>
            Segment name
            <input value={name} onChange={(e) => setName(e.target.value)} />
          </label>
          <Rules rule={rule} set={set} />
          <p>
            Use store currency units, YYYY-MM-DD dates and comma-separated
            lists. Marketing consent matches channel names.
          </p>
          <label>
            Preview channel
            <select
              value={channel}
              onChange={(e) => change(e.target.value as Channel)}
            >
              {channels.map((x) => (
                <option key={x}>{x}</option>
              ))}
            </select>
          </label>
        </div>
      </Panel>
      <Preview rule={rule} channel={channel} />
      <div className="row">
        <Button
          onClick={async () => {
            if (
              await save(
                "segment",
                { name, rule, id: s?.id ?? uid() },
                "Segment saved",
              )
            )
              router.push("/dashboard/segments");
          }}
        >
          Save segment
        </Button>
        <Action secondary to="/dashboard/segments">
          Cancel
        </Action>
      </div>
    </>
  );
}
