"use client";
import {
  LayoutDashboard,
  Megaphone,
  Sparkles,
  Users,
  Layers,
  Workflow,
  Files,
  FlaskConical,
  ChartColumn,
  Lightbulb,
  Settings,
  PanelLeft,
  ChevronsUpDown,
  Store,
  Search,
  Bell,
  Plus,
  Menu,
  X,
  CalendarDays,
  ChevronDown,
} from "lucide-react";
import Link from "next/link";
import { useState, type ReactNode } from "react";
import { Logo, Action } from "./ui/common";
export const nav = [
  ["Workspace", "Overview", "", LayoutDashboard],
  ["", "Campaigns", "campaigns", Megaphone],
  ["", "AI Copilot", "copilot", Sparkles],
  ["Audience", "Customers", "customers", Users],
  ["", "Segments", "segments", Layers],
  ["Engagement", "Automations", "automations", Workflow],
  ["", "Templates", "templates", Files],
  ["Performance", "Experiments", "experiments", FlaskConical],
  ["", "Analytics", "analytics", ChartColumn],
  ["", "AI Insights", "insights", Lightbulb],
  ["", "Settings", "settings", Settings],
] as const;
export function Sidebar({
  name = "UrbanNest",
  path = "",
  close,
  profile = "Demo user",
}: {
  name?: string;
  path?: string;
  close?: () => void;
  profile?: string;
}) {
  return (
    <aside>
      <div className="row between">
        <Logo />
        {close && (
          <button className="mobile" onClick={close} aria-label="Close">
            <X />
          </button>
        )}
      </div>
      <Link className="shop" href="/dashboard/settings" onClick={close}>
        <span>
          <Store />
        </span>
        {name}
        <ChevronsUpDown className="ml-auto" />
      </Link>
      {nav.map(([group, text, key, Icon]) => (
        <div key={text} className={key === "settings" ? "mt-auto pt-6" : ""}>
          {group && <small>{group}</small>}
          <Link
            className={"nav " + (path === key ? "active" : "")}
            href={"/dashboard/" + key}
            onClick={close}
          >
            <Icon />
            {text}
          </Link>
        </div>
      ))}
      <Link
        className="nav border-t mt-3 pt-4"
        href="/dashboard/settings"
        onClick={close}
      >
        <b className="avatar">{profile.slice(0, 2).toUpperCase()}</b>
        {profile}
      </Link>
    </aside>
  );
}
export function Range({
  value,
  change,
}: {
  value: string;
  change: (s: string) => void;
}) {
  return (
    <div className="datepick">
      <CalendarDays />
      {value}
      <ChevronDown />
      <select
        aria-label="Date range"
        value={value}
        onChange={(e) => change(e.target.value)}
      >
        {[
          "Today",
          "Last 7 days",
          "Last 30 days",
          "Last 90 days",
          "Custom range",
        ].map((x) => (
          <option key={x}>{x}</option>
        ))}
      </select>
    </div>
  );
}
export function Create() {
  return (
    <Action to="/dashboard/campaigns/new">
      <Plus />
      Create campaign
    </Action>
  );
}
export function Shell({
  name,
  path,
  children,
  links,
  notice,
  profile,
}: {
  name: string;
  path: string;
  children: ReactNode;
  links: [string, string][];
  notice: ReactNode;
  profile: string;
}) {
  const [hide, toggle] = useState(false),
    [open, set] = useState(""),
    [q, query] = useState("");
  return (
    <div className={"shell " + (hide ? "collapsed" : "")}>
      <Sidebar
        name={name}
        profile={profile}
        path={path}
        close={() => toggle(false)}
      />
      <div className="min-w-0 flex-1">
        <header>
          <button aria-label="Toggle navigation" onClick={() => toggle(!hide)}>
            <Menu className="mobile" />
            <PanelLeft className="desktop" />
          </button>
          <span className="desktop">
            {name}　/　{nav.find((n) => n[2] === path)?.[1]}
          </span>
          <div className="flex-1" />
          <button
            className="row"
            onClick={() => set("Search")}
            aria-label="Global search"
          >
            <Search />
            <span className="desktop">Search</span>
          </button>
          <button
            aria-label="Notifications"
            className="relative"
            onClick={() => set("Notifications")}
          >
            <Bell />
            <i className="absolute right-0 top-0 rounded-full size-2 bg-primary" />
          </button>
          <span className="badge">
            {profile === "Demo user" ? "Demo · " : ""}Simulated
          </span>
          <Link href="/dashboard/settings" className="avatar">
            {profile.slice(0, 2).toUpperCase()}
          </Link>
        </header>
        {open && (
          <div className="overlay" onClick={() => set("")}>
            <div
              className="panel stack"
              role="dialog"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="row between">
                <h2>{open}</h2>
                <button onClick={() => set("")}>
                  <X />
                </button>
              </div>
              {open === "Search" ? (
                <>
                  <input
                    autoFocus
                    placeholder="Find pages, customers and campaigns"
                    value={q}
                    onChange={(e) => query(e.target.value)}
                  />
                  {links
                    .filter(([n]) => n.toLowerCase().includes(q.toLowerCase()))
                    .slice(0, 10)
                    .map(([n, to]) => (
                      <Link
                        className="link"
                        key={to}
                        href={to}
                        onClick={() => set("")}
                      >
                        {n}
                      </Link>
                    ))}
                </>
              ) : (
                notice
              )}
            </div>
          </div>
        )}
        <main className="workspace stack">{children}</main>
      </div>
    </div>
  );
}
