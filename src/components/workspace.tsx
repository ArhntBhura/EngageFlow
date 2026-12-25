"use client";
import { Settings } from "./settings";
import { Insights } from "./insights";
import { Experiments } from "./experiments";
import dynamic from "next/dynamic";
const Analytics = dynamic(() => import("./analytics"), {
  ssr: false,
  loading: () => <div className="h-72 bg-slate-100 animate-pulse rounded-xl" />,
});
const Journeys = dynamic(() => import("./journeys"), { ssr: false });
import { Copilot } from "./copilot";
import { Templates } from "./templates";
import { Campaigns } from "./campaigns";
import { Segments } from "./segments";
import { useState, useMemo, useEffect, useRef } from "react";
import { usePathname } from "next/navigation";
import { ZodError } from "zod";
import { permitted } from "@/lib/permissions";
import { auth } from "@/lib/auth";
import { local, persist } from "@/lib/storage";
import { apply } from "@/lib/actions";
import { profiles } from "@/lib/customers";
import { type Store, money, date } from "@/lib/model";
import { Context } from "./context";
import { Shell, nav } from "./shell";
import { Customers } from "./customers";
import { Action } from "./ui/common";
async function request(url: string, body?: unknown) {
  const token = (await auth().auth.getSession()).data.session?.access_token;
  if (!token) throw Error("Sign in to open your workspace");
  const res = await fetch("/api/" + url, {
    method: body ? "POST" : "GET",
    headers: {
      Authorization: "Bearer " + token,
      "Content-type": "application/json",
      "X-Workspace": sessionStorage.getItem("workspace") ?? "",
    },
    body: JSON.stringify(body),
  });
  const result = await res.json();
  if (!res.ok) throw Error(result.error);
  return result;
}
export function Workspace({
  children,
  postgres,
  seed,
  settings,
}: {
  children: React.ReactNode;
  postgres: boolean;
  seed: number;
  settings: Store["settings"];
}) {
  const [db, update] = useState<Store>(),
    [demo, setDemo] = useState(true),
    [groq, enable] = useState(false),
    [role, setRole] = useState("OWNER"),
    [error, fail] = useState(""),
    [toast, msg] = useState(""),
    busy = useRef(false),
    timer = useRef<number>(0),
    pathname = usePathname();
  useEffect(() => {
    let active = true;
    async function load() {
      if (new URLSearchParams(location.search).has("demo"))
        sessionStorage.setItem("demo", "1");
      const browser = !postgres || !!sessionStorage.getItem("demo");
      const result = browser
        ? { db: await local(seed, settings), role: "OWNER" }
        : await request("workspace");
      if (active) {
        setDemo(browser);
        enable(!!result.groq);
        setRole(result.role);
        update(result.db);
      }
    }
    load().catch((e) => fail(e.message));
    return () => {
      active = false;
    };
  }, [postgres, seed, settings]);
  const people = useMemo(() => (db ? profiles(db) : []), [db]);
  if (error)
    return (
      <div className="panel stack m-8">
        <p>{error}</p>
        <Action to="/login">Sign in</Action>
        <a href="/demo">Try Live Demo</a>
      </div>
    );
  if (!db)
    return (
      <div className="stack m-10 animate-pulse">
        <h2>Opening workspace…</h2>
        <div className="h-36 bg-slate-200 rounded-xl" />
        <div className="h-96 bg-slate-100" />
      </div>
    );
  function notify(s: string) {
    msg(s);
    clearTimeout(timer.current);
    timer.current = window.setTimeout(() => msg(""), 4000);
  }
  const save = async (type: string, input?: unknown, message = "Saved") => {
    if (busy.current) return false;
    if (!demo && !permitted(role, type, db.settings.approval)) {
      notify(
        "This action needs a different workspace role or administrator approval.",
      );
      return false;
    }
    busy.current = true;
    try {
      if (demo) {
        const next =
          type === "reset"
            ? { ...(await import("@/lib/seed")).seed(seed), settings }
            : structuredClone(db);
        if (type !== "reset") apply(next, type, input);
        next.revision = db.revision + 1;
        await persist(next);
        update(next);
      } else
        update(
          (
            await request("workspace", {
              type,
              input,
              revision: db.revision,
              confirm: type === "launch",
            })
          ).db,
        );
      notify(message);
      return true;
    } catch (e) {
      if (e instanceof ZodError) {
        const first = e.issues[0];
        notify(`${first.path.join(" · ") || "Input"}: ${first.message}`);
      } else
        notify(e instanceof Error ? e.message.slice(0, 300) : "Unable to save");
      return false;
    } finally {
      busy.current = false;
    }
  };
  const page = pathname.split("/")[2] ?? "",
    when = (at?: number, t = false) => date(at, db.settings.zone, t),
    cash = (v: number) => money(v, db.settings.currency);
  const links: [string, string][] = [
    ...nav.map(([, n, p]): [string, string] => [n, "/dashboard/" + p]),
    ...db.campaigns.map(
      (c) => [c.name, "/dashboard/campaigns/" + c.id] as [string, string],
    ),
    ...people.map(
      (c) =>
        [c.name + " · " + c.email, "/dashboard/customers/" + c.id] as [
          string,
          string,
        ],
    ),
  ];
  return (
    <Context.Provider
      value={{
        db,
        people,
        role,
        demo,
        groq,
        api: request,
        notify,
        save,
        cash,
        when,
      }}
    >
      <Shell
        name={db.settings.name}
        path={page}
        profile={demo ? "Demo user" : role}
        links={links}
        notice={
          <>
            {db.jobs.filter((j) => j.status === "Pending").length} pending jobs
            · {db.jobs.filter((j) => j.status === "Failed").length} failed
            {db.reminders?.map((r) => (
              <div key={r.id} className="row between">
                <span>
                  {people.find((p) => p.id === r.customer)?.name}: {r.text}
                </span>
                <button
                  className="link"
                  onClick={() => save("dismissReminder", r.id)}
                >
                  Done
                </button>
              </div>
            ))}
            <p>Simulation clock: {when(db.now, true)}</p>
          </>
        }
      >
        <div key={pathname} className="stack">
          {children}
        </div>
      </Shell>
      {toast && (
        <div
          role="status"
          className="fixed z-50 bottom-6 right-6 bg-slate-900 text-white p-4 rounded-xl max-w-[90vw]"
        >
          {toast}
        </div>
      )}
    </Context.Provider>
  );
}

export function WorkspacePage({ page, id }: { page: string; id?: string }) {
  switch (page) {
    case "customers":
      return <Customers id={id} />;
    case "segments":
      return <Segments id={id} />;
    case "campaigns":
      return <Campaigns id={id} />;
    case "copilot":
      return <Copilot />;
    case "automations":
      return <Journeys id={id} />;
    case "templates":
      return <Templates />;
    case "experiments":
      return <Experiments id={id} />;
    case "insights":
      return <Insights />;
    case "settings":
      return <Settings />;
    default:
      return <Analytics full={page === "analytics"} />;
  }
}
