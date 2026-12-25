"use client";
import { Clock, Execution } from "./clock";
import { useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { formatInTimeZone, fromZonedTime } from "date-fns-tz";
import {
  type Draft,
  type Campaign,
  channels,
  objectives,
  draft,
  uid,
  emptyRule,
  day,
} from "@/lib/model";
import { suggestions, tones, languages } from "@/lib/templates";
import { useWorkspace } from "./context";
import { Panel, Select, Table, Action } from "./ui/common";
import { Button } from "./ui/button";
import { Body, Message } from "./templates";
import { Rules, Preview, grouped } from "./segments";
import { Create } from "./shell";
import { checkOffer } from "@/lib/templates";
export function Campaigns({ id }: { id?: string }) {
  const { db, when, save } = useWorkspace(),
    c = db.campaigns.find((x) => x.id === id),
    router = useRouter();
  async function duplicate(c: Campaign) {
    const id = uid();
    if (await save("draft", { ...c, id, start: 0, name: c.name + " copy" }))
      router.push("/dashboard/campaigns/" + id);
  }
  if (id === "new" || c?.status === "Draft") return <Builder initial={c} />;
  if (id)
    return c ? (
      <>
        <div className="row between">
          <h1>{c.name}</h1>
          <Button variant="outline" onClick={() => duplicate(c)}>
            Duplicate
          </Button>
        </div>
        <Panel title={c.status}>
          <p>
            {c.channel} · {c.objective} · {when(c.start, true)}
          </p>
          <div className="cols mt-4">
            <Message d={c} channel={c.channel} body={c.a} />
            {c.experiment && <Message d={c} channel={c.channel} body={c.b} />}
          </div>
        </Panel>
        <Execution c={c} />
      </>
    ) : (
      <p>Campaign not found</p>
    );
  return (
    <>
      <div className="row between">
        <h1>Campaigns</h1>
        <Create />
      </div>
      <Clock />
      <Panel>
        <Table
          items={db.campaigns}
          search={(x) => x.name + x.channel + x.objective + x.status}
          columns={{
            Campaign: (x) => (
              <Link className="link" href={"/dashboard/campaigns/" + x.id}>
                {x.name}
              </Link>
            ),
            Status: (x) => x.status,
            Channel: (x) => x.channel,
            Objective: (x) => x.objective,
            Schedule: (x) => when(x.start, true),
            Recipients: (x) =>
              db.recipients.filter((t) => t.campaign === x.id).length,
            Action: (x) => (
              <button onClick={() => duplicate(x)}>Duplicate</button>
            ),
          }}
        />
      </Panel>
    </>
  );
}
const steps = [
  "Objective",
  "Audience",
  "Content",
  "Experiment",
  "Schedule",
  "Review",
];
export function Builder({ initial }: { initial?: Draft }) {
  const { db, save, when, groq, api, notify } = useWorkspace(),
    router = useRouter(),
    params = useSearchParams(),
    s = db.settings;
  const [d, set] = useState<Draft>(() => {
      if (initial) return initial;
      const seg = db.segments.find((x) => x.id === params.get("segment")),
        stage = params.get("stage");
      const initialDraft: Draft = {
        ...draft(s, uid()),
        hypothesis:
          params.get("hypothesis") ??
          "A personalized reminder increases purchases.",
        objective:
          seg?.name === "Abandoned cart customers" || (!seg && !stage)
            ? "Cart recovery"
            : "Customer retention",
        segment: seg?.id ?? "",
        rule:
          seg?.rule ??
          (stage
            ? { field: "Customer lifetime stage", op: "Equals", value: stage }
            : { field: "Cart value", op: "Greater than", value: "0" }),
      };
      return initialDraft.objective === "Cart recovery"
        ? initialDraft
        : {
            ...initialDraft,
            ...suggestions(initialDraft, s.tone, s.language),
            cta: "Explore collection",
          };
    }),
    [step, go] = useState(0),
    [tone, setTone] = useState(s.tone),
    [lang, setLang] = useState(s.language);
  const patch = (v: Partial<Draft>) => {
    if (
      v.objective &&
      v.objective !== d.objective &&
      !initial &&
      !d.segment &&
      !params.has("stage")
    ) {
      const changed = { ...d, ...v };
      const isCart = v.objective === "Cart recovery";
      set({
        ...changed,
        rule: isCart
          ? { field: "Cart value", op: "Greater than", value: "0" }
          : emptyRule(),
        cta: isCart ? "Return to cart" : "Explore collection",
        ...suggestions(changed, tone, lang),
      });
    } else set({ ...d, ...v });
  };
  const field = (
    key: keyof Draft,
    label: string,
    options?: readonly string[],
  ) => {
    const val = d[key],
      number = typeof val === "number";
    return options ? (
      <Select
        label={label}
        options={options}
        value={String(val)}
        onChange={(v) => patch({ [key]: v })}
      />
    ) : (
      <label>
        {label}
        <input
          type={number ? "number" : "text"}
          value={String(val)}
          onChange={(e) =>
            patch({ [key]: number ? Number(e.target.value) : e.target.value })
          }
        />
      </label>
    );
  };
  async function store() {
    if (!confirm("Save this campaign as a draft? No messages will be sent."))
      return;
    if (await save("draft", d, "Draft saved"))
      router.push("/dashboard/campaigns");
  }
  return (
    <>
      <div className="row between">
        <h1>
          {db.campaigns.some((c) => c.id === d.id)
            ? "Edit draft"
            : "Create campaign"}
        </h1>
        <div className="row">
          {initial && db.campaigns.some((c) => c.id === d.id) && (
            <Button
              variant="danger"
              onClick={async () => {
                if (
                  confirm("Cancel this draft?") &&
                  (await save("transition", {
                    campaign: d.id,
                    status: "Cancelled",
                  }))
                )
                  router.push("/dashboard/campaigns");
              }}
            >
              Cancel draft
            </Button>
          )}
          <Button variant="outline" onClick={store}>
            Save draft
          </Button>
        </div>
      </div>
      <div className="row">
        {steps.map((x, i) => (
          <Button
            variant={i === step ? "default" : "outline"}
            key={x}
            onClick={() => go(i)}
          >
            {i + 1}. {x}
          </Button>
        ))}
      </div>
      <Panel title={steps[step]}>
        <div className="stack">
          {step === 0 && (
            <>
              {field("name", "Campaign name")}
              {field("description", "Description")}
              <div className="cols">
                {field("objective", "Business objective", objectives)}
                {field("channel", "Marketing channel", channels)}
              </div>
              <Action secondary to="/dashboard/copilot">
                Start with AI Copilot
              </Action>
            </>
          )}
          {step === 1 && (
            <>
              <label>
                Existing segment
                <select
                  value={d.segment}
                  onChange={(e) =>
                    patch({
                      segment: e.target.value,
                      rule:
                        db.segments.find((t) => t.id === e.target.value)
                          ?.rule ?? emptyRule(),
                    })
                  }
                >
                  <option value="">Custom rules</option>
                  {db.segments.map((x) => (
                    <option key={x.id} value={x.id}>
                      {x.name}
                    </option>
                  ))}
                </select>
              </label>
              <Rules
                rule={grouped(d.rule)}
                set={(rule) => patch({ rule, segment: "" })}
              />
              <div className="row">
                <Button
                  variant="outline"
                  onClick={async () => {
                    const name = prompt("New segment name"),
                      id = uid();
                    if (
                      name &&
                      (await save("segment", { name, id, rule: d.rule }))
                    )
                      patch({ segment: id });
                  }}
                >
                  Save as new segment
                </Button>
              </div>
              <details>
                <summary>Exclude segments ({d.exclude.length})</summary>
                {db.segments.map((x) => (
                  <label key={x.id} className="row mt-2">
                    <input
                      type="checkbox"
                      checked={d.exclude.includes(x.id)}
                      onChange={(e) =>
                        patch({
                          exclude: e.target.checked
                            ? [...d.exclude, x.id]
                            : d.exclude.filter((id) => id !== x.id),
                        })
                      }
                    />
                    {x.name}
                  </label>
                ))}
              </details>
            </>
          )}
          {step === 2 && (
            <>
              <label>
                Message template
                <select
                  value=""
                  onChange={(e) =>
                    patch({
                      a:
                        db.templates.find((x) => x.id === e.target.value)
                          ?.body ?? d.a,
                    })
                  }
                >
                  <option value="">Custom message</option>
                  {db.templates
                    .filter((x) => x.channel === d.channel)
                    .map((x) => (
                      <option key={x.id} value={x.id}>
                        {x.name}
                      </option>
                    ))}
                </select>
              </label>
              <div className="row items-end">
                <Select
                  label="Tone"
                  value={tone}
                  options={tones}
                  onChange={setTone}
                />
                <Select
                  label="Language"
                  value={lang}
                  options={languages}
                  onChange={setLang}
                />
                <Button
                  onClick={async () => {
                    try {
                      patch(
                        groq
                          ? ((await api("ai/content", {
                              brief: JSON.stringify({
                                objective: d.objective,
                                channel: d.channel,
                                discount: d.discount,
                                tone,
                                lang,
                              }),
                            })) as Pick<Draft, "a" | "b">)
                          : suggestions(d, tone, lang),
                      );
                    } catch {
                      notify("Content generation failed");
                    }
                  }}
                >
                  Generate variants
                </Button>
              </div>
              <Body
                value={d.a}
                title="Variant A"
                onChange={(a) => patch({ a })}
              />
              {field("cta", "Call to action")}
              {field("discount", `Discount % · maximum ${s.discount}%`)}
              <Message d={d} body={d.a} channel={d.channel} />
            </>
          )}
          {step === 3 && (
            <>
              <label className="row">
                <input
                  type="checkbox"
                  checked={d.experiment}
                  onChange={(e) => patch({ experiment: e.target.checked })}
                />
                A/B test with a no-message control
              </label>
              {d.experiment && (
                <>
                  {field("hypothesis", "Hypothesis")}
                  <Body
                    title="Variant B"
                    value={d.b}
                    onChange={(b) => patch({ b })}
                  />
                  <div className="row items-end">
                    {field("control", "Control %")}
                    {field("split", "Variant A %")}
                    <p>Variant B: {100 - d.control - d.split}%</p>
                  </div>
                  <div className="cols">
                    {field("metric", "Primary metric", [
                      "Conversion rate",
                      "Revenue per customer",
                      "Contribution per customer",
                    ])}
                    {field("secondary", "Secondary metric")}
                    {field("guardrail", "Guardrail metrics")}
                    {field("window", "Observation window (days)")}
                  </div>
                </>
              )}
            </>
          )}
          {step === 4 && (
            <>
              <p>
                Virtual clock · {when(db.now, true)} ({s.zone}). Clear the date
                to run immediately.
              </p>
              {field(
                "zone",
                "Timezone",
                Array.from(
                  new Set([
                    s.zone,
                    "UTC",
                    ...Intl.supportedValuesOf("timeZone"),
                  ]),
                ),
              )}
              <label>
                Schedule simulation
                <input
                  type="datetime-local"
                  value={
                    d.start
                      ? formatInTimeZone(d.start, d.zone, "yyyy-MM-dd'T'HH:mm")
                      : ""
                  }
                  onChange={(e) =>
                    patch({
                      start: e.target.value
                        ? fromZonedTime(e.target.value, d.zone).getTime()
                        : 0,
                    })
                  }
                />
              </label>
              <div className="cols">
                {field("quiet", "Quiet from (hour)")}
                {field("wake", "Until (hour)")}
              </div>
              <p>Workspace quiet hours always apply.</p>
            </>
          )}
          {step === 5 && (
            <>
              <h2>
                {d.name || "Untitled"} · {d.channel}
              </h2>
              <p>
                {d.objective} · {d.discount}% discount ·{" "}
                {d.experiment
                  ? `Control ${d.control}% / A ${d.split}% / B ${100 - d.control - d.split}%`
                  : "No experiment"}
              </p>
              {d.discount > 0 && (
                <p>
                  Offer: {d.discount}% off a simulated purchase following a
                  click
                  {d.experiment
                    ? " in variant B only. A has no discount."
                    : "."}
                </p>
              )}
              <p>
                Start {when(d.start || db.now, true)} · Outcome window ends{" "}
                {when((d.start || db.now) + d.window * day, true)} · {s.zone}
              </p>
              <div className="cols">
                <Message d={d} body={d.a} channel={d.channel} />
                {d.experiment && (
                  <Message d={d} body={d.b} channel={d.channel} />
                )}
              </div>
              <p>
                Approval required. Eligibility is checked again at dispatch. All
                outcomes are simulated.
              </p>
            </>
          )}
        </div>
      </Panel>
      {[1, 5].includes(step) && (
        <Preview channel={d.channel} rule={d.rule} d={d} />
      )}
      <div className="row between">
        <Button variant="outline" disabled={!step} onClick={() => go(step - 1)}>
          Back
        </Button>
        {step < 5 ? (
          <Button onClick={() => go(step + 1)}>Next</Button>
        ) : (
          <>
            <Button variant="outline" onClick={store}>
              Confirm draft
            </Button>
            <Button
              onClick={async () => {
                try {
                  checkOffer(d);
                } catch (e) {
                  notify((e as Error).message);
                  return;
                }
                if (
                  confirm(
                    "Approve and run this simulated campaign? No real messages will be sent.",
                  ) &&
                  (await save("launch", d, "Simulation approved"))
                )
                  router.push("/dashboard/campaigns/" + d.id);
              }}
            >
              {d.start > db.now ? "Approve and schedule" : "Run simulation"}
            </Button>
          </>
        )}
      </div>
    </>
  );
}
