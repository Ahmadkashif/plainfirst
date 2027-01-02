import { z } from "zod";
import { isKey, listNames } from "../engine/allergens.ts";
import { at } from "../engine/plan.ts";
import { db } from "../server/db.ts";
import { Oops } from "../server/errors.ts";
import type { Scoped } from "../server/scoped.ts";
import { nowIso } from "./clock.ts";
import { type Answer, questions } from "./open.ts";

export type Actor = { id: string; userId: string | null; userName: string; data: Scoped; record: (action: string, subject?: string | null, before?: unknown, after?: unknown) => void };
export type PlantRow = { id: string; timezone: string; address: string; reviewers: string };
export type LineRow = { id: string; name: string; hours: string; washes: string; wash_minutes: number; full_clean: number; quick_clean: number; setup_change: number; overnight: number; closed: string; full_steps: string; tests: string; now_state: "clean" | "unknown" | "product"; now_product: string | null; now_allergens: string; now_since: string | null; floor_note: string | null; floor_note_at: string | null };
export type ProductRow = { id: string; name: string; code: string; ingredients: string; allergens: string; setup: string; clean_before: number; speeds: string; confirmed_by: string | null; confirmed_at: string | null; /** Answers by question, and words from a list's allergen column that we don't know. See open.ts. */ settled: string; given: string; retired: number };
export type OrderRow = { id: string; number: string; product_id: string; qty: number; made: number; due: string; earliest: string | null; customer: string; rush: number; status: "open" | "hold" | "done"; created_at: string };
export type PairRow = { id: string; from_product: string; to_product: string; minutes: number | null };
export type PlanRow = { id: string; number: number; status: "draft" | "issued" | "replaced"; start: string; input: string; suggested: string; by_due: string; by_ladder: string; own: string | null; chosen: "suggested" | "own"; made_by: string; issued_by: string | null; issued_at: string | null; created_at: string };
export type TaskRow = { id: string; plan_id: string; line_id: string; seq: number; kind: "run" | "full" | "quick" | "setup" | "wash"; status: "planned" | "going" | "failed" | "done" | "skipped"; planned_start: string; planned_end: string; order_id: string | null; product_id: string | null; product_name: string; allergens: string; from_name: string; leaving: string; why: string; steps: string; qty: number | null; made: number | null; lot: string; late: number; part: number; parts: number; started_at: string | null; started_by: string | null; finished_at: string | null; finished_by: string | null; was: string | null; note: string; reviewed_at: string | null; reviewed_by: string | null; review_note: string; created_at: string };
export type Swab = { surface: string; method: string; result: string; limit: string; ok: boolean };
export type TryRow = { id: string; task_id: string; number: number; started_at: string; finished_at: string; steps: string; looked_clean: number; tests: string; passed: number; correction: string; note: string; done_by: string; created_at: string };

export const all = { limit: 100_000 };
export const plantOf = (data: Scoped): PlantRow => data.list<PlantRow>("plant")[0] ?? data.insert<PlantRow>("plant", {});
/** In the order they were added. Rows of one pasted list share a moment, and their ids are random, so neither can decide. */
function inOrder<T extends { id: string }>(table: "line" | "customer_order", rows: T[]): T[] {
  if (rows.length < 2) return rows; const ws = (rows[0] as unknown as { workspace_id: string }).workspace_id;
  const n = new Map((db().prepare(`select id from "${table}" where workspace_id = ? order by created_at, rowid`).all(ws) as { id: string }[]).map((r, i) => [r.id, i])); return rows.sort((a, b) => n.get(a.id)! - n.get(b.id)!);
}
export const linesOf = (data: Scoped) => inOrder("line", data.list<LineRow>("line", all));
/** Orders by due date. Those with the same due date stay in the order they were added, so the same list always gives the same plan. */
export const ordersByDue = (data: Scoped, where: Record<string, unknown> = {}) => inOrder("customer_order", data.list<OrderRow>("customer_order", { where, ...all })).sort((a, b) => (a.due < b.due ? -1 : a.due > b.due ? 1 : 0));
export const productsOf = (data: Scoped) => data.list<ProductRow>("product", { where: { retired: 0 }, order: "name", ...all });
export const allergensOf = (p: { allergens: string }) => JSON.parse(p.allergens) as string[];
export const says = (keys: string[]) => (keys.length ? listNames(keys) : "No allergens");
export const latest = (data: Scoped, status: PlanRow["status"]) => data.list<PlanRow>("plan", { where: { status }, order: "number", desc: true, limit: 1 })[0];

