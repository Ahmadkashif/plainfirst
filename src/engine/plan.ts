/**
 * From a plant's lines, products and orders to a running order with times.
 * The cleaning rule: if the last product has an allergen that the next one doesn't, the line gets a full clean in between.
 * The plant can ask for more full cleans than this, never for fewer.
 * Times are the plant's own clock, in minutes since 1970-01-01 without a time zone.
 */
import { leaving } from "./allergens.ts";
import { search, walk, type Order, type Problem } from "./search.ts";

export interface Product {
  /** Decides between products that are equal for the whiteboard rule. Else the id does. */
  sort?: string;
  id: string; name: string; allergens: string[];
  /** Tooling or packaging set-up. Two products with the same one need no change. */
  setup?: string;
  /** The plant wants a full clean before this product, whatever ran before (a "free from" claim, say). */
  cleanBefore?: boolean;
  /** Units an hour by line. A line that isn't here can't make it. */
  speed: Record<string, number>;
}
export interface Line {
  id: string; name: string;
  /** Open and close for Sunday to Saturday, minutes after midnight. Close may be past 1440 for a night shift. Null is closed. */
  hours: ([number, number] | null)[];
  /** Days on which the line gets its full sanitation after closing, with nothing run until it is done. */
  washes: boolean[]; washMinutes: number;
  fullClean: number; quickClean: number; setupChange: number;
  /** May a run stop at closing time and carry on at the next opening? */
  overnight: boolean;
  /** Dates (YYYY-MM-DD) when the line is closed. */
  closed?: string[];
  /** What is on the line when the plan starts. "unknown" gets a full clean first. */
  now: "clean" | "unknown" | { product: string };
  /** The line is busy until then. */
  freeFrom?: string;
}
export interface OrderIn { id: string; product: string; qty: number; /** To be finished by the end of this day, or by this time on it. */ due: string; from?: string; rush?: boolean; customer?: string }
/** Runs that have started or that a person has put first, in order, by line. */
export type Fixed = Record<string, string[]>;
/** Extra rules set by the plant for a pair of products. Minutes of null means the line's own time. */
export interface PairRule { from: string; to: string; full: boolean; minutes: number | null }
export interface Input { start: string; lines: Line[]; products: Product[]; orders: OrderIn[]; fixed?: Fixed; pairs?: PairRule[] }

export type Item =
  | { kind: "run"; order: string; product: string; start: number; end: number; parts: [number, number][]; late: number }
  | { kind: "full"; start: number; end: number; from: string | null; to: string; leaving: string[]; why: "allergen" | "asked" | "unknown" }
  | { kind: "quick" | "setup"; start: number; end: number; from: string | null; to: string }
  | { kind: "wash"; start: number; end: number };
export interface LinePlan { line: string; items: Item[]; end: number }
export interface Totals { full: number; quick: number; setups: number; /** Minutes of line time, all changes together. */ minutes: number; fullMinutes: number; late: number; lateMinutes: number; end: number }
export interface Plan { lines: LinePlan[]; totals: Totals; order: { lines: string[][]; wait: string[] } }

const DAY = 1440, HORIZON = 120;
export const at = (s: string): number => { const m = /^(\d{4}-\d\d-\d\d)(?:[T ](\d\d):(\d\d))?$/.exec(s), d = m ? Date.parse(`${m[1]}T00:00:00Z`) : NaN; if (!m || Number.isNaN(d) || new Date(d).toISOString().slice(0, 10) !== m[1] || +(m[2] ?? 0) > 24 || +(m[3] ?? 0) > 59) throw new Error(`"${s}" is not a date.`); return d / 60000 + +(m[2] ?? 0) * 60 + +(m[3] ?? 0); };
export const stamp = (t: number) => new Date(Math.round(t) * 60000).toISOString().slice(0, 16);
export const dayOf = (t: number) => stamp(t).slice(0, 10);

