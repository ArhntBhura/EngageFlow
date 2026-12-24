"use client";
import { useState } from "react";
import {
  uid,
  channels,
  type Template,
  type Draft,
  type Channel,
} from "@/lib/model";
import {
  render,
  validBody,
  variables,
  tones,
  languages,
} from "@/lib/templates";
import { audience } from "@/lib/segments";
import { useWorkspace } from "./context";
import { Panel, Select } from "./ui/common";
import { Button } from "./ui/button";
export function Message({
  body,
  channel,
  d,
}: {
  body: string;
  channel: Channel;
  d?: Draft;
}) {
  const { db, people } = useWorkspace(),
    c = d
      ? audience(db, people, d.rule, channel, d).eligible[0]
      : people.find((x) => x.open),
    message = render(body, c, db, d);
  return (
    <div className="stack rounded-xl bg-slate-100 p-4">
      <b>
        {channel} preview · {db.settings.name}
      </b>
      <div
        className={
          channel === "WhatsApp"
            ? "bg-[#dcf8c6] rounded-lg p-4 max-w-sm"
            : "bg-white p-4 rounded-lg"
        }
      >
        {channel === "Email" && (
          <h3 className="border-b pb-3 mb-3">
            Subject: {d?.name ?? db.settings.name}
          </h3>
        )}
        <div className="whitespace-pre-line break-words">{message}</div>
        {d?.cta && (
          <div className="border-t mt-3 pt-2 text-center text-primary">
            {render(d.cta, c, db, d)}
          </div>
        )}
      </div>
      <small>{message.length} characters · Simulated only</small>
    </div>
  );
}
export function Body({
  value,
  onChange,
  title = "Message",
}: {
  value: string;
  onChange: (s: string) => void;
  title?: string;
}) {
  return (
    <div>
      <label>
        {title}
        <textarea
          aria-label={title}
          value={value}
          onChange={(e) => onChange(e.target.value)}
        />
      </label>
      {!validBody(value) && <p className="text-red-700">Invalid variable</p>}
      <div className="row mt-2">
        {variables.map((v) => (
          <button
            className="text-xs text-primary"
            key={v}
            onClick={() => onChange(value + `{{${v}}}`)}
          >{`{{${v}}}`}</button>
        ))}
      </div>
    </div>
  );
}
export function Templates() {
  const { db, save } = useWorkspace(),
    [current, set] = useState<Template>(),
    [q, search] = useState("");
  return (
    <>
      <div className="row between">
        <h1>Message templates</h1>
        <Button
          onClick={() =>
            set({ ...db.templates[0], id: uid(), name: "", body: "" })
          }
        >
          New template
        </Button>
      </div>
      {current && (
        <Panel title="Template editor">
          <div className="cols">
            <div className="stack">
              <label>
                Name
                <input
                  value={current.name}
                  onChange={(e) => set({ ...current, name: e.target.value })}
                />
              </label>
              <div className="row">
                {(["channel", "category", "language", "tone"] as const).map(
                  (k) => (
                    <Select
                      key={k}
                      label={k}
                      value={current[k]}
                      options={
                        {
                          channel: channels,
                          category: [
                            ...new Set(db.templates.map((t) => t.category)),
                          ],
                          language: languages,
                          tone: tones,
                        }[k]
                      }
                      onChange={(v) => set({ ...current, [k]: v })}
                    />
                  ),
                )}
              </div>
              <Body
                value={current.body}
                onChange={(body) => set({ ...current, body })}
              />
              <div className="row">
                <Button
                  onClick={async () => {
                    if (await save("template", current)) set(undefined);
                  }}
                >
                  Save template
                </Button>
                <Button variant="outline" onClick={() => set(undefined)}>
                  Cancel
                </Button>
              </div>
            </div>
            <Message {...current} />
          </div>
        </Panel>
      )}
      <input
        placeholder="Search templates"
        value={q}
        onChange={(e) => search(e.target.value)}
      />
      <div className="tiles">
        {db.templates
          .filter((x) =>
            `${x.name} ${x.body} ${x.channel}`
              .toLowerCase()
              .includes(q.toLowerCase()),
          )
          .map((t) => (
            <Panel key={t.id} title={t.name}>
              <p>{t.body}</p>
              <div className="row mt-4">
                <Button
                  variant="outline"
                  onClick={() => {
                    set(t);
                    window.scrollTo(0, 0);
                  }}
                >
                  Edit & preview
                </Button>
                <button
                  onClick={() =>
                    save("template", {
                      ...t,
                      id: uid(),
                      name: t.name + " copy",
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
