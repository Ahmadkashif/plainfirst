/** From the rows in the database to a plan, and from a plan to work on the floor. */
import { join } from "node:path";
import { Worker } from "node:worker_threads";
import { faults } from "../engine/check.ts";
import { at, layOrder, stamp, type Input, type Item, type Line, type Plan } from "../engine/plan.ts";
import type { Made } from "../engine/worker.ts";
import { checked } from "./open.ts";
import { db } from "../server/db.ts";
import { Oops } from "../server/errors.ts";
import type { Scoped } from "../server/scoped.ts";
import { local, nowIso } from "./clock.ts";
import { all, allergensOf, latest, linesOf, ordersByDue, plantOf, productsOf, tasksOn, type Actor, type LineRow, type OrderRow, type PairRow, type PlanRow, type ProductRow, type TaskRow } from "./store.ts";

/** A line's state as the planner needs it. The product on it is given by what it held when it ran, not by today's recipe. */
const LAST = "last:";
function lineFor(ws: string, l: LineRow, start: string, zone: string): { line: Line; ghost?: { id: string; name: string; allergens: string[]; setup: string } } {
  const line: Line = { id: l.id, name: l.name, hours: JSON.parse(l.hours), washes: JSON.parse(l.washes), washMinutes: l.wash_minutes, fullClean: l.full_clean, quickClean: l.quick_clean, setupChange: l.setup_change, overnight: !!l.overnight, closed: JSON.parse(l.closed), now: l.now_state === "clean" ? "clean" : "unknown" };
  const going = tasksOn(ws, l.id).find(t => t.kind === "run" && t.status === "going");
  if (going) { const left = at(going.planned_end) - at(going.planned_start), from = at(local(going.started_at!, zone)); const end = stamp(Math.max(from + left, at(start))); if (end > start) line.freeFrom = end; }
  if (l.now_state !== "product") return { line };
  const p = l.now_product ? (db().prepare("select * from product where id = ? and workspace_id = ?").get(l.now_product, ws) as ProductRow | undefined) : undefined, id = LAST + l.id;
  line.now = { product: id }; return { line, ghost: { id, name: p?.name ?? "the last product", allergens: JSON.parse(l.now_allergens), setup: p?.setup ?? "" } };
}
export type Snapshot = Input & { names: Record<string, { number: string; customer: string; qty: number }>; /** What the plan was built on, to notice later that it changed. */ facts: Record<string, string> };
const lineFacts = (l: LineRow) => JSON.stringify([l.now_state, recipe(JSON.parse(l.now_allergens)), l.hours, l.washes, l.wash_minutes, l.full_clean, l.quick_clean, l.setup_change, l.overnight, l.closed]);
const pairFacts = (pairs: PairRow[], products: Set<string>) => JSON.stringify(pairs.filter(p => products.has(p.from_product) || products.has(p.to_product)).map(p => [p.from_product, p.to_product, p.minutes]).sort());

/** What still has to be made, not counting a run that is going now. A rest of under half a percent is rounding. */
export function leftOf(ws: string, o: OrderRow): number { const going = (db().prepare("select coalesce(sum(qty), 0) n from task where workspace_id = ? and order_id = ? and kind = 'run' and status = 'going'").get(ws, o.id) as { n: number }).n, left = o.qty - o.made - going; return left > o.qty * 0.005 ? left : 0; }