interface Calendar { open: Float64Array; shut: Float64Array; before: Float64Array; wash: boolean[] }
/** The line's opening times from the start of the plan. Days that run into each other become one stretch, unless there is a sanitation between them. */
export function calendar(line: Line, start: number): Calendar {
  const open: number[] = [], shut: number[] = [], wash: boolean[] = [], from = Math.max(start, line.freeFrom ? at(line.freeFrom) : start), closed = new Set(line.closed);
  for (let d = Math.floor(start / DAY) - 1; open.length < HORIZON && d < start / DAY + HORIZON * 7; d++) {
    const w = (((d + 4) % 7) + 7) % 7, h = line.hours[w]; if (!h || closed.has(dayOf(d * DAY))) continue; // 1970-01-01 was a Thursday
    const a = Math.max(d * DAY + h[0], from), b = d * DAY + h[1]; if (b <= from) continue;
    if (open.length && a < shut.at(-1)!) throw new Error(`${line.name}: two shifts overlap. Check the hours.`);
    if (open.length && a === shut.at(-1)! && !wash.at(-1)) { shut[shut.length - 1] = b; wash[wash.length - 1] = line.washes[w]; continue; }
    if (open.length && wash.at(-1) && a - shut.at(-1)! < line.washMinutes) throw new Error(`${line.name} opens again before its full sanitation can finish. Check the hours or the sanitation days.`);
    open.push(a); shut.push(b); wash.push(line.washes[w]);
  }
  if (!open.length) throw new Error(`${line.name} has no opening hours.`);
  const before = new Float64Array(open.length + 1); for (let i = 0; i < open.length; i++) before[i + 1] = before[i] + shut[i] - open[i];
  return { open: Float64Array.from(open), shut: Float64Array.from(shut), before, wash };
}
/** Working minutes before a moment. */
const worked = (c: Calendar, t: number) => { let i = 0; while (i < c.open.length && c.shut[i] <= t) i++; return i === c.open.length ? c.before[i] : c.before[i] + Math.max(0, t - c.open[i]); };
/** The moment on the clock. A start at closing time is the next opening, an end stays at closing time. */
const clock = (c: Calendar, w: number, end = false) => { let i = 0; while (i < c.open.length - 1 && (end ? c.before[i + 1] < w : c.before[i + 1] <= w)) i++; return c.open[i] + w - c.before[i]; };

export function minutesFor(o: Pick<OrderIn, "qty">, perHour: number) { return Math.max(1, Math.ceil(o.qty / perHour * 60 - 1e-9)); }

interface Ready { q: Problem; cal: Calendar[]; input: Input; ids: string[]; product: Map<string, Product>; at: Map<string, number> }
export function prepare(input: Input): Ready {
  const { lines, orders } = input, start = at(input.start), n = orders.length, product = new Map(input.products.map(p => [p.id, p])), prod = orders.map(o => { const p = product.get(o.product); if (!p) throw new Error("An order names a product that isn't in the list."); return p; });
  if (!lines.length) throw new Error("Add a line first."); if (!n) throw new Error("Add an order first.");
  const pair = new Map((input.pairs ?? []).map(p => [`${p.from} ${p.to}`, p])), cal = lines.map(l => calendar(l, start));
  const change = (l: Line, a: Product | null, b: Product): [number, number] => {
    if (a && a.id === b.id) return [0, 0];
    const r = a ? pair.get(`${a.id} ${b.id}`) : undefined, full = a ? needsFull(a, b, r) : l.now === "unknown" || (b.cleanBefore === true && l.now !== "clean");
    const setup = a && (a.setup ?? "") !== (b.setup ?? "") ? l.setupChange : 0;
    return [full ? r?.minutes ?? l.fullClean : a ? r && !r.full && r.minutes !== null ? r.minutes : l.quickClean : 0, setup];
  };
  const run = lines.map(l => Float64Array.from(orders, (o, i) => (prod[i].speed[l.id] > 0 ? minutesFor(o, prod[i].speed[l.id]) : Infinity)));
  orders.forEach((o, i) => { if (run.every(r => r[i] === Infinity)) throw new Error(`No line has a speed for ${prod[i].name}.`); });
  const table = (which: 0 | 1) => lines.map(l => { const m = new Float64Array((n + 1) * n), last = typeof l.now === "object" ? product.get(l.now.product) ?? null : null; for (let a = 0; a <= n; a++) for (let b = 0; b < n; b++) m[a * n + b] = change(typeof l.now === "object" && !last ? { ...l, now: "unknown" } : l, a < n ? prod[a] : last, prod[b])[which]; return m; });
  lines.forEach((l, i) => {
    const longest = Math.max(...Array.from(cal[i].open, (a, k) => cal[i].shut[k] - a).slice(1)), need = Math.max(l.fullClean, ...(input.pairs ?? []).map(p => p.minutes ?? 0)) + l.setupChange;
    if (need > longest) throw new Error(`A full clean and a set-up change on ${l.name} take ${need} minutes, longer than its longest shift. Check the times.`);
    if (!l.overnight) orders.forEach((o, j) => { if (run[i][j] !== Infinity && run[i][j] > longest) { if (lines.length > 1 && run.some((r, k) => k !== i && r[j] !== Infinity && (lines[k].overnight || r[j] <= Math.max(...Array.from(cal[k].open, (a, x) => cal[k].shut[x] - a).slice(1))))) run[i][j] = Infinity; else throw new Error(`The order for ${prod[j].name} takes longer than one shift on ${l.name}, and runs there may not stop overnight. Split the order or change that setting.`); } });
  });
  const q: Problem = {
    jobs: n, run, clean: table(0), change: table(1), split: lines.map(l => l.overnight), weight: Float64Array.from(orders, o => (o.rush ? 4 : 1)),
    from: cal.map(c => Float64Array.from(orders, o => (o.from ? worked(c, at(o.from)) : 0))),
    due: cal.map(c => Float64Array.from(orders, o => worked(c, o.due.length > 10 ? at(o.due) : at(o.due) + DAY))),
    close: cal.map(c => Float64Array.from([...c.before.slice(1), Infinity])), wash: cal.map(c => Uint8Array.from([...c.wash.map(Number), 0])),
    price: { miss: 5000, late: 20, clean: 1, end: 0.01 },
  };
  return { q, cal, input, ids: orders.map(o => o.id), product, at: new Map(orders.map((o, i) => [o.id, i])) };
}
/** The rule itself, with the plant's own additions. */
export const needsFull = (a: Pick<Product, "allergens">, b: Pick<Product, "allergens" | "cleanBefore">, rule?: Pick<PairRule, "full">) => leaving(a.allergens, b.allergens).length > 0 || b.cleanBefore === true || rule?.full === true;

