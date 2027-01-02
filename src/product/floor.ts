/** Work on the floor: start and finish runs, do cleans. The rule is checked here again, from what is really on the line. */
import { z } from "zod";
import { leaving, listNames } from "../engine/allergens.ts";
import { db } from "../server/db.ts";
import { Oops } from "../server/errors.ts";
import { nowIso as now } from "./clock.ts";
import { checked } from "./open.ts";
import { tasksOn, type Actor, type LineRow, type OrderRow, type ProductRow, type Swab, type TaskRow, type TryRow } from "./store.ts";

type State = Pick<LineRow, "now_state" | "now_product" | "now_allergens" | "now_since">;
const stateOf = (l: LineRow): State => ({ now_state: l.now_state, now_product: l.now_product, now_allergens: l.now_allergens, now_since: l.now_since });
const open = (t: TaskRow) => t.status === "planned" || t.status === "going" || t.status === "failed";

/** The first thing on a line that isn't finished. Work is done in this order. */
export const nextOn = (ws: { id: string }, line: string) => tasksOn(ws.id, line).find(open);
function mine(ws: Actor, id: string): { t: TaskRow; line: LineRow } {
  const t = ws.data.get<TaskRow>("task", id, "That step"); return { t, line: ws.data.get<LineRow>("line", t.line_id, "That line") };
}
function first(ws: Actor, t: TaskRow) {
  const n = nextOn(ws, t.line_id); if (!n || n.id === t.id) return;
  throw new Oops(409, n.kind === "run" ? `${n.product_name} comes first on this line.` : n.status === "failed" ? "The clean before this did not pass. Clean again and record it first." : `The ${words[n.kind].toLowerCase()} before this isn't recorded yet.`, "gate");
}
export const words = { run: "Run", full: "Full clean", quick: "Quick clean", setup: "Set-up change", wash: "Sanitation" } as const;