const text = (max: number) => z.string().trim().max(max, `Use at most ${max} characters`);
const name = (what: string, max = 100) => text(max).min(1, `Give the ${what} a name`);
const minutes = (max = 1440) => z.coerce.number({ error: "Write a number of minutes" }).int("Use whole minutes").min(0, "Use 0 or more minutes").max(max, `Use at most ${max} minutes`);
export const When = z.string().refine(s => { try { at(s); return true; } catch { return false; } }, "Write a real date");
const keys = z.array(z.string().refine(isKey, "is not an allergen we know")).max(60).transform(a => [...new Set(a)]);
const Hours = z.array(z.tuple([z.number().int().min(0).max(1440), z.number().int().min(1).max(2160)]).refine(([a, b]) => b > a, "A day must close after it opens").refine(([a, b]) => b - a <= 1440, "A day can't be longer than 24 hours").nullable()).length(7).refine(h => h.some(Boolean), "Open the line on at least one day");
export const Line = z.object({ name: name("line"), hours: Hours, washes: z.array(z.boolean()).length(7), wash_minutes: minutes(), full_clean: minutes().min(1, "A full clean takes at least a minute"), quick_clean: minutes(), setup_change: minutes(), overnight: z.boolean(), closed: z.array(z.iso.date()).max(400), full_steps: z.array(name("step", 300)).min(1, "Write at least one cleaning step").max(40), tests: z.array(z.object({ surface: name("surface"), method: name("method"), limit: text(60) })).max(20) });
export const LineChange = Line.partial();
export const LineNow = z.object({ now: z.enum(["clean", "unknown", "product"]), product_id: z.string().optional() });
/** Answers about words in the ingredients: an allergen, or "" for none. */
const Settled = z.record(z.string().max(300), z.string().max(60).refine(k => k === "" || isKey(k), "is not an allergen we know"));
export const Product = z.object({ name: name("product", 160), code: text(60).default(""), ingredients: text(10_000).default(""), allergens: keys.default([]), setup: text(60).default(""), clean_before: z.boolean().default(false), speeds: z.record(z.string(), z.coerce.number({ error: "Write a number" }).min(0, "Use 0 or more").max(10_000_000)).default({}), settled: Settled.default({}), confirm: z.boolean().default(false) });
export const ProductChange = z.object({ name: name("product", 160), code: text(60), ingredients: text(10_000), allergens: keys, setup: text(60), clean_before: z.boolean(), speeds: z.record(z.string(), z.coerce.number({ error: "Write a number" }).min(0, "Use 0 or more").max(10_000_000)), settled: Settled, confirm: z.boolean() }).partial();
export const Order = z.object({ number: text(60).default(""), product_id: z.string().min(1, "Choose a product"), qty: z.coerce.number({ error: "Write a quantity" }).positive("The quantity must be more than 0").max(1e9), due: When, earliest: When.nullish().or(z.literal("").transform(() => null)), customer: text(100).default(""), rush: z.boolean().default(false) });
export const OrderChange = z.object({ number: text(60), product_id: z.string(), qty: z.coerce.number({ error: "Write a quantity" }).positive("The quantity must be more than 0").max(1e9), due: When, earliest: When.nullable().or(z.literal("").transform(() => null)), customer: text(100), rush: z.boolean(), status: z.enum(["open", "hold", "done"]) }).partial();

/** Only lines of this workspace, only real speeds. */
export const speedsFor = (data: Scoped, speeds: Record<string, number>) => { const ids = new Set(linesOf(data).map(l => l.id)); return Object.fromEntries(Object.entries(speeds).filter(([id, v]) => { if (!ids.has(id)) throw new Oops(400, "That line doesn't exist."); return v > 0; })); };
/** Adds a person's answers to a product, and the allergens they name. With confirm, every word must have an answer. */
export function settle(ws: Actor, p: { ingredients: string; allergens: string[]; given: string[]; settled: Record<string, Answer> }, answers: Record<string, string>, confirm: boolean) {
  const ids = new Set(questions({ ...p, settled: {} }).map(q => q.id)), settled = { ...p.settled }, allergens = [...p.allergens];
  for (const [id, key] of Object.entries(answers)) { if (!ids.has(id)) continue; settled[id] = { key, by: ws.userName, at: nowIso() }; if (key && !allergens.includes(key)) allergens.push(key); }
  // someone who confirms a product without ingredients says so themselves
  if (confirm && !allergens.length) settled["nothing|"] ??= { key: "", by: ws.userName, at: nowIso() };
  const open = questions({ ...p, allergens, settled }); if (confirm && open.length) throw new Oops(409, `Settle ${open.slice(0, 3).map(q => `"${q.word}"`).join(", ")}${open.length > 3 ? ` and ${open.length - 3} more` : ""} first. Say which allergen each one has, or that it has none.`, "open");
  return { settled, allergens };
}
export const confirmed = (ws: Actor) => ({ confirmed_by: ws.userName, confirmed_at: nowIso() });

export const DEFAULT_STEPS = ["Clear all product and packaging off the line", "Take apart the parts that hold product", "Dry clean: scrape, brush and vacuum", "Wash with detergent", "Rinse", "Sanitize and let dry", "Put back together and check for leftover product"];
/** What the floor sees, by line: the runs and cleans of the plan in force, and anything still going from an earlier one. */
export const tasksOn = (workspace: string, line: string) => db().prepare("select t.* from task t join plan p on p.id = t.plan_id where t.workspace_id = ? and t.line_id = ? and (p.status = 'issued' or t.status in ('going', 'failed')) order by p.number, t.seq").all(workspace, line) as TaskRow[];
