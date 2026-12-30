"use client";

import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from "react";

/**
 * The demo's fake data. It lives in this browser tab only (sessionStorage) and starts fresh every
 * session. In Best accuracy mode, control names and values on screen go to the planner with each request, so the copy asks for made-up details.
 */

export const STATUSES = ["To do", "Doing", "Done"] as const;
export type Status = (typeof STATUSES)[number];
export const PRIORITIES = ["Low", "Normal", "High"] as const;
export type Priority = (typeof PRIORITIES)[number];
export const INDUSTRIES = ["Hospitality", "Trades", "Retail", "Health", "Tourism"] as const;

export interface Project {
  id: string;
  name: string;
  client: string;
  status: Status;
  budget: number;
  priority: Priority;
  tasks: string[];
}
export interface Client {
  id: string;
  name: string;
  industry: (typeof INDUSTRIES)[number];
}
export interface Settings {
  weekStart: "Monday" | "Sunday";
  digest: boolean;
  currency: "AUD" | "NZD";
}
interface Data {
  projects: Project[];
  clients: Client[];
  settings: Settings;
}

const SEED: Data = {
  clients: [
    { id: "c1", name: "Coastline Cafe", industry: "Hospitality" },
    { id: "c2", name: "Mooloolaba Surf Co", industry: "Retail" },
    { id: "c3", name: "Hinterland Physio", industry: "Health" },
    { id: "c4", name: "Saltwater Plumbing", industry: "Trades" },
  ],
  projects: [
    { id: "p1", name: "Website refresh", client: "Coastline Cafe", status: "Doing", budget: 12000, priority: "High", tasks: ["New menu page", "Online bookings"] },
    { id: "p2", name: "Summer campaign", client: "Mooloolaba Surf Co", status: "To do", budget: 8000, priority: "Normal", tasks: [] },
    { id: "p3", name: "Booking app", client: "Hinterland Physio", status: "To do", budget: 24000, priority: "Normal", tasks: [] },
    { id: "p4", name: "Quote templates", client: "Saltwater Plumbing", status: "Done", budget: 3000, priority: "Low", tasks: ["Job sheet", "Quote PDF"] },
  ],
  settings: { weekStart: "Monday", digest: true, currency: "AUD" },
};

const KEY = "voice-demo-data";

interface Store extends Data {
  addProject: (p: Omit<Project, "id">) => Project;
  setStatus: (id: string, status: Status) => void;
  addClient: (c: Omit<Client, "id">) => void;
  removeClient: (id: string) => void;
  setSettings: (s: Partial<Settings>) => void;
  reset: () => void;
}

const Ctx = createContext<Store | null>(null);

export function DemoStore({ children }: { children: ReactNode }) {
  const [data, setData] = useState<Data>(SEED);
  const [loaded, setLoaded] = useState(false);

  useEffect(() => {
    try {
      const saved = sessionStorage.getItem(KEY);
      if (saved) setData(JSON.parse(saved) as Data);
    } catch {}
    setLoaded(true);
  }, []);
  useEffect(() => {
    if (!loaded) return;
    try {
      sessionStorage.setItem(KEY, JSON.stringify(data));
    } catch {}
  }, [data, loaded]);

  const id = () => Math.random().toString(36).slice(2, 9);
  const addProject = useCallback((p: Omit<Project, "id">) => {
    const project = { ...p, id: id() };
    setData((d) => ({ ...d, projects: [...d.projects, project] }));
    return project;
  }, []);
  const setStatus = useCallback((pid: string, status: Status) => setData((d) => ({ ...d, projects: d.projects.map((p) => (p.id === pid ? { ...p, status } : p)) })), []);
  const addClient = useCallback((c: Omit<Client, "id">) => setData((d) => ({ ...d, clients: [...d.clients, { ...c, id: id() }] })), []);
  const removeClient = useCallback((cid: string) => setData((d) => ({ ...d, clients: d.clients.filter((c) => c.id !== cid) })), []);
  const setSettings = useCallback((s: Partial<Settings>) => setData((d) => ({ ...d, settings: { ...d.settings, ...s } })), []);
  const reset = useCallback(() => setData(SEED), []);

  const value = useMemo(() => ({ ...data, addProject, setStatus, addClient, removeClient, setSettings, reset }), [data, addProject, setStatus, addClient, removeClient, setSettings, reset]);
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function useDemo(): Store {
  const s = useContext(Ctx);
  if (!s) throw new Error("useDemo needs <DemoStore>");
  return s;
}

export const money = (n: number, currency = "AUD") => `${currency === "NZD" ? "NZ$" : "A$"}${n.toLocaleString("en-AU")}`;

/** A pretend task list, made up from the brief in the browser. No AI involved. */
export function makeTasks(name: string, priority: Priority, brief: string): string[] {
  const words = brief
    .toLowerCase()
    .split(/[^a-z]+/)
    .filter((w) => w.length > 3)
    .slice(0, 3);
  const base = ["Kick-off call", `Scope ${name || "the project"}`, "First draft", "Client review", "Go live"];
  const extra = words.map((w) => `Sort out the ${w}`);
  return priority === "High" ? ["Book the team in this week", ...base, ...extra] : [...base, ...extra];
}