export function startRun(ws: Actor, id: string) {
  return db().transaction(() => {
    const { t, line } = mine(ws, id); if (t.kind !== "run" || t.status !== "planned") throw new Oops(409, "This run can't be started.");
    first(ws, t);
    const p = t.product_id ? ws.data.find<ProductRow>("product", t.product_id) : undefined; if (!p) throw new Oops(409, "This product no longer exists. Plan again.");
    const has = JSON.parse(p.allergens) as string[], held = JSON.parse(line.now_allergens) as string[];
    if (!checked(p)) throw new Oops(409, `Someone has to check the allergens of ${p.name} first.`, "gate");
    if ([...has].sort().join() !== [...(JSON.parse(t.allergens) as string[])].sort().join()) throw new Oops(409, `The allergens of ${p.name} changed after this plan was made. Plan again from now.`, "gate");
    if (line.now_state === "unknown") throw new Oops(409, `Nobody has recorded what is on ${line.name}. Do a full clean, or plan again from now.`, "gate");
    const left = line.now_state === "product" ? leaving(held, has) : []; if (left.length) throw new Oops(409, `${listNames(left)} may still be on ${line.name}, and ${p.name} doesn't have it. Plan again from now to get a full clean in between.`, "gate");
    const at = now(); ws.data.update("line", line.id, { now_state: "product", now_product: p.id, now_allergens: has, now_since: at });
    ws.record("run.started", `${p.name} on ${line.name}`); return ws.data.update<TaskRow>("task", id, { status: "going", started_at: at, started_by: ws.userName, was: stateOf(line) });
  })();
}
/** Takes back a start or a finish that was pressed by mistake. */
export function undo(ws: Actor, id: string) {
  return db().transaction(() => {
    const { t, line } = mine(ws, id); if (t.kind !== "run") throw new Oops(409, "A cleaning record can't be taken back. Add a note when it is reviewed.");
    if (t.status === "going") {
      if (line.now_since !== t.started_at) throw new Oops(409, "The line changed after this start.");
      ws.data.update("line", line.id, JSON.parse(t.was!) as State); ws.record("run.start_undone", `${t.product_name} on ${line.name}`);
      const p = db().prepare("select status from plan where id = ?").get(t.plan_id) as { status: string }; if (p.status !== "issued") { ws.data.remove("task", id); return null; }
      return ws.data.update<TaskRow>("task", id, { status: "planned", started_at: null, started_by: null, was: null });
    }
    if (t.status !== "done" && t.status !== "skipped") throw new Oops(409, "There is nothing to take back.");
    const later = tasksOn(ws.id, t.line_id).find(x => x.plan_id === t.plan_id && x.seq > t.seq && x.status !== "planned"); if (later) throw new Oops(409, "Work after this one has started, so it can't be taken back.");
    if ((db().prepare("select status from plan where id = ?").get(t.plan_id) as { status: string }).status !== "issued") throw new Oops(409, "A newer plan took over, so this can't be taken back.");
    if (t.status === "skipped") { ws.record("run.skip_undone", `${t.product_name} on ${line.name}`); return ws.data.update<TaskRow>("task", id, { status: "planned", note: "" }); }
    if (t.order_id) { const o = ws.data.find<OrderRow>("customer_order", t.order_id); if (o) ws.data.update("customer_order", o.id, { made: Math.max(0, o.made - (t.made ?? 0)), status: "open" }); }
    ws.record("run.finish_undone", `${t.product_name} on ${line.name}`); return ws.data.update<TaskRow>("task", id, { status: "going", finished_at: null, finished_by: null, made: null, lot: "" });
  })();
}
export const Finish = z.object({ made: z.coerce.number({ error: "Write how much was made" }).min(0, "Use 0 or more").max(1e9), lot: z.string().trim().max(100).default(""), complete: z.boolean().default(true), note: z.string().trim().max(1000).default("") });
export function finishRun(ws: Actor, id: string, given: z.infer<typeof Finish>) {
  return db().transaction(() => {
    const { t, line } = mine(ws, id); if (t.kind !== "run" || t.status !== "going") throw new Oops(409, "This run isn't going.");
    if (t.order_id) { const o = ws.data.find<OrderRow>("customer_order", t.order_id); if (o) { const made = o.made + given.made; ws.data.update("customer_order", o.id, { made, status: (given.complete && t.part === t.parts) || made >= o.qty ? "done" : "open" }); } }
    ws.record("run.finished", `${t.product_name} on ${line.name}`, undefined, `${given.made} made${given.lot ? `, lot ${given.lot}` : ""}`);
    return ws.data.update<TaskRow>("task", id, { status: "done", finished_at: now(), finished_by: ws.userName, made: given.made, lot: given.lot, note: given.note });
  })();
}
export function skipRun(ws: Actor, id: string, note: string) {
  return db().transaction(() => {
    const { t, line } = mine(ws, id); if (t.kind !== "run" || t.status !== "planned") throw new Oops(409, "Only a run that hasn't started can be skipped."); first(ws, t);
    ws.record("run.skipped", `${t.product_name} on ${line.name}`, undefined, note); return ws.data.update<TaskRow>("task", id, { status: "skipped", note });
  })();
}
export function startClean(ws: Actor, id: string) {
  return db().transaction(() => {
    const { t, line } = mine(ws, id); if (t.kind === "run" || (t.status !== "planned" && t.status !== "failed")) throw new Oops(409, "This clean has already started."); first(ws, t);
    ws.record("clean.started", `${words[t.kind]} on ${line.name}`); return ws.data.update<TaskRow>("task", id, { status: "going", started_at: now(), started_by: t.started_by ?? ws.userName });
  })();
}
const swab = z.object({ surface: z.string().trim().min(1, "Name the surface").max(100), method: z.string().trim().min(1, "Name the test").max(100), result: z.string().trim().min(1, "Write what the test showed").max(100), limit: z.string().trim().max(60).default(""), ok: z.boolean() });
export const Try = z.object({ steps: z.array(z.boolean()).max(40).default([]), looked_clean: z.boolean().default(true), tests: z.array(swab).max(30).default([]), correction: z.string().trim().max(1000).default(""), note: z.string().trim().max(1000).default("") });
/** One try at a clean. It passes only if every step was done, it looked clean and every test was good. */
export function recordTry(ws: Actor, id: string, g: z.infer<typeof Try>): { task: TaskRow; passed: boolean } {
  return db().transaction(() => {
    const { t, line } = mine(ws, id); if (t.kind === "run" || t.status !== "going") throw new Oops(409, "Start this clean first."); first(ws, t);
    const steps = JSON.parse(t.steps) as string[], big = t.kind === "full" || t.kind === "wash", need = big ? (JSON.parse(line.tests) as { surface: string; method: string; limit: string }[]) : [];
    if (big && g.steps.length !== steps.length) throw new Oops(400, "Answer every cleaning step.");
    for (const n of need) if (!g.tests.some(x => x.surface === n.surface && x.method === n.method)) throw new Oops(400, `Record the ${n.method} test of the ${n.surface.toLowerCase()}.`);
    const passed = (!big || g.steps.every(Boolean)) && g.looked_clean && g.tests.every(x => x.ok);
    if (!passed && !g.correction) throw new Oops(400, "Write what you will do about it. It goes on the record.", "correction");
    const at = now(), number = (db().prepare("select count(*) n from clean_try where task_id = ?").get(id) as { n: number }).n + 1;
    ws.data.insert<TryRow>("clean_try", { task_id: id, number, started_at: t.started_at, finished_at: at, steps: steps.map((s, i) => ({ step: s, done: g.steps[i] ?? false })), looked_clean: g.looked_clean, tests: g.tests as Swab[], passed, correction: passed ? "" : g.correction, note: g.note, done_by: ws.userName, created_at: at });
    if (passed && big) ws.data.update("line", line.id, { now_state: "clean", now_product: null, now_allergens: [], now_since: at });
    ws.record(passed ? "clean.passed" : "clean.failed", `${words[t.kind]} on ${line.name}`, undefined, passed ? undefined : g.correction);
    return { passed, task: ws.data.update<TaskRow>("task", id, passed ? { status: "done", finished_at: at, finished_by: ws.userName } : { status: "failed" }) };
  })();
}
/** The food safety lead's look at a finished record. */
export function review(ws: Actor & { role: string }, id: string, note: string, reviewers: string[]) {
  const { t, line } = mine(ws, id); if (t.kind === "run" || (t.status !== "done" && t.status !== "skipped")) throw new Oops(409, "This clean isn't finished yet."); if (t.reviewed_at) throw new Oops(409, "This record is already reviewed.");
  if (reviewers.length ? !reviewers.includes(ws.userId!) : ws.role !== "owner") throw new Oops(403, "Only a named reviewer can sign cleaning records. An owner can choose reviewers in Plant settings.");
  ws.record("clean.reviewed", `${words[t.kind]} on ${line.name}`, undefined, note || undefined); return ws.data.update<TaskRow>("task", id, { reviewed_at: now(), reviewed_by: ws.userName, review_note: note });
}
/** The middle of the last real full cleans on a line, once there are five. */
export function realCleanTime(ws: { id: string }, line: string): { minutes: number; count: number } | null {
  const got = (db().prepare("select (julianday(r.finished_at) - julianday(r.started_at)) * 1440 m from clean_try r join task t on t.id = r.task_id where r.workspace_id = ? and t.line_id = ? and t.kind = 'full' and r.passed = 1 order by r.finished_at desc limit 20").all(ws.id, line) as { m: number }[]).map(x => x.m).sort((a, b) => a - b);
  if (got.length < 5) return null; return { minutes: Math.max(5, Math.round(got[got.length >> 1] / 5) * 5), count: got.length };
}