/** Turns an order of runs into a plan with clock times. */
export function lay(r: Ready, o: Pick<Order, "lines" | "wait">): Plan {
  const { q, cal, input } = r, { steps } = walk(q, o), n = q.jobs, totals: Totals = { full: 0, quick: 0, setups: 0, minutes: 0, fullMinutes: 0, late: 0, lateMinutes: 0, end: 0 };
  const lines = o.lines.map((seq, l): LinePlan => {
    const c = cal[l], line = input.lines[l], items: Item[] = []; let prev: Product | null = typeof line.now === "object" ? r.product.get(line.now.product) ?? null : null, end = 0;
    seq.forEach((j, i) => {
      const s = steps[l][i], order = input.orders[j], p = r.product.get(order.product)!, from = prev?.id ?? null; let w = s.cleanAt;
      const add = (minutes: number, it: (a: number, b: number) => Item) => { if (!minutes) return; items.push(it(clock(c, w), clock(c, w + minutes, true))); w += minutes; totals.minutes += minutes; };
      if (s.clean) {
        const gone = prev ? leaving(prev.allergens, p.allergens) : [], rule = prev ? input.pairs?.find(x => x.from === prev!.id && x.to === p.id) : undefined, full = prev ? needsFull(prev, p, rule) : true;
        if (full) { totals.full++; totals.fullMinutes += s.clean; add(s.clean, (a, b) => ({ kind: "full", start: a, end: b, from, to: p.id, leaving: gone, why: gone.length ? "allergen" : prev ? "asked" : "unknown" })); }
        else { totals.quick++; add(s.clean, (a, b) => ({ kind: "quick", start: a, end: b, from, to: p.id })); }
      }
      if (s.change) { totals.setups++; add(s.change, (a, b) => ({ kind: "setup", start: a, end: b, from, to: p.id })); }
      const start = clock(c, s.start); end = clock(c, s.end, true); const parts: [number, number][] = [];
      for (let k = 0; k < c.open.length; k++) { const a = Math.max(c.open[k], start), b = Math.min(c.shut[k], end); if (b > a) parts.push([a, b]); }
      const late = Math.max(0, s.end - q.due[l][j]); if (late > 0) { totals.late++; totals.lateMinutes += late; }
      items.push({ kind: "run", order: order.id, product: p.id, start, end, parts, late }); prev = p;
    });
    // the sanitations that fall inside the plan
    for (let k = 0; k < c.open.length && c.shut[k] <= end; k++) if (c.wash[k]) items.push({ kind: "wash", start: c.shut[k], end: c.shut[k] + line.washMinutes });
    items.sort((a, b) => a.start - b.start || a.end - b.end); totals.end = Math.max(totals.end, end);
    return { line: line.id, items, end };
  });
  return { lines, totals, order: { lines: o.lines.map(s => s.map(j => r.ids[j])), wait: r.ids.filter((_, j) => j < n && o.wait[j]) } };
}