export function inputFor(ws: { id: string; data: Scoped }, start: string, until?: string): Snapshot {
  const { data } = ws, zone = plantOf(data).timezone, rows = linesOf(data), products = productsOf(data), byId = new Map(products.map(p => [p.id, p]));
  const orders = ordersByDue(data, { status: "open" }).map(o => ({ ...o, left: leftOf(ws.id, o) })).filter(o => o.left > 0 && (!until || o.due.slice(0, 10) <= until));
  if (!rows.length) throw new Oops(400, "Add a line first.", "no_lines"); if (!orders.length) throw new Oops(400, "There are no open orders to plan. Add an order first.", "no_orders");
  if (orders.length > 300) throw new Oops(400, "That is more than 300 orders. Choose an earlier last due date and plan in two rounds.");
  const used = new Set(orders.map(o => o.product_id)), open = products.filter(p => used.has(p.id)), wait = open.filter(p => !checked(p));
  if (wait.length) throw new Oops(400, `Someone has to check the allergens of ${wait.slice(0, 3).map(p => p.name).join(", ")}${wait.length > 3 ? ` and ${wait.length - 3} more` : ""} first. Open Products to do that.`, "unconfirmed");
  const missing = orders.find(o => !byId.has(o.product_id)); if (missing) throw new Oops(400, `Order ${missing.number || "without a number"} is for a product that was retired. Change or remove the order.`);
  const got = rows.map(l => lineFor(ws.id, l, start, zone)), kept = new Set(open.map(p => p.id));
  const speedless = open.find(p => !Object.entries(JSON.parse(p.speeds) as Record<string, number>).some(([id, v]) => v > 0 && rows.some(l => l.id === id))); if (speedless) throw new Oops(400, `Write how fast ${speedless.name} runs on at least one line. Open Products to do that.`);
  const own = open.map((p, i) => ({ id: p.id, sort: String(i).padStart(6, "0"), name: p.name, allergens: allergensOf(p), setup: p.setup, cleanBefore: !!p.clean_before, speed: JSON.parse(p.speeds) as Record<string, number> }));
  // a line may still hold a product that isn't in this plan, or hold it from before its recipe changed
  const pairs = data.list<PairRow>("pair_rule", all), ghosts = got.flatMap(g => (g.ghost ? [{ ...g.ghost, speed: {} }] : []));
  const last = new Map(rows.map(l => [l.id, l.now_product]));
  const same = got.map(g => { const p = own.find(x => x.id === last.get(g.line.id)); if (g.ghost && p && JSON.stringify([...p.allergens].sort()) === JSON.stringify([...g.ghost.allergens].sort())) g.line.now = { product: p.id }; return g.line; });
  return { start, lines: same, products: [...own, ...ghosts.filter(g => same.some(l => typeof l.now === "object" && l.now.product === g.id))],
    orders: orders.map(o => ({ id: o.id, product: o.product_id, qty: o.left, due: o.due, ...(o.earliest ? { from: o.earliest } : {}), rush: !!o.rush, customer: o.customer })),
    pairs: [...pairs.filter(p => kept.has(p.from_product) && kept.has(p.to_product)).map(p => ({ from: p.from_product, to: p.to_product, full: true, minutes: p.minutes })),
      ...same.flatMap(l => { const id = typeof l.now === "object" ? l.now.product : "", was = last.get(l.id); return id.startsWith(LAST) ? pairs.filter(p => p.from_product === was && kept.has(p.to_product)).map(p => ({ from: id, to: p.to_product, full: true, minutes: p.minutes })) : []; })],
    names: Object.fromEntries(orders.map(o => [o.id, { number: o.number, customer: o.customer, qty: o.left }])),
    facts: { ...Object.fromEntries(rows.map(l => [l.id, lineFacts(l)])), pairs: pairFacts(pairs, kept) } };
}

const kept = globalThis as typeof globalThis & { __plans?: { going: number; queue: (() => void)[]; by: Set<string> } };
const jobs = () => (kept.__plans ??= { going: 0, queue: [], by: new Set() });
/** Two plans at a time on this server, one for each workspace. */
async function inWorker(ws: string, input: Input): Promise<Made> {
  const j = jobs(); if (j.by.has(ws)) throw new Oops(409, "A plan is already being made. Wait a few seconds and look again.", "busy"); if (j.queue.length > 50) throw new Oops(503, "Many plans are being made right now. Try again in a minute."); j.by.add(ws);
  try {
    if (j.going >= 2) await new Promise<void>(r => j.queue.push(r)); else j.going++;
    try {
      return await new Promise<Made>((ok, no) => {
        const w = new Worker(/* turbopackIgnore: true */ join(process.cwd(), "src/engine/worker.ts"), { workerData: input, execArgv: ["--disable-warning=ExperimentalWarning"], resourceLimits: { maxOldGenerationSizeMb: 512 } });
        const stop = setTimeout(() => { no(new Oops(500, "The plan took too long. Plan fewer orders at once.")); void w.terminate(); }, 90_000);
        w.on("message", (m: { made?: Made; error?: string }) => { clearTimeout(stop); if (m.made) ok(m.made); else if (m.error?.startsWith("FAULT")) { console.error("plan", m.error); no(new Oops(500, "Our second check found a fault in this plan, so we don't show it. Please tell us through the contact page.")); } else no(new Oops(400, m.error ?? "The plan could not be made.")); });
        w.on("error", e => { clearTimeout(stop); console.error("plan", e); no(new Oops(500, "The plan stopped because of a fault. Nothing was changed. Plan again.")); });
      });
    } finally { const next = j.queue.shift(); if (next) next(); else j.going--; }
  } finally { j.by.delete(ws); }
}

