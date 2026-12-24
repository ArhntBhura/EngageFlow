"use client";
import Link from "next/link";
import { useState, useEffect, type ReactNode } from "react";
import { Search, ChevronLeft, ChevronRight, ArrowUpDown } from "lucide-react";
import { Button } from "./button";
export function Logo() {
  return (
    <Link href="/" className="logo">
      <svg width="35" height="35" viewBox="0 0 36 36" fill="none" aria-hidden>
        <path
          d="M3 17C3 8 9 3 18 3H33L27 10H18C13 10 10 13 10 18V26L3 33Z"
          fill="#0d9488"
        />
        <path d="M13 18C13 15 15 13 18 13H32L26 20H13Z" fill="#14b8a6" />
        <path d="M13 23H28L22 30H13Z" fill="#0f766e" />
      </svg>
      EngageFlow
    </Link>
  );
}
export function Action({
  to,
  children,
  secondary = false,
}: {
  to: string;
  children: ReactNode;
  secondary?: boolean;
}) {
  return (
    <Button asChild variant={secondary ? "outline" : "default"}>
      <Link href={to}>{children}</Link>
    </Button>
  );
}
export function Panel({
  title,
  children,
  extra,
}: {
  title?: ReactNode;
  children: ReactNode;
  extra?: ReactNode;
}) {
  return (
    <section className="panel">
      {title && (
        <div className="row between mb-4">
          <h2>{title}</h2>
          {extra}
        </div>
      )}
      {children}
    </section>
  );
}
export function Select({
  label,
  value,
  options,
  onChange,
}: {
  label: string;
  value: string;
  options: readonly string[];
  onChange: (v: string) => void;
}) {
  return (
    <label>
      {label}
      <select
        aria-label={label}
        value={value}
        onChange={(e) => onChange(e.target.value)}
      >
        {options.map((o) => (
          <option key={o}>{o}</option>
        ))}
      </select>
    </label>
  );
}
export function Table<T>({
  items,
  columns,
  search,
  size = 12,
}: {
  items: T[];
  columns: Record<string, (t: T) => ReactNode>;
  search?: (t: T) => string;
  size?: number;
}) {
  const [query, set] = useState(""),
    [q, searchFor] = useState(""),
    [page, go] = useState(0),
    [sort, order] = useState(""),
    [desc, reverse] = useState(false);
  useEffect(() => {
    const timer = setTimeout(() => searchFor(query), 160);
    return () => clearTimeout(timer);
  }, [query]);
  const rows = items.filter(
    (t) => !q || search?.(t).toLowerCase().includes(q.toLowerCase()),
  );
  if (sort && columns[sort])
    rows.sort(
      (a, b) =>
        String(columns[sort](a)).localeCompare(
          String(columns[sort](b)),
          undefined,
          { numeric: true },
        ) * (desc ? -1 : 1),
    );
  const p = Math.min(page, Math.max(0, Math.ceil(rows.length / size) - 1));
  return (
    <>
      {search && (
        <div className="search mb-4">
          <Search />
          <input
            aria-label="Search table"
            placeholder="Search…"
            value={query}
            onChange={(e) => {
              set(e.target.value);
              go(0);
            }}
          />
        </div>
      )}
      <div className="overflow-auto">
        <table>
          <thead>
            <tr>
              {Object.keys(columns).map((c) => (
                <th key={c}>
                  {items.length &&
                  ["string", "number"].includes(typeof columns[c](items[0])) ? (
                    <button
                      onClick={() => {
                        reverse(sort === c && !desc);
                        order(c);
                      }}
                    >
                      {c} <ArrowUpDown className="inline size-3" />
                    </button>
                  ) : (
                    c
                  )}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {rows.slice(p * size, p * size + size).map((t, i) => (
              <tr key={i}>
                {Object.entries(columns).map(([c, f]) => (
                  <td key={c}>{f(t)}</td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {!rows.length ? (
        <p className="p-6 text-center">No results to show.</p>
      ) : (
        rows.length > size && (
          <div className="row mt-4 justify-end">
            <small>
              {p * size + 1}–{Math.min(rows.length, (p + 1) * size)} of{" "}
              {rows.length}
            </small>
            <Button
              variant="outline"
              aria-label="Previous page"
              disabled={!p}
              onClick={() => go(p - 1)}
            >
              <ChevronLeft />
            </Button>
            <Button
              variant="outline"
              aria-label="Next page"
              disabled={(p + 1) * size >= rows.length}
              onClick={() => go(p + 1)}
            >
              <ChevronRight />
            </Button>
          </div>
        )
      )}
    </>
  );
}
