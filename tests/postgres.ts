import assert from "node:assert/strict";
import { eq } from "drizzle-orm";
import {
  connect,
  initialize,
  randomize,
  workspace,
} from "../src/lib/db/repository";
import * as schema from "../src/lib/db/schema";
import { draft, uid } from "../src/lib/model";
import { seed } from "../src/lib/seed";
import { profiles } from "../src/lib/customers";
import { exclusion } from "../src/lib/segments";

async function run() {
  const url = new URL(process.env.DATABASE_URL ?? "http://invalid");
  if (url.hostname !== "127.0.0.1" || url.search)
    throw Error(
      "Provide an explicit loopback test database without query options",
    );
  const { db, client } = connect(),
    actor = uid(),
    other = uid(),
    s = randomize(seed()),
    w = s.workspace;
  try {
    await initialize(db, s, actor, `${actor}@example.invalid`);
    await assert.rejects(workspace(db, w, other), /Permission denied/);
    await assert.rejects(
      workspace(db, w, other, { type: "simulate" }),
      /Permission denied/,
    );
    const recipient = profiles(s).find(
      (p) => p.open && !exclusion(s, p, "WhatsApp"),
    )!;
    await workspace(db, w, actor, {
      type: "customer",
      input: { id: recipient.id, channel: "WhatsApp", allowed: false },
    });
    const wf = s.workflows[0];
    await workspace(db, w, actor, {
      type: "workflow",
      input: { ...wf, steps: wf.versions[0], active: true },
    });
    await workspace(db, w, actor, {
      type: "enroll",
      input: { workflow: wf.id, customer: recipient.id },
    });
    const advanced = await workspace(db, w, actor, {
      type: "simulate",
      input: { hours: 2 },
    });
    assert(advanced.enrollments[0].done);
    assert(advanced.enrollments[0].log.includes("Customer eligible? · No"));
    const input = { ...draft(s.settings, uid()), name: "Test launch" };
    await workspace(db, w, actor, { type: "launch", input });
    await Promise.all(
      [1, 2].map(() =>
        workspace(db, w, actor, { type: "simulate", input: {} }),
      ),
    );
    const state = await workspace(db, w, actor),
      sent = state.events.filter(
        (e) => e.kind === "Sent" && e.campaign === input.id,
      );
    assert.equal(
      state.jobs.filter((j) => j.campaign === input.id && j.status === "Done")
        .length,
      150,
    );
    assert(sent.length > 0);
    assert.equal(new Set(sent.map((e) => e.customer)).size, sent.length);
    assert(!sent.some((e) => e.customer === recipient.id));
    for (const t of [
      schema.memberships,
      schema.attribution,
      schema.outcomes,
      schema.executions,
      schema.audit,
    ])
      assert(
        (
          await db
            .select({ id: t.id })
            .from(t)
            .where(eq(t.workspace, w))
            .limit(1)
        ).length,
      );
    console.log(
      "Local PostgreSQL isolation, projections, consent and concurrent processing passed",
    );
  } finally {
    await db.delete(schema.workspaces).where(eq(schema.workspaces.id, w));
    await db.delete(schema.profiles).where(eq(schema.profiles.id, actor));
    await client.end();
  }
}
run().catch((e) => {
  console.error(e.cause?.message ?? e.message.slice(0, 250));
  process.exitCode = 1;
});
