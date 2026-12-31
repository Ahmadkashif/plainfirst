import type { Plan } from "../engine/plan.ts";
import { at } from "../engine/plan.ts";
import type { Block } from "../ui/days.tsx";
import { local } from "./clock.ts";
import type { Snapshot } from "./planner.ts";
import type { TaskRow } from "./store.ts";

export function planBlocks(input: Snapshot, plan: Plan): Block[] {
  const names = new Map(input.products.map(p => [p.id, p]));
  return plan.lines.flatMap(l => l.items.map((it, i): Block => { const p = it.kind === "run" ? names.get(it.product)! : undefined; return { id: `${l.line}-${i}`, line: l.line, kind: it.kind, parts: it.kind === "run" ? it.parts : [[it.start, it.end]], name: p?.name ?? "", allergens: p?.allergens ?? [], leaving: it.kind === "full" ? it.leaving : [], late: it.kind === "run" ? it.late : 0 }; }));
}
/** The floor's own steps: real times where there are some, planned times for the rest. A run over closing time is cut to the hours the plan gave it. */
export function taskBlocks(tasks: TaskRow[], zone: string, now: number, input?: Snapshot, plan?: Plan): Block[] {
  return tasks.filter(t => t.status !== "skipped").flatMap((t): Block[] => {
    const ran = t.started_at ? at(local(t.started_at, zone)) : null, over = t.finished_at ? at(local(t.finished_at, zone)) : null, a = ran ?? at(t.planned_start), b = over ?? (t.status === "going" ? Math.max(now, a + at(t.planned_end) - at(t.planned_start)) : at(t.planned_end));
    const own = input && t.kind === "run" ? plan?.lines.find(l => l.line === t.line_id)?.items.find(i => i.kind === "run" && i.order === t.order_id) : undefined, open = own?.kind === "run" ? own.parts : null;
    let parts: [number, number][] = [[a, Math.max(b, a + 1)]]; if (open && open.length > 1) { const cut = open.map(([x, y], i): [number, number] => [i ? Math.max(x, a) : a, i === open.length - 1 ? Math.max(b, x + 1) : Math.min(y, b)]).filter(([x, y]) => y > x); if (cut.length) parts = cut; }
    return [{ id: t.id, line: t.line_id, kind: t.kind, parts, name: t.product_name, allergens: JSON.parse(t.allergens), leaving: JSON.parse(t.leaving), late: t.late, state: t.status }];
  });
}
