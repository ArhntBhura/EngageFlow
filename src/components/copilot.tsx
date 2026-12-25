"use client";
import { useState } from "react";
import { useSearchParams } from "next/navigation";
import { Sparkles } from "lucide-react";
import { useForm } from "react-hook-form";
import { propose } from "@/lib/copilot";
import { validate } from "@/lib/segments";
import { type Draft, campaign } from "@/lib/model";
import { Builder } from "./campaigns";
import { Preview } from "./segments";
import { Panel } from "./ui/common";
import { Button } from "./ui/button";
import { useWorkspace } from "./context";
const examples = [
  "Create a WhatsApp campaign for previous customers who abandoned carts worth more than 3000 rupees in the last seven days. Offer a 10% discount.",
  "Reactivate customers inactive for 60 days by email",
  "Launch a collection for VIP customers via SMS",
];
export function Copilot() {
  const { db, api, notify, groq } = useWorkspace(),
    query = useSearchParams(),
    [d, set] = useState<Draft>(),
    {
      register,
      handleSubmit,
      setValue,
      formState: { isSubmitting },
    } = useForm({ defaultValues: { goal: query.get("goal") ?? examples[0] } });
  return (
    <>
      <h1>AI Copilot</h1>
      <Panel title={`Describe your goal · ${groq ? "Groq" : "Mock AI"}`}>
        <form
          className="stack"
          onSubmit={handleSubmit(async ({ goal }) => {
            try {
              const result = propose(
                goal,
                db.settings,
                groq ? await api("ai/campaign", { brief: goal }) : undefined,
              );
              const parsed = campaign.parse(result);
              validate(parsed.rule);
              set(parsed);
            } catch {
              notify(
                "Unable to validate the proposal. Refine the objective or try again.",
              );
            }
          })}
        >
          <textarea
            aria-label="Business goal"
            {...register("goal", { required: true, maxLength: 1500 })}
          />
          <div className="row">
            {examples.map((x, i) => (
              <button
                type="button"
                key={x}
                className="badge"
                onClick={() => setValue("goal", x)}
              >
                {["Cart recovery", "Win back shoppers", "VIP launch"][i]}
              </button>
            ))}
          </div>
          <Button disabled={isSubmitting}>
            <Sparkles />
            {isSubmitting ? "Preparing proposal…" : "Generate proposal"}
          </Button>
        </form>
      </Panel>
      {d && (
        <>
          <Panel title={d.name}>
            <p>
              Editable assumptions · {d.objective} · {d.channel} · {d.discount}%
              discount · {d.cta} · Immediate simulation after approval
            </p>
            <div className="row my-3">
              {("rules" in d.rule ? d.rule.rules : [d.rule]).map(
                (rule, i) =>
                  "field" in rule && (
                    <span key={i} className="badge">
                      {rule.field} · {rule.op.toLowerCase()} {rule.value}
                    </span>
                  ),
              )}
            </div>
            <p>
              A: {d.a}
              <br />
              B: {d.b}
            </p>
            <p>
              Test: {d.hypothesis} · {d.control}% control · {d.metric} ·
              Guardrail: {d.guardrail}
            </p>
          </Panel>
          <Preview rule={d.rule} channel={d.channel} d={d} />
          <Builder key={d.id} initial={d} />
        </>
      )}
    </>
  );
}