export async function makePlan(ws: Actor, opt: { start: string; until?: string }): Promise<PlanRow> {
  const input = inputFor(ws, opt.start, opt.until), made = await inWorker(ws.id, input);
  return db().transaction(() => {
    for (const old of ws.data.list<PlanRow>("plan", { where: { status: "draft" }, ...all })) ws.data.remove("plan", old.id);
    const number = ((db().prepare("select max(number) n from plan where workspace_id = ?").get(ws.id) as { n: number | null }).n ?? 0) + 1;
    const row = ws.data.insert<PlanRow>("plan", { number, start: opt.start, input, suggested: made.suggested, by_due: made.byDue, by_ladder: made.byLadder, made_by: ws.userName });
    ws.record("plan.made", `Plan ${number}`); return row;
  })();
}
export const chosenPlan = (p: PlanRow): Plan => JSON.parse(p.chosen === "own" && p.own ? p.own : p.suggested);

/** A person's own order of runs, laid out by the same rules and looked over by the same checker. */
export function ownOrder(ws: Actor, id: string, lines: string[][]): PlanRow {
  const p = ws.data.get<PlanRow>("plan", id, "That plan"); if (p.status !== "draft") throw new Oops(409, "This plan is already issued. Plan again from now to change it.");
  const input = JSON.parse(p.input) as Snapshot; let own: Plan;
  try { own = layOrder(input, { lines }); } catch (e) { throw new Oops(400, (e as Error).message); }
  const f = faults(input, own); if (f.length) { console.error("own order", f); throw new Oops(500, "Our second check found a fault in this order, so we didn't save it."); }
  ws.record("plan.reordered", `Plan ${p.number}`); return ws.data.update<PlanRow>("plan", id, { own, chosen: "own" });
}

const recipe = (allergens: string[]) => JSON.stringify([...allergens].sort());
/** What changed since the plan was made. A plan built on old facts must not reach the floor. */
export function stale(ws: { id: string; data: Scoped }, p: PlanRow): string | null {
  const was = JSON.parse(p.input) as Snapshot, now = new Map(productsOf(ws.data).map(x => [x.id, x]));
  for (const x of was.products) { if (x.id.startsWith(LAST)) continue; const y = now.get(x.id); if (!y) return `${x.name} was retired.`; if (!checked(y) || recipe(allergensOf(y)) !== recipe(x.allergens)) return `The allergens of ${x.name} changed.`; if (!!y.clean_before !== !!x.cleanBefore) return `The cleaning rule for ${x.name} changed.`; }
  for (const o of was.orders) { const y = ws.data.find<OrderRow>("customer_order", o.id); if (!y || y.status !== "open") return `Order ${was.names[o.id]?.number || "without a number"} is no longer open.`; if (y.product_id !== o.product || leftOf(ws.id, y) !== o.qty) return `Order ${y.number || "without a number"} changed.`; }
  const rows = linesOf(ws.data); for (const l of was.lines) { const y = rows.find(r => r.id === l.id); if (!y) return `${l.name} was removed.`; if (lineFacts(y) !== was.facts[l.id]) return `What is on ${y.name}, or its times, changed.`; } if (rows.length > was.lines.length) return "A line was added.";
  if (pairFacts(ws.data.list<PairRow>("pair_rule", all), new Set(was.orders.map(o => o.product))) !== was.facts.pairs) return "The plant's own cleaning rules changed.";
  return null;
}