/** A plan for runs that a person has put in order. */
export function layOrder(input: Input, order: { lines: string[][]; wait?: string[] }): Plan {
  const r = prepare(input), seen = new Set<string>();
  const lines = input.lines.map((l, i) => (order.lines[i] ?? []).map(id => { const j = r.at.get(id); if (j === undefined || seen.has(id)) throw new Error("The running order doesn't match the orders."); seen.add(id); if (r.q.run[i][j] === Infinity) throw new Error(`${r.product.get(input.orders[j].product)!.name} can't run on ${l.name}.`); return j; }));
  if (seen.size !== input.orders.length) throw new Error("The running order doesn't match the orders.");
  return lay(r, { lines, wait: Uint8Array.from(r.ids, id => (order.wait?.includes(id) ? 1 : 0)) });
}

/** How it is done by hand: put each order in turn on the line that would finish it first. */
function deal(r: Ready, by: number[], fixed: number[][]): Pick<Order, "lines" | "wait"> {
  const { q } = r, lines = fixed.map(s => [...s]), used = new Set(fixed.flat()), wait = new Uint8Array(q.jobs);
  for (const j of by) { if (used.has(j)) continue; let best = -1, end = Infinity; lines.forEach((s, l) => { if (q.run[l][j] === Infinity) return; const only = lines.map((_, k) => (k === l ? [...s, j] : [])), e = clock(r.cal[l], walk(q, { lines: only, wait }).steps[l].at(-1)!.end, true); if (e < end) { end = e; best = l; } }); lines[best].push(j); }
  return { lines, wait };
}
const fixedOf = (r: Ready) => r.input.lines.map((l, i) => (r.input.fixed?.[l.id] ?? []).map(id => { const j = r.at.get(id); if (j === undefined) throw new Error("A run that is kept in place has no order."); if (r.q.run[i][j] === Infinity) throw new Error(`${r.product.get(r.input.orders[j].product)!.name} can't run on ${l.name}.`); return j; }));

/** The orders by due date, as most small plants run them. */
export function byDueDate(input: Input): Plan { const r = prepare(input); return lay(r, dueOrder(r)); }
const dueOf = (r: Ready, j: number) => { const d = r.input.orders[j].due; return d.length > 10 ? at(d) : at(d) + DAY; };
const dueOrder = (r: Ready) => deal(r, r.ids.map((_, j) => j).sort((a, b) => dueOf(r, a) - dueOf(r, b) || a - b), fixedOf(r));
/** The whiteboard rule: orders due on the same day go together, and within a day from the fewest allergens to the most, same product side by side. */
const ladder = (r: Ready, days: number) => { const p = r.input.orders.map(o => r.product.get(o.product)!), d0 = Math.floor(at(r.input.start) / DAY), block = r.ids.map((_, j) => Math.floor((Math.ceil(dueOf(r, j) / DAY) - d0) / days)), key = p.map(x => `${String(x.allergens.length).padStart(2, "0")} ${[...x.allergens].sort().join()} ${x.sort ?? x.id}`); return deal(r, r.ids.map((_, j) => j).sort((a, b) => block[a] - block[b] || (key[a] < key[b] ? -1 : key[a] > key[b] ? 1 : a - b)), fixedOf(r)); };
export function byLadder(input: Input, days = 1): Plan { const r = prepare(input); return lay(r, ladder(r, days)); }

export interface Effort { moves?: number; ms?: number; seed?: number; from?: { lines: string[][]; wait: string[] } }
/** The suggested plan. Never worse than the due date order or the whiteboard rule, by late orders first and then by cleaning time. */
export function suggest(input: Input, effort: Effort = {}): Plan {
  const r = prepare(input), fixed = fixedOf(r), n = r.q.jobs, starts = [dueOrder(r), ladder(r, 1), ladder(r, 2), ladder(r, 5)];
  return lay(r, search(r.q, starts, { moves: effort.moves ?? Math.min(2_500_000, 150_000 + n * 45_000), ms: effort.ms, seed: effort.seed, rounds: 2, fixed: fixed.map(f => f.length) }));
}
