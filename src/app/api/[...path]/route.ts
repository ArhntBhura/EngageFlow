import { type NextRequest } from "next/server";
import { z } from "zod";
import { and, eq, ilike, asc } from "drizzle-orm";
import { createHash } from "node:crypto";
import { gzipSync } from "node:zlib";
import { config } from "@/lib/config";
import { auth } from "@/lib/auth-server";
import {
  connect,
  workspace,
  cron,
  reserve,
  type Command,
} from "@/lib/db/repository";
import { members, workspaces, customers } from "@/lib/db/schema";
import { membership, permitted } from "@/lib/permissions";
import { generate } from "@/lib/ai";
import { channels, rule, day, type Store, find } from "@/lib/model";
import { profiles } from "@/lib/customers";
import { audience, validate } from "@/lib/segments";
import { report } from "@/lib/analytics";
import { experiment, outcomes } from "@/lib/experiments";
import { check } from "@/lib/journeys";
const error = (message: string, status = 400) =>
  Response.json({ error: message }, { status });
// Workspace snapshots can exceed the function response limit. Send an explicit
// gzip payload so hosting layers cannot strip a Content-Encoding header.
function workspaceResponse(data: unknown) {
  const bytes = gzipSync(JSON.stringify(data));
  return new Response(new Uint8Array(bytes), {
    headers: {
      "Content-Type": "application/gzip",
      "Cache-Control": "private, no-store, no-transform",
    },
  });
}
function read(
  state: Store,
  resource: string,
  key: string | undefined,
  page: number,
) {
  const index = outcomes(state);
  if (resource === "analytics") {
    const { events, ...summary } = report(state, profiles(state), {
      from: state.now - 30 * day,
      to: state.now + 1,
    });
    return { ...summary, eventCount: events.length };
  }
  if (resource === "experiments") {
    const campaigns = state.campaigns.filter((c) => c.experiment);
    return key
      ? experiment(state, find(campaigns, key), index)
      : campaigns
          .slice(page * 25, page * 25 + 25)
          .map((c) => ({ id: c.id, ...experiment(state, c, index) }));
  }
  const rows =
    state[
      z
        .enum(["customers", "segments", "campaigns", "workflows", "templates"])
        .parse(resource)
    ];
  return key
    ? (rows.find((x) => x.id === key) ?? null)
    : rows.slice(page * 25, page * 25 + 25);
}
async function handle(
  req: NextRequest,
  { params }: { params: Promise<{ path: string[] }> },
) {
  const { path } = await params,
    [resource, key, action] = path,
    env = config(),
    token = req.headers.get("authorization"),
    get = req.method === "GET";
  if (env.DATA_MODE !== "postgres")
    return error("Demo data stays in the browser", 403);
  if (!process.env.DATABASE_URL) return error("Database unavailable", 503);
  const { db, client } = connect();
  try {
    if (resource === "cron") {
      if (
        key !== "process" ||
        !get ||
        env.SCHEDULER_MODE !== "cron" ||
        !process.env.CRON_SECRET ||
        token !== `Bearer ${process.env.CRON_SECRET}`
      )
        return error("Unauthorized", 401);
      return Response.json(await cron(db));
    }
    if (!get && req.headers.get("origin") !== req.nextUrl.origin)
      return error("Same-origin request required", 403);
    const provider = auth();
    if (!provider) return error("Neon Auth unavailable", 503);
    const { data: session } = await provider.getSession();
    const user = session?.user;
    if (!user || !z.uuid().safeParse(user.id).success)
      return error("Sign in required", 401);
    const rows = await db
      .select({
        role: members.role,
        workspace: members.workspace,
        name: workspaces.name,
      })
      .from(members)
      .innerJoin(workspaces, eq(members.workspace, workspaces.id))
      .where(eq(members.user, user.id))
      .orderBy(asc(members.workspace));
    if (!rows.length)
      return error("No workspace membership. Contact your administrator.", 403);
    if (resource === "memberships" && get) return Response.json(rows);
    const member = membership(rows, req.headers.get("x-workspace")),
      w = member.workspace,
      groq = env.AI_PROVIDER === "groq" && !!process.env.GROQ_API_KEY;
    const page = z.coerce
      .number()
      .int()
      .min(0)
      .max(100000)
      .parse(req.nextUrl.searchParams.get("page") || 0);
    if (get && resource === "customers" && !key) {
      const q = req.nextUrl.searchParams.get("q")?.slice(0, 80);
      const items = await db
        .select({ data: customers.data })
        .from(customers)
        .where(
          and(
            eq(customers.workspace, w),
            q ? ilike(customers.name, `%${q}%`) : undefined,
          ),
        )
        .orderBy(customers.id)
        .limit(25)
        .offset(page * 25);
      return Response.json(items.map((x) => x.data));
    }
    const body = get ? {} : await req.json();
    if (JSON.stringify(body).length > 100000)
      return error("Request too large", 413);
    if (resource === "ai") {
      if (
        get ||
        !groq ||
        !permitted(member.role, "ai", false) ||
        !["campaign", "content", "insights"].includes(key)
      )
        return error("Provider unavailable", 403);
      const brief = z.string().min(1).max(1800).parse(body.brief),
        digest = createHash("sha256")
          .update(key + brief)
          .digest("hex");
      if (!(await reserve(db, w, user.id, digest)))
        return Response.json(
          { error: "Request repeated or rate limited" },
          { status: 429, headers: { "Retry-After": "60" } },
        );
      return Response.json(await generate(key, brief));
    }
    let cmd: Command | undefined;
    if (!get) {
      if (
        resource === "workspace" &&
        body.type === "launch" &&
        body.confirm !== true
      )
        return error("Confirmation required");
      if (resource === "workspace")
        cmd = z
          .object({
            type: z.string(),
            revision: z.number().int(),
            input: z.unknown(),
          })
          .parse(body);
      else if (resource === "segments" && key === "preview") {
        const state = await workspace(db, w, user.id),
          r = rule.parse(body.rule);
        validate(r);
        const a = audience(
          state,
          profiles(state),
          r,
          z.enum(channels).parse(body.channel),
        );
        return Response.json({
          matching: a.matching.length,
          eligible: a.eligible.length,
          reasons: a.reasons,
          cost: a.cost,
        });
      } else if (resource === "workflows" && action === "validate") {
        const state = await workspace(db, w, user.id);
        check(find(state.workflows, key).versions.at(-1)!, state);
        return Response.json({ valid: true });
      } else if (resource === "workflows" && action === "simulate")
        cmd = {
          type: "enroll",
          input: { workflow: key, customer: body.customer },
        };
      else if (resource === "simulation" && ["run", "advance"].includes(key))
        cmd = { type: "simulate", input: body };
      else if (resource === "campaigns" && action) {
        if (["launch", "schedule"].includes(action)) {
          const state = await workspace(db, w, user.id);
          if (body.confirm !== true) return error("Confirmation required");
          cmd = {
            type: "launch",
            input: find(state.campaigns, key),
            revision: state.revision,
          };
        } else
          cmd = {
            type: "transition",
            input: {
              campaign: key,
              status: (
                {
                  pause: "Paused",
                  resume: "Running",
                  cancel: "Cancelled",
                } as Record<string, string>
              )[action],
            },
          };
      } else {
        const type = (
          {
            customers: "customer",
            segments: "segment",
            campaigns: "draft",
            templates: "template",
            workflows: "workflow",
            experiments: "draft",
          } as Record<string, string>
        )[resource];
        if (!type) return error("Unknown operation", 404);
        cmd = {
          type,
          input: { ...body, id: key ?? body.id ?? crypto.randomUUID() },
        };
      }
    }
    const state = await workspace(db, w, user.id, cmd);
    if (resource === "workspace")
      return workspaceResponse({ db: state, role: member.role, groq });
    return cmd
      ? Response.json({ revision: state.revision })
      : Response.json(read(state, resource, key, page), {
          headers: { "Cache-Control": "private, no-store" },
        });
  } catch (e) {
    if (e instanceof z.ZodError) return error("Invalid request data");
    if (
      e instanceof Error &&
      ["Workspace access denied", "Permission denied"].includes(e.message)
    )
      return error(e.message, 403);
    return error(
      "Operation failed. Check input, workspace revision and service configuration.",
    );
  } finally {
    await client.end();
  }
}
export { handle as GET, handle as POST, handle as PATCH };
