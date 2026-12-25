"use client";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { channels, type Settings as Options } from "@/lib/model";
import { tones, languages } from "@/lib/templates";
import { authClient } from "@/lib/auth-client";
import { useWorkspace } from "./context";
import { Panel, Action, Select } from "./ui/common";
import { Button } from "./ui/button";
import { Clock } from "./clock";
export function Settings() {
  const router = useRouter();
  const { db, role, save, demo, groq, api, notify } = useWorkspace(),
    [s, set] = useState(db.settings),
    [list, choices] = useState<{ workspace: string; name: string }[]>([]);
  useEffect(() => {
    if (!demo)
      api("memberships")
        .then((x) => choices(x as typeof list))
        .catch(() => notify("Cannot load memberships"));
  }, [demo, api, notify]);
  function field(k: keyof Options, label: string, options?: readonly string[]) {
    const v = s[k];
    return options ? (
      <Select
        label={label}
        value={String(v)}
        options={options}
        onChange={(x) => set({ ...s, [k]: x })}
      />
    ) : (
      <label>
        {label}
        <input
          value={String(v)}
          type={typeof v === "number" ? "number" : "text"}
          onChange={(e) =>
            set({
              ...s,
              [k]:
                typeof v === "number" ? Number(e.target.value) : e.target.value,
            })
          }
        />
      </label>
    );
  }
  return (
    <>
      <div className="row between">
        <h1>Settings</h1>
        <span className="badge">{role}</span>
      </div>
      <Panel title="Workspace & providers">
        <div className="stack">
          <p>
            {demo ? "Demo · IndexedDB" : "Neon PostgreSQL · Neon Auth"} ·{" "}
            {groq ? "Groq configured" : "Mock AI"} · Simulated messaging only
          </p>
          {demo ? (
            <Action secondary to="/login">
              Sign in
            </Action>
          ) : (
            <div className="row">
              <select
                aria-label="Switch workspace"
                value={db.workspace}
                onChange={(e) => {
                  sessionStorage.setItem("workspace", e.target.value);
                  location.reload();
                }}
              >
                {list.map((x) => (
                  <option value={x.workspace} key={x.workspace}>
                    {x.name}
                  </option>
                ))}
              </select>
              <Button
                variant="outline"
                onClick={async () => {
                  try {
                    const result = await authClient.signOut();
                    if (result.error) throw result.error;
                  } catch {
                    notify("Sign out failed. Please retry.");
                    return;
                  }
                  sessionStorage.removeItem("workspace");
                  router.push("/login");
                }}
              >
                Sign out
              </Button>
            </div>
          )}
        </div>
      </Panel>
      <Panel title="Brand">
        <div className="cols">
          {field("name", "Workspace name")}
          {field("brand", "Brand identity")}
          {field("currency", "Display currency (no conversion)", [
            "INR",
            "USD",
            "EUR",
            "GBP",
          ])}
          {field("zone", "Timezone", [
            ...new Set([s.zone, "UTC", ...Intl.supportedValuesOf("timeZone")]),
          ])}
          {field("language", "Language", languages)}
          {field("tone", "Tone", tones)}
        </div>
      </Panel>
      <Panel title="Campaign policy">
        <div className="cols">
          {field("discount", "Maximum discount (%)")}
          {field("cap", "Seven-day frequency cap")}
          {field("quiet", "Quiet hours from (0–23)")}
          {field("wake", "Until (0–23)")}
          {field("control", "Default holdout (%)")}
          {field("window", "Click attribution window (days)")}
          {field("model", "Attribution model", ["Last click", "First click"])}
          {field("fatigue", "Unopened message threshold")}
        </div>
        <label className="row mt-4">
          <input
            type="checkbox"
            checked={s.approval}
            onChange={() => set({ ...s, approval: !s.approval })}
          />
          Require owner or administrator approval
        </label>
        <div className="row mt-4">
          Allowed with consent:
          {channels.map((ch) => (
            <label className="row" key={ch}>
              <input
                type="checkbox"
                checked={s.allow.includes(ch)}
                onChange={(e) =>
                  set({
                    ...s,
                    allow: e.target.checked
                      ? [...s.allow, ch]
                      : s.allow.filter((x) => x !== ch),
                  })
                }
              />
              {ch}
            </label>
          ))}
        </div>
      </Panel>
      <Panel title="Simulation assumptions">
        <p className="mb-4">
          All costs and purchase values are in minor units. These are fictional
          assumptions, not provider prices.
        </p>
        <div className="cols">
          {channels.map((ch) => (
            <label key={ch}>
              {ch} per send
              <input
                type="number"
                value={s.cost[ch]}
                onChange={(e) =>
                  set({ ...s, cost: { ...s.cost, [ch]: +e.target.value } })
                }
              />
            </label>
          ))}
          {field("ai", "Estimated AI cost per campaign")}
          {field("cogs", "Cost of goods (% of net)")}
          {field("average", "Average purchase value")}
          {field("delivery", "Delivery probability (%)")}
          {field("read", "Read if delivered (%)")}
          {field("click", "Click if read (%)")}
          {field("purchase", "Purchase if clicked (%)")}
          {field("unsubscribe", "Unsubscribe if read (%)")}
          {field("baseline", "Baseline purchase probability (%)")}
          {field("effect", "Treatment effect (percentage points)")}
        </div>
      </Panel>
      <Panel title="RFM scoring">
        <div className="stack">
          {field("rfm", "Analysis window (days)")}
          {s.thresholds.map((t, i) => (
            <div key={i}>
              {
                [
                  "Recency (days)",
                  "Frequency (orders)",
                  "Monetary (major units)",
                ][i]
              }
              <div className="row mt-1">
                {t.map((v, j) => (
                  <input
                    type="number"
                    key={j}
                    className="w-24"
                    aria-label={`Threshold ${i + 1}.${j + 1}`}
                    value={v}
                    onChange={(e) => {
                      const thresholds = structuredClone(s.thresholds);
                      thresholds[i][j] = +e.target.value;
                      set({ ...s, thresholds });
                    }}
                  />
                ))}
              </div>
            </div>
          ))}
        </div>
      </Panel>
      <Button
        disabled={!["OWNER", "ADMIN"].includes(role)}
        onClick={() => save("settings", s, "Settings saved")}
      >
        Save settings
      </Button>
      <Clock />
      {demo && (
        <Button
          variant="danger"
          onClick={async () => {
            if (
              confirm(
                "Reset this demo workspace? All local changes will be lost.",
              ) &&
              (await save("reset"))
            )
              router.push("/demo");
          }}
        >
          Reset demo workspace
        </Button>
      )}
    </>
  );
}
