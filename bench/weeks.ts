/**
 * Made-up plant weeks, because no plant publishes its order book. Three kinds of plant, sized to be ordinary: a bakery, a snack packer and a sauce maker.
 * Each week is planned four ways: by due date, by the whiteboard ladder (fewest allergens first, in blocks of one, two or five days), and by the planner.
 * node bench/weeks.ts <first seed> <last seed>
 */
import { faults } from "../src/engine/check.ts";
import { byDueDate, byLadder, layOrder, needsFull, suggest, type Input, type Line, type Plan, type Product } from "../src/engine/plan.ts";
import { rng } from "../src/engine/search.ts";
const KINDS = [
  { name: "bakery", base: ["wheat"], some: [["milk", 0.5], ["egg", 0.45], ["soy", 0.3], ["nut:walnut", 0.15], ["nut:almond", 0.15], ["sesame", 0.15], ["peanut", 0.08]], full: [90, 180], quick: [10, 25], lines: 1, hours: [360, 1320] },
  { name: "snacks", base: [], some: [["milk", 0.4], ["soy", 0.3], ["wheat", 0.3], ["peanut", 0.25], ["nut:almond", 0.25], ["nut:cashew", 0.2], ["sesame", 0.1]], full: [120, 240], quick: [15, 30], lines: 2, hours: [360, 1320] },
  { name: "sauces", base: [], some: [["milk", 0.35], ["egg", 0.3], ["soy", 0.4], ["wheat", 0.3], ["fish:anchovy", 0.15], ["sesame", 0.15]], full: [60, 150], quick: [15, 30], lines: 1, hours: [420, 1020] },
] as const;
export function week(seed: number): Input & { kind: string } {
  const r = rng(seed * 7919), K = KINDS[seed % 3], between = ([a, b]: readonly [number, number]) => Math.round((a + r() * (b - a)) / 5) * 5, lines: Line[] = Array.from({ length: K.lines }, (_, i) => ({ id: `l${i}`, name: `Line ${i + 1}`, hours: [null, ...Array(5).fill([...K.hours]), null] as Line["hours"], washes: [false, false, false, false, false, true, false], washMinutes: 240, fullClean: between(K.full), quickClean: between(K.quick), setupChange: 15, overnight: true, now: "clean" }));
  const products: Product[] = Array.from({ length: 8 + ((r() * 9) | 0) }, (_, i) => ({ id: `p${i}`, name: `Product ${i + 1}`, allergens: [...K.base, ...K.some.filter(([, p]) => r() < p).map(s => s[0])], setup: r() < 0.6 ? "bag" : "box", speed: Object.fromEntries(lines.map(l => [l.id, 300 + ((r() * 7) | 0) * 100])) }));
  const day = (K.hours[1] - K.hours[0]), room = day * 5 * K.lines, load = 0.55 + r() * 0.25, orders: Input["orders"] = []; let used = 0;
  while (used < room * load) { const p = products[(r() * products.length) | 0], minutes = 45 + r() * 240, speed = Object.values(p.speed)[0]; used += minutes; orders.push({ id: `o${orders.length}`, product: p.id, qty: Math.round((minutes / 60) * speed), due: `2027-03-0${Math.min(5, 1 + Math.floor((used / (room * load)) * 4 + r() * 2.2))}` }); }
  return { kind: K.name, start: "2027-03-01", lines, products, orders };
}
/** A careful person: for the line that is free first, of the orders due within the next few days, the one that needs the least cleaning now. */
export function careful(w: Input, days: number): Plan {
  const P = new Map(w.products.map(p => [p.id, p])), left = [...w.orders].sort((a, b) => (a.due < b.due ? -1 : a.due > b.due ? 1 : 0)), lines: string[][] = w.lines.map(() => []), used = w.lines.map(() => 0), last: (Product | null)[] = w.lines.map(() => null);
  while (left.length) {
    const l = used.indexOf(Math.min(...used)), L = w.lines[l], limit = Number(left[0].due.slice(8)) + days - 1; let best = 0, low = Infinity;
    left.forEach((o, i) => { if (Number(o.due.slice(8)) > limit) return; const p = P.get(o.product)!, q = last[l], c = !q ? p.allergens.length : q.id === p.id ? -1 : (needsFull(q, p) ? L.fullClean : L.quickClean) + (q.setup !== p.setup ? L.setupChange : 0) + p.allergens.length / 10; if (c < low) { low = c; best = i; } });
    const [o] = left.splice(best, 1), p = P.get(o.product)!; lines[l].push(o.id); used[l] += (o.qty / p.speed[L.id]) * 60 + Math.max(0, low); last[l] = p;
  }
  return layOrder(w, { lines });
}
if (import.meta.main) {
  const [a, b] = process.argv.slice(2).map(Number), names = ["by due date", "ladder, 1 day", "ladder, 2 days", "ladder, 5 days", "careful, 1 day", "careful, 2 days", "careful, 5 days", "best by hand", "planner"]; const T = names.map(() => ({ full: 0, minutes: 0, late: 0, lateMinutes: 0 })), by: Record<string, number[]> = {}; let bad = 0, worst = 0, orders = 0, beat = 0;
  for (let s = a; s <= b; s++) {
    const w = week(s), t0 = performance.now(), mine = suggest(w); worst = Math.max(worst, performance.now() - t0); const all: Plan[] = [byDueDate(w), byLadder(w, 1), byLadder(w, 2), byLadder(w, 5), careful(w, 1), careful(w, 2), careful(w, 5)]; const best = [...all].sort((x, y) => x.totals.late - y.totals.late || x.totals.minutes - y.totals.minutes)[0]; all.push(best, mine); orders += w.orders.length;
    all.forEach((p, i) => { bad += faults(w, p).length; T[i].full += p.totals.full; T[i].minutes += p.totals.minutes; T[i].late += p.totals.late; T[i].lateMinutes += p.totals.lateMinutes ?? 0; }); const k = (by[w.kind] ??= names.map(() => 0)); all.forEach((p, i) => (k[i] += p.totals.minutes));
    const hand = all.slice(0, 7).filter(p => p.totals.late <= mine.totals.late); if (hand.every(p => p.totals.minutes >= mine.totals.minutes)) beat++;
  }
  const n = b - a + 1; console.log(`${n} weeks (seeds ${a} to ${b}), ${orders} orders, ${bad} faults found by the checker, slowest plan ${(worst / 1000).toFixed(1)} s`); console.log("way              full cleans a week   cleaning hours a week   late orders");
  names.forEach((x, i) => console.log(`${x.padEnd(16)} ${(T[i].full / n).toFixed(1).padStart(18)} ${(T[i].minutes / n / 60).toFixed(1).padStart(23)} ${String(T[i].late).padStart(13)}`));
  for (const [k, v] of Object.entries(by)) console.log(`${k}: cleaning minutes in all ${names.map((x, i) => `${x} ${v[i]}`).join("; ")}`); console.log(`No way by hand cleaned less with as few late orders in ${beat} of ${n} weeks`);
}
