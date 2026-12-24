"use client";
import { createContext, useContext } from "react";
import type { Store } from "@/lib/model";
import type { Profile } from "@/lib/customers";
export type Workspace = {
  db: Store;
  people: Profile[];
  demo: boolean;
  groq: boolean;
  role: string;
  save: (type: string, input?: unknown, message?: string) => Promise<boolean>;
  notify: (msg: string) => void;
  api: (url: string, body?: unknown) => Promise<unknown>;
  cash: (v: number) => string;
  when: (at?: number, time?: boolean) => string;
};
export const Context = createContext<Workspace | null>(null);
export function useWorkspace() {
  return useContext(Context)!;
}
