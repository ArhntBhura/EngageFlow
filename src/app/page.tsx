"use client";
import {
  Sparkles,
  ArrowRight,
  Mail,
  Users,
  ShoppingCart,
  LayoutDashboard,
  Workflow,
  ChartNoAxesCombined,
  Layers,
  FlaskConical,
  MessageCircle,
  ChevronRight,
  Menu,
  X,
} from "lucide-react";
import { useState } from "react";
import { motion } from "motion/react";
import { Logo, Action, Panel } from "@/components/ui/common";
import { Sidebar, Range, Create } from "@/components/shell";
import { Stats } from "@/components/stats";
import Link from "next/link";
function Paths({ right = false }) {
  return (
    <div aria-hidden className={right ? "paths right" : "paths"}>
      <svg viewBox="0 0 330 440" preserveAspectRatio="none">
        <path
          d="M-20 197H100Q153 197 153 144V132Q153 84 202 84H338M-20 267H166Q226 267 226 324V350Q226 408 286 408H350"
          stroke="#90cfc5"
          strokeWidth="1.5"
          strokeDasharray="5 6"
          fill="none"
        />
        {[
          [74, 197],
          [259, 84],
          [226, 355],
          [59, 267],
        ].map(([x, y]) => (
          <circle key={x} cx={x} cy={y} r="4.5" fill="#59c4b1" stroke="white" />
        ))}
      </svg>
      <span>
        {right ? (
          <Users color="#8054e7" />
        ) : (
          <svg viewBox="0 0 36 36">
            <path fill="#23bd68" d="M3 34l2-9A16 16 0 1 1 11 32Z" />
            <path
              fill="white"
              d="M12 9q-5 2-2 9t12 10q5 1 6-5l-6-3-2 3q-4-2-7-7l2-2-2-5Z"
            />
          </svg>
        )}
      </span>
      <span>
        {right ? <ShoppingCart color="#eb8e22" /> : <Mail color="#377dea" />}
      </span>
    </div>
  );
}
const series = [
  [2, 5, 4, 10, 6, 8, 13, 11, 10, 16, 14, 18, 15, 20, 22, 19, 23, 30],
  [4, 8, 6, 11, 13, 7, 9, 14, 12, 10, 17, 15, 21, 18, 19, 27, 23, 29],
  [2, 7, 10, 6, 8, 16, 12, 14, 9, 12, 17, 14, 20, 21, 17, 24, 22, 28],
  [5, 6, 10, 8, 14, 12, 17, 15, 13, 19, 15, 21, 18, 24, 21, 23, 29, 28],
];
function Preview() {
  const [range, set] = useState("Last 30 days"),
    [from, start] = useState("2026-05-01"),
    [to, end] = useState("2026-05-14");
  const days =
    range === "Custom range"
      ? Math.max(1, 1 + (Date.parse(to) - Date.parse(from)) / 86400000) || 1
      : parseInt(range.split(" ")[1]) || 1;
  const format = (v: number) =>
    Math.round((v * days) / 30).toLocaleString("en-IN");
  return (
    <div className="preview">
      <Sidebar />
      <div className="preview-body stack">
        <div className="row between">
          <h2>Overview</h2>
          <div className="row">
            <Range value={range} change={set} />
            <Create />
          </div>
        </div>
        {range === "Custom range" && (
          <div className="row">
            <input
              type="date"
              value={from}
              max={to}
              onChange={(e) => start(e.target.value)}
            />
            <input
              type="date"
              value={to}
              min={from}
              onChange={(e) => end(e.target.value)}
            />
          </div>
        )}
        <Stats
          stats={[
            "Total revenue",
            "Messages sent",
            "Conversion rate",
            "Active customers",
          ].map((name, i) => ({
            name,
            value: [
              "₹" + format(1284650),
              format(24860),
              "4.82%",
              Math.round(
                1842 * Math.min(1, Math.sqrt(days / 30)),
              ).toLocaleString(),
            ][i],
            change: [18.6, 12.4, 8.2, 14.2][i],
            points: series[i].slice(-Math.min(18, days + 3)),
          }))}
        />
        <div className="preview-grid">
          <Panel
            title="Revenue overview"
            extra={<span className="legend">Revenue</span>}
          >
            <svg viewBox="0 0 540 150" className="w-full">
              <defs>
                <linearGradient id="area" x2="0" y2="1">
                  <stop stopColor="#35c6ae" stopOpacity=".32" />
                  <stop offset="1" stopColor="#35c6ae" stopOpacity="0" />
                </linearGradient>
              </defs>
              {[18, 58, 98, 138].map((y, i) => (
                <g key={y}>
                  <text x="0" y={y} fontSize="10" fill="#64748b">
                    ₹{Math.round(((90 - i * 30) * days) / 30)}k
                  </text>
                  <path
                    d={`M44 ${y - 3}H540`}
                    stroke="#e2e8f0"
                    strokeDasharray="4"
                  />
                </g>
              ))}
              <path
                d="M44 119Q72 115 86 95T126 98 T180 81 T226 78 T283 63 T330 56 T392 45 T441 46 T495 32 T540 11V140H44"
                fill="url(#area)"
              />
              <path
                d="M44 119Q72 115 86 95T126 98 T180 81 T226 78 T283 63 T330 56 T392 45 T441 46 T495 32 T540 11"
                fill="none"
                stroke="#0d9488"
                strokeWidth="3"
              />
            </svg>
          </Panel>
          <Panel
            title={
              <span className="row">
                <Sparkles color="#0f9684" />
                AI insights
              </span>
            }
          >
            <Link
              href="/dashboard/copilot?goal=Recover%20abandoned%20carts"
              className="block rounded-lg bg-teal-50 p-4"
            >
              <b>Cart recovery opportunity</b>
              <p>Reach shoppers who left items in their cart this week.</p>
              <span className="row link mt-2">
                Create campaign <ArrowRight />
              </span>
            </Link>
          </Panel>
        </div>
      </div>
    </div>
  );
}
const features = [
  [
    "AI campaign copilot",
    "Turn a goal into a targeted campaign, with editable messages and audience rules.",
    Sparkles,
    "copilot",
  ],
  [
    "Customer segmentation",
    "Group customers by purchases, activity and preferences.",
    Layers,
    "segments",
  ],
  [
    "Visual journeys",
    "Connect triggers, delays and decisions on a visual canvas.",
    Workflow,
    "automations",
  ],
  [
    "Campaign experiments",
    "Compare message variants against a holdout group.",
    FlaskConical,
    "experiments",
  ],
  [
    "Revenue analytics",
    "Separate click attribution from estimated incremental revenue.",
    ChartNoAxesCombined,
    "analytics",
  ],
  [
    "Personalized messages",
    "Preview reusable WhatsApp, SMS and email templates.",
    MessageCircle,
    "templates",
  ],
] as const;
export default function Home() {
  const [open, toggle] = useState(false);
  return (
    <div className="landing">
      <header>
        <Logo />
        <nav className={open ? "show" : ""}>
          {["Features", "Automation", "Analytics"].map((n) => (
            <a
              key={n}
              onClick={() => toggle(false)}
              href={"#" + n.toLowerCase()}
            >
              {n}
            </a>
          ))}
        </nav>
        <div className="row">
          <Link href="/login" className="desktop">
            Sign in
          </Link>
          <Action to="/demo">
            Try Live Demo <ArrowRight />
          </Action>
          <button
            className="mobile"
            aria-label="Menu"
            onClick={() => toggle(!open)}
          >
            {open ? <X /> : <Menu />}
          </button>
        </div>
      </header>
      <main>
        <div className="hero">
          <Paths />
          <Paths right />
          <motion.div
            initial={{ opacity: 0.8, y: 7 }}
            animate={{ opacity: 1, y: 0 }}
            className="intro"
          >
            <span className="eyebrow">
              <Sparkles />
              AI-powered marketing automation
            </span>
            <h1>
              Turn customer conversations
              <br /> <em>into repeat purchases.</em>
            </h1>
            <p>
              Build targeted campaigns, automate customer journeys and
              <br className="desktop" /> measure the revenue your marketing
              actually creates.
            </p>
            <div className="row justify-center">
              <Action to="/demo">
                Try Live Demo <ArrowRight />
              </Action>
              <Action to="/dashboard" secondary>
                <LayoutDashboard />
                Explore Dashboard
              </Action>
            </div>
          </motion.div>
          <Preview />
        </div>
        <p className="text-center text-xs mt-5">
          Interactive preview · Illustrative simulated data for UrbanNest
        </p>
        <section id="features">
          <h2>From first contact to repeat purchase</h2>
          <div className="grid gap-4 md:grid-cols-3">
            {features.map(([name, text, Icon, path]) => (
              <Link
                id={path === "automations" ? "automation" : path}
                key={path}
                className="panel stack"
                href={"/dashboard/" + path}
              >
                <Icon className="text-primary" />
                <h3>
                  {name} <ChevronRight className="inline" />
                </h3>
                <p>{text}</p>
              </Link>
            ))}
          </div>
        </section>
        <section className="text-center bg-teal-50">
          <h2>Build your first campaign</h2>
          <Action to="/demo">
            Try Live Demo <ArrowRight />
          </Action>
        </section>
      </main>
      <footer>
        <Logo />
        <Link href="/login">Sign in</Link>
      </footer>
    </div>
  );
}
