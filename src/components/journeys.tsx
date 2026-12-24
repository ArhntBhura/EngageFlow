"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import {
  ReactFlow,
  Background,
  Controls,
  MiniMap,
  type Node,
  type Edge,
} from "@xyflow/react";
import "@xyflow/react/dist/style.css";
import { type Step, type Journey, uid } from "@/lib/model";
import {
  check,
  types,
  triggers,
  conditions,
  needsValue,
  triggered,
} from "@/lib/journeys";
import { useWorkspace } from "./context";
import { Panel, Action, Select } from "./ui/common";
import { Button } from "./ui/button";
import { Clock } from "./clock";
export default function Journeys({ id }: { id?: string }) {
  const { db, save } = useWorkspace(),
    router = useRouter(),
    w = db.workflows.find((x) => x.id === id);
  if (w) return <Editor workflow={w} />;
  return (
    <>
      <div className="row between">
        <h1>Automations</h1>
        <Button
          onClick={async () => {
            const id = uid();
            if (
              await save("workflow", {
                id,
                name: "New journey",
                active: false,
                steps: [
                  {
                    id: "1",
                    type: "Customer registered",
                    value: "",
                    x: 100,
                    y: 20,
                    next: "2",
                    no: "",
                  },
                  {
                    id: "2",
                    type: "Exit",
                    value: "",
                    x: 100,
                    y: 280,
                    next: "",
                    no: "",
                  },
                ],
              })
            )
              router.push("/dashboard/automations/" + id);
          }}
        >
          New journey
        </Button>
      </div>
      <Clock />
      <div className="tiles">
        {db.workflows.map((w) => (
          <Panel key={w.id} title={w.name}>
            <p>
              {w.active ? "Active" : "Draft"} · v{w.versions.length} ·{" "}
              {w.versions.at(-1)?.length} nodes
            </p>
            <div className="row mt-4">
              <Action to={"/dashboard/automations/" + w.id}>Open canvas</Action>
              <button
                onClick={() =>
                  save("workflow", {
                    name: w.name + " copy",
                    id: uid(),
                    active: false,
                    steps: w.versions.at(-1),
                  })
                }
              >
                Duplicate
              </button>
            </div>
          </Panel>
        ))}
      </div>
    </>
  );
}
function Editor({ workflow: w }: { workflow: Journey }) {
  const { db, save, people, notify } = useWorkspace(),
    [name, title] = useState(w.name),
    [steps, set] = useState(w.versions.at(-1)!),
    [selected, pick] = useState(steps[0].id),
    [type, choose] = useState(types[0]),
    [customer, select] = useState(""),
    s = steps.find((x) => x.id === selected);
  const nodes: Node[] = steps.map((x) => ({
      id: x.id,
      position: { x: x.x, y: x.y },
      style: {
        width: 210,
        borderRadius: 10,
        borderColor: x.id === selected ? "#0f766e" : "#cbd5e1",
        background: x.id === selected ? "#ccfbf1" : "white",
      },
      data: {
        label: (
          <>
            <b>{x.type}</b>
            <p>{x.value.slice(0, 30)}</p>
          </>
        ),
      },
    })),
    edges: Edge[] = steps.flatMap((x) =>
      [x.next, x.no]
        .map((target, i) => ({
          id: x.id + ":" + i,
          source: x.id,
          target,
          label: conditions.includes(x.type) ? (i ? "No" : "Yes") : "",
          style: { stroke: i ? "#e08b49" : "#0f766e" },
          type: "smoothstep",
        }))
        .filter((e) => e.target),
    );
  function patch(v: Partial<Step>) {
    set(steps.map((x) => (x === s ? { ...x, ...v } : x)));
  }
  function add(t: string, x = 0, y = steps.length * 65) {
    const id = uid();
    set([...steps, { id, type: t, x, y, next: "", no: "", value: "" }]);
    pick(id);
  }
  async function store(active: boolean) {
    try {
      if (active) {
        check(steps, db);
        if (!confirm("Approve this journey for simulated enrollments?")) return;
      }
      await save(
        "workflow",
        { name, id: w.id, active, steps },
        active ? "Journey activated" : "Version saved",
      );
    } catch (e) {
      notify(String(e));
    }
  }
  const trigger = w.versions.at(-1)!.find((x) => triggers.includes(x.type)),
    eligible =
      w.active && trigger
        ? people.filter((p) => triggered(db, p, trigger))
        : [];
  return (
    <>
      <div className="row between">
        <input
          aria-label="Name"
          value={name}
          onChange={(e) => title(e.target.value)}
        />
        <div className="row">
          <Button variant="outline" onClick={() => store(false)}>
            Save draft
          </Button>
          <Button onClick={() => store(true)}>Validate & activate</Button>
        </div>
      </div>
      <Panel>
        <div className="row items-end mb-4">
          <Select
            label="Node type"
            value={type}
            options={types}
            onChange={choose}
          />
          <Button
            draggable
            onDragStart={(e) => e.dataTransfer.setData("text/plain", type)}
            onClick={() => add(type)}
          >
            Add node
          </Button>
          <select
            aria-label="View version"
            defaultValue=""
            onChange={(e) => set(w.versions[Number(e.target.value)])}
          >
            <option disabled value="">
              Version history
            </option>
            {w.versions.map((_, i) => (
              <option key={i} value={i}>
                Version {i + 1}
              </option>
            ))}
          </select>
        </div>
        <div className="h-[490px] bg-slate-50">
          <ReactFlow
            fitView
            nodes={nodes}
            edges={edges}
            onDragOver={(e) => e.preventDefault()}
            onDrop={(e) => {
              e.preventDefault();
              const t = e.dataTransfer.getData("text/plain");
              if (types.includes(t))
                add(t, e.nativeEvent.offsetX, e.nativeEvent.offsetY);
            }}
            onNodeClick={(_, n) => pick(n.id)}
            onNodesChange={(changes) => {
              if (
                !changes.getByType("position").length &&
                !changes.getByType("remove").length
              )
                return;
              const updated = changes.applyTo(nodes);
              set(
                steps
                  .filter((x) => updated.some((n) => n.id === x.id))
                  .map((x) => ({
                    ...x,
                    ...updated.find((n) => n.id === x.id)?.position,
                  })),
              );
            }}
            onEdgesChange={(changes) => {
              if (!changes.getByType("remove").length) return;
              const updated = changes.applyTo(edges);
              set(
                steps.map((x) => ({
                  ...x,
                  next: updated.find((e) => e.id === x.id + ":0")?.target ?? "",
                  no: updated.find((e) => e.id === x.id + ":1")?.target ?? "",
                })),
              );
            }}
            onConnect={({ source, target }) =>
              set(
                steps.map((x) =>
                  x.id === source
                    ? {
                        ...x,
                        [x.next && conditions.includes(x.type) ? "no" : "next"]:
                          target,
                      }
                    : x,
                ),
              )
            }
          >
            <Controls />
            <MiniMap pannable zoomable />
            <Background />
          </ReactFlow>
        </div>
        <p className="my-3">
          Drag nodes to position. Connect bottom to top. First branch is Yes,
          second is No.
        </p>
        {s && (
          <div className="stack">
            <div className="row items-end">
              <Select
                label="Selected node"
                options={types}
                value={s.type}
                onChange={(type) => patch({ type, value: "", no: "" })}
              />
              {s.type !== "Exit" &&
                (conditions.includes(s.type)
                  ? (["next", "no"] as const)
                  : (["next"] as const)
                ).map((k) => (
                  <label key={k}>
                    {k}
                    <select
                      value={s[k]}
                      onChange={(e) => patch({ [k]: e.target.value })}
                    >
                      <option value="">Not connected</option>
                      {steps.map((x, i) => (
                        <option value={x.id} key={x.id}>
                          {i + 1}. {x.type}
                        </option>
                      ))}
                    </select>
                  </label>
                ))}
              <Button
                variant="danger"
                onClick={() =>
                  set(
                    steps
                      .filter((x) => x !== s)
                      .map((x) => ({
                        ...x,
                        next: x.next === s.id ? "" : x.next,
                        no: x.no === s.id ? "" : x.no,
                      })),
                  )
                }
              >
                Delete node
              </Button>
            </div>
            {needsValue.includes(s.type) && (
              <label>
                Configuration · {s.type}{" "}
                {s.type === "Assign variant"
                  ? "(A or B)"
                  : s.type === "Branch"
                    ? "(tag)"
                    : s.type === "Wait until"
                      ? "(ISO timestamp)"
                      : s.type === "Product back in stock"
                        ? "(event tag)"
                        : ""}
                {s.type.includes("segment") ? (
                  <select
                    value={s.value}
                    onChange={(e) => patch({ value: e.target.value })}
                  >
                    <option value="">Select segment</option>
                    {db.segments.map((t) => (
                      <option key={t.id} value={t.id}>
                        {t.name}
                      </option>
                    ))}
                  </select>
                ) : (
                  <input
                    value={s.value}
                    onChange={(e) => patch({ value: e.target.value })}
                  />
                )}
              </label>
            )}
          </div>
        )}
      </Panel>
      <Panel title={`Execution preview · v${w.versions.length}`}>
        <div className="row">
          <span>{eligible.length} trigger matches</span>
          <select
            aria-label="Enroll customer"
            value={customer}
            onChange={(e) => select(e.target.value)}
          >
            <option value="">Select a customer</option>
            {eligible.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name} · {c.email}
              </option>
            ))}
          </select>
          <Button
            disabled={!w.active || !customer}
            onClick={() => save("enroll", { workflow: w.id, customer })}
          >
            Simulate journey
          </Button>
          <Button
            variant="outline"
            disabled={!w.active || !eligible.length}
            onClick={() =>
              confirm(
                "Enroll up to 25 new matching customers in this simulation?",
              ) && save("enroll", { workflow: w.id })
            }
          >
            Enroll matching batch
          </Button>
        </div>
        {!w.active && <p>Activate a valid version to enroll a customer.</p>}
        {db.enrollments
          .filter((e) => e.workflow === w.id)
          .map((e) => (
            <p className="mt-3" key={e.id}>
              v{e.version} · {people.find((p) => p.id === e.customer)?.name} ·{" "}
              {e.log.join(" → ")} · {e.done ? "Finished" : "Waiting"}
            </p>
          ))}
      </Panel>
      <Clock />
    </>
  );
}
