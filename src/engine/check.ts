/**
 * Checks a finished plan from its clock times alone, without the code that made it.
 * No plan is shown or printed unless this list is empty.
 */
import { at, type Input, type Item, type Plan } from "./plan.ts";
export function faults(input: Input, plan: Plan): string[] {
  const out: string[] = [], product = new Map(input.products.map(p => [p.id, p])), order = new Map(input.orders.map(o => [o.id, o])), ran = new Set<string>(), start = at(input.start);
  for (const lp of plan.lines) {
    const line = input.lines.find(l => l.id === lp.line)!; let end = start, carried: Set<string> | null = line.now === "clean" ? new Set() : line.now === "unknown" ? null : new Set(product.get(line.now.product)?.allergens), last = typeof line.now === "object" ? line.now.product : null, clean = line.now === "clean";
    if (typeof line.now === "object" && !product.has(line.now.product)) carried = null;
    const open = (a: number, b: number) => { for (let d = Math.floor(a / 1440) - 1; d <= b / 1440; d++) { const h = line.hours[(((d + 4) % 7) + 7) % 7]; if (h && !line.closed?.includes(new Date(d * 86400000).toISOString().slice(0, 10)) && d * 1440 + h[0] <= a && a < d * 1440 + h[1]) { if (d * 1440 + h[1] >= b) return true; a = d * 1440 + h[1]; } } return a >= b; };
    // a sanitation can fall inside a run that carries on the next day: put runs back into their parts
    const flat: { it: Item; a: number; b: number; first: boolean }[] = lp.items.flatMap((it): { it: Item; a: number; b: number; first: boolean }[] => (it.kind === "run" ? it.parts.map(([a, b], i) => ({ it, a, b, first: i === 0 })) : [{ it, a: it.start, b: it.end, first: true }])).sort((x, y) => x.a - y.a);
    for (const { it, a, b, first } of flat) {
      if (a < end - 1e-6) out.push(`${line.name}: two things at once at ${a}`); end = b;
      if (it.kind === "wash") { carried = new Set(); clean = true; continue; }
      if (!open(a, b)) out.push(`${line.name}: work outside opening hours at ${a}`);
      if (it.kind === "full") { if (b - a <= 0) out.push(`${line.name}: a full clean of no time`); carried = new Set(); clean = true; continue; }
      if (it.kind !== "run") continue;
      const p = product.get(it.product)!, o = order.get(it.order);
      if (carried === null) out.push(`${line.name}: ${p.name} runs on a line whose last product is not known`); else for (const x of carried) if (!p.allergens.includes(x)) out.push(`${line.name}: ${p.name} can pick up ${x}`);
      if (first && last !== p.id && !clean && (p.cleanBefore || input.pairs?.some(r => r.full && r.from === last && r.to === p.id))) out.push(`${line.name}: ${p.name} needs a full clean before it`);
      carried = new Set([...(carried ?? []), ...p.allergens]); clean = false; last = p.id;
      if (!first) continue;
      if (!o || o.product !== p.id) out.push(`${line.name}: a run without its order`); else if (ran.has(o.id)) out.push(`${o.id} runs twice`); else ran.add(o.id);
      if (o?.from && a < at(o.from)) out.push(`${o.id} starts before its ingredients are there`);
      const speed = p.speed[line.id], made = it.parts.reduce((s, [x, y]) => s + y - x, 0); if (!(speed > 0) || (o && made * speed / 60 < o.qty - 1e-6)) out.push(`${it.order}: not enough time to make it`);
      const due = o ? (o.due.length > 10 ? at(o.due) : at(o.due) + 1440) : Infinity; if (it.end > due && !it.late) out.push(`${it.order} is late and the plan doesn't say so`);
    }
  }
  for (const o of input.orders) if (!ran.has(o.id)) out.push(`${o.id} is missing`);
  return out;
}