type Step = Exclude<Item, { kind: "run" }> | (Extract<Item, { kind: "run" }> & { part: number; of: number; share: number });
/** A run that goes on after a sanitation is two runs for the floor: one before it and one after it. */
export function splitRuns(items: Item[]): Step[] {
  const washes = items.filter(i => i.kind === "wash"), out: Step[] = [];
  for (const it of items) {
    if (it.kind !== "run") { out.push(it); continue; }
    const cuts = washes.filter(w => w.start > it.start && w.end <= it.end).map(w => w.start), groups: [number, number][][] = [[]], whole = it.parts.reduce((s, [a, b]) => s + b - a, 0);
    for (const p of it.parts) { while (cuts.length && p[0] >= cuts[0]) { cuts.shift(); if (groups.at(-1)!.length) groups.push([]); } groups.at(-1)!.push(p); }
    groups.forEach((g, i) => out.push({ ...it, parts: g, start: g[0][0], end: g.at(-1)![1], part: i + 1, of: groups.length, share: g.reduce((s, [a, b]) => s + b - a, 0) / whole }));
  }
  return out.sort((a, b) => a.start - b.start || a.end - b.end);
}

/** Sends a plan to the floor. Work that has started or is finished stays; the rest of the old plan goes. */
export function issue(ws: Actor, id: string): PlanRow {
  return db().transaction(() => {
    const p = ws.data.get<PlanRow>("plan", id, "That plan"); if (p.status !== "draft") throw new Oops(409, "This plan is already issued.");
    const why = stale(ws, p); if (why) throw new Oops(409, `${why} Make the plan again.`, "stale");
    const input = JSON.parse(p.input) as Snapshot, plan = chosenPlan(p), f = faults(input, plan); if (f.length) throw new Oops(500, "Our second check found a fault in this plan, so it was not issued.");
    const old = latest(ws.data, "issued");
    if (old) {
      for (const t of ws.data.list<TaskRow>("task", { where: { plan_id: old.id }, order: "seq", ...all })) {
        if (t.status === "planned") ws.data.remove("task", t.id);
        // a clean that failed or was left half way stays on record, and the new plan starts from a line that isn't clean
        else if (t.kind !== "run" && (t.status === "going" || t.status === "failed")) ws.data.update("task", t.id, { status: "skipped", note: `Not finished. Plan ${p.number} took over.` });
      }
      ws.data.update("plan", old.id, { status: "replaced" });
    }
    const names = new Map(input.products.map(x => [x.id, x])), lines = new Map(linesOf(ws.data).map(l => [l.id, l]));
    for (const l of plan.lines) splitRuns(l.items).forEach((it, i, items) => {
      const line = lines.get(l.line)!, base = { plan_id: id, line_id: l.line, seq: i + 1, kind: it.kind, planned_start: stamp(it.start), planned_end: stamp(it.end) };
      if (it.kind === "run") { const o = input.names[it.order], x = names.get(it.product)!; ws.data.insert("task", { ...base, order_id: it.order, product_id: it.product, product_name: x.name, allergens: x.allergens, qty: o.qty * it.share, late: it.late, part: it.part, parts: it.of }); return; }
      const to = "to" in it ? names.get(it.to) : undefined, before = items.slice(0, i).findLast(x => x.kind === "run"), from = "from" in it ? (it.from ? names.get(it.from) : undefined) : before?.kind === "run" ? names.get(before.product) : undefined;
      ws.data.insert("task", { ...base, product_id: to && !to.id.startsWith(LAST) ? to.id : null, product_name: to?.name ?? "", allergens: to?.allergens ?? [], from_name: from?.name ?? "", leaving: it.kind === "full" ? it.leaving : it.kind === "wash" ? from?.allergens ?? [] : [], why: it.kind === "full" ? it.why : "", steps: it.kind === "full" || it.kind === "wash" ? JSON.parse(line.full_steps) : [] });
    });
    const out = ws.data.update<PlanRow>("plan", id, { status: "issued", issued_by: ws.userName, issued_at: nowIso() }); ws.record("plan.issued", `Plan ${p.number}`); return out;
  })();
}
