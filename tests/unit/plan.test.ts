import { expect, test } from "vitest";
import { faults } from "../../src/engine/check.ts";
import { at, byDueDate, byLadder, calendar, layOrder, needsFull, prepare, stamp, suggest, type Input, type Line, type Plan } from "../../src/engine/plan.ts";
import { search, walk } from "../../src/engine/search.ts";
import { leaving, listNames, nameOf, ownKey } from "../../src/engine/allergens.ts";
import { plant } from "./plants.ts";

const week: Line["hours"] = [null, [360, 1320], [360, 1320], [360, 1320], [360, 1320], [360, 1320], null];
const line = (more: Partial<Line> = {}): Line => ({ id: "L", name: "Line 1", hours: week, washes: [false, false, false, false, false, true, false], washMinutes: 240, fullClean: 150, quickClean: 20, setupChange: 15, overnight: true, now: "clean", ...more });
const P = (id: string, allergens: string[], more = {}) => ({ id, name: id, allergens, speed: { L: 600 }, ...more });
// FDA's own example, draft guidance chapter 11, 11.12.2 and 11.12.3.1
const FDA = [P("sorbet", []), P("ice cream", ["milk"]), P("custard", ["milk", "egg"]), P("almond custard", ["milk", "egg", "nut:almond"])];
const input = (orders: [string, string][], more: Partial<Input> = {}): Input => ({ start: "2027-01-04", lines: [line()], products: FDA, orders: orders.map(([product, due], i) => ({ id: `o${i}`, product, due, qty: 1200 })), ...more });
const kinds = (p: Plan) => p.lines[0].items.map(i => (i.kind === "run" ? i.product : i.kind));

test("FDA's example: no full clean on the way up, one before it starts again", () => {
  expect(FDA.map((a, i) => needsFull(a, FDA[(i + 1) % 4]))).toEqual([false, false, false, true]);
  const p = layOrder(input([["sorbet", "2027-01-08"], ["ice cream", "2027-01-08"], ["custard", "2027-01-08"], ["almond custard", "2027-01-08"], ["sorbet", "2027-01-08"]]), { lines: [["o0", "o1", "o2", "o3", "o4"]] });
  expect(kinds(p)).toEqual(["sorbet", "quick", "ice cream", "quick", "custard", "quick", "almond custard", "full", "sorbet"]);
  expect(p.lines[0].items.find(i => i.kind === "full")).toMatchObject({ leaving: ["milk", "egg", "nut:almond"], why: "allergen" });
});
test("the planner finds FDA's order by itself, from any order of the list", () => {
  const p = suggest(input([["almond custard", "2027-01-08"], ["sorbet", "2027-01-08"], ["custard", "2027-01-08"], ["ice cream", "2027-01-08"]]));
  expect(kinds(p).filter(k => k !== "quick")).toEqual(["sorbet", "ice cream", "custard", "almond custard"]); expect(p.totals.full).toBe(0);
});
test("one nut is no cover for another, and kinds keep their names", () => {
  expect(leaving(["nut:almond"], ["nut:walnut"])).toEqual(["nut:almond"]); expect(leaving(["milk"], ["milk", "soy"])).toEqual([]);
  expect(ownKey("Almond")).toBe("nut:almond"); expect(ownKey("Mustard")).toBe("own:mustard"); expect(nameOf("own:royal-jelly")).toBe("Royal jelly"); expect(listNames(["milk", "egg", "nut:almond"])).toBe("Milk, egg and almond"); expect(() => ownKey(" ! ")).toThrow();
});
test("an order due first is made first even when that costs a full clean", () => {
  const p = suggest(input([["almond custard", "2027-01-04"], ["sorbet", "2027-01-05"]], { orders: [{ id: "a", product: "almond custard", qty: 8000, due: "2027-01-04" }, { id: "b", product: "sorbet", qty: 6000, due: "2027-01-05" }] }));
  expect(kinds(p)).toEqual(["almond custard", "full", "sorbet"]); expect(p.totals.late).toBe(0);
});
test("a clean that the night's sanitation would do anyway is left to the night", () => {
  // the almond run ends at 20:00; a 150 minute clean doesn't fit before 22:00, and Friday night is a full sanitation
  const i = input([], { start: "2027-01-08", lines: [line({ hours: [null, ...week.slice(1, 6), [360, 1320]] as Line["hours"] })], orders: [{ id: "a", product: "almond custard", qty: 8400, due: "2027-01-08" }, { id: "b", product: "sorbet", qty: 600, due: "2027-01-09" }] }), p = suggest(i);
  expect(kinds(p)).toEqual(["almond custard", "wash", "sorbet"]); expect(p.totals.minutes).toBe(0); expect(stamp(p.lines[0].items[2].start)).toBe("2027-01-09T06:00"); expect(faults(i, p)).toEqual([]);
});
test("a line with an unknown past gets a full clean first, and a known one only if it must", () => {
  const go = (now: Line["now"], product: string) => kinds(suggest(input([[product, "2027-01-08"]], { lines: [line({ now })] })));
  expect(go("unknown", "sorbet")).toEqual(["full", "sorbet"]); expect(go("clean", "sorbet")).toEqual(["sorbet"]);
  expect(go({ product: "custard" }, "almond custard")).toEqual(["quick", "almond custard"]); expect(go({ product: "custard" }, "ice cream")).toEqual(["full", "ice cream"]); expect(go({ product: "deleted" }, "sorbet")).toEqual(["full", "sorbet"]);
});
test("the plant can ask for more full cleans, never for fewer", () => {
  const up = input([["ice cream", "2027-01-08"], ["custard", "2027-01-08"]]), ids = { lines: [["o0", "o1"]] };
  expect(kinds(layOrder({ ...up, pairs: [{ from: "ice cream", to: "custard", full: true, minutes: 60 }] }, ids))).toEqual(["ice cream", "full", "custard"]);
  const down = input([["custard", "2027-01-08"], ["ice cream", "2027-01-08"]]), p = layOrder({ ...down, pairs: [{ from: "custard", to: "ice cream", full: false, minutes: 5 }] }, ids);
  expect(kinds(p)).toEqual(["custard", "full", "ice cream"]);
  expect(kinds(layOrder({ ...up, products: FDA.map(x => ({ ...x, cleanBefore: x.id === "custard" })) }, ids))).toEqual(["ice cream", "full", "custard"]);
});
test("runs kept in place stay first, and a rush order goes round them", () => {
  const i = input([["almond custard", "2027-01-08"], ["custard", "2027-01-08"], ["sorbet", "2027-01-08"]], { fixed: { L: ["o0", "o1"] } }); const p = suggest(i);
  expect(p.order.lines[0].slice(0, 2)).toEqual(["o0", "o1"]); expect(() => suggest({ ...i, fixed: { L: ["nope"] } })).toThrow("no order");
});
test("clock times: nights, holidays, closing time, and dates that don't exist", () => {
  const c = calendar(line({ hours: [null, [1080, 1800], [1080, 1800], null, null, null, null], washes: Array(7).fill(false), closed: ["2027-01-12"] }), at("2027-01-04"));
  expect([c.open[0], c.shut[0], c.open[1], c.open[2], c.open[3]].map(stamp)).toEqual(["2027-01-04T18:00", "2027-01-05T06:00", "2027-01-05T18:00", "2027-01-11T18:00", "2027-01-18T18:00"]);
  for (const bad of ["2027-02-30", "tomorrow", "2027-1-1", "", "2027-01-01T25:00"]) expect(() => at(bad), bad).toThrow("is not a date");
  expect(() => calendar(line({ hours: [[0, 1440], ...Array(6).fill([0, 1440])] as Line["hours"], washes: Array(7).fill(true) }), 0)).toThrow("opens again before");
  expect(() => calendar(line({ hours: Array(7).fill([360, 1900]) as Line["hours"] }), 0)).toThrow("overlap"); expect(() => calendar(line({ hours: Array(7).fill(null) }), 0)).toThrow("no opening hours");
});
test("what can't be planned is refused in plain words", () => {
  const one = input([["sorbet", "2027-01-08"]]);
  expect(() => suggest({ ...one, orders: [] })).toThrow("Add an order first."); expect(() => suggest({ ...one, lines: [] })).toThrow("Add a line first.");
  expect(() => suggest({ ...one, products: FDA.map(p => ({ ...p, speed: {} as Record<string, number> })) })).toThrow("No line has a speed for sorbet.");
  expect(() => suggest({ ...one, lines: [line({ fullClean: 2000 })] })).toThrow("longer than its longest shift");
  expect(() => suggest({ ...one, lines: [line({ overnight: false })], orders: [{ id: "x", product: "sorbet", qty: 60000, due: "2027-01-08" }] })).toThrow("Split the order");
});

test("on 300 odd plants the checker finds nothing, and no plan is worse than doing it by hand", () => {
  let better = 0; const rank = (p: Plan) => p.totals;
  for (let seed = 1; seed <= 300; seed++) {
    const i = plant(seed), all = [byDueDate(i), byLadder(i), suggest(i, { moves: 6000, seed })];
    for (const p of all) expect(faults(i, p), `plant ${seed}`).toEqual([]);
    const cost = (p: Plan) => walk(prepare(i).q, { lines: p.order.lines.map(l => l.map(id => i.orders.findIndex(o => o.id === id))), wait: Uint8Array.from(i.orders, o => (p.order.wait.includes(o.id) ? 1 : 0)) }).cost;
    expect(cost(all[2]), `plant ${seed}`).toBeLessThanOrEqual(Math.min(cost(all[0]), cost(all[1])) + 1e-6); if (rank(all[2]).minutes < rank(all[1]).minutes) better++;
  }
  expect(better).toBeGreaterThan(200);
});
test("with up to six orders it finds the true best, checked against every possible order", () => {
  let found = 0; const n = 60;
  for (let seed = 1; seed <= n; seed++) {
    const i = plant(1000 + seed, { orders: 4 + (seed % 3), lines: seed % 4 ? 1 : 2 }), { q } = prepare(i); let best = Infinity;
    const lines: number[][] = i.lines.map(() => []), wait = new Uint8Array(q.jobs);
    const go = (left: number[]) => { if (!left.length) { const c = walk(q, { lines, wait }).cost; if (c < best) best = c; return; } const j = left[0]; // each order into every gap of every line gives every arrangement once
      for (let l = 0; l < lines.length; l++) { if (q.run[l][j] === Infinity) continue; for (let k = 0; k <= lines[l].length; k++) { lines[l].splice(k, 0, j); go(left.slice(1)); lines[l].splice(k, 1); } } };
    for (let m = 0; m < 1 << q.jobs; m++) { for (let j = 0; j < q.jobs; j++) wait[j] = (m >> j) & 1; go(i.orders.map((_, j) => j)); }
    const mine = suggest(i, { seed }), c = walk(q, { lines: mine.order.lines.map(l => l.map(id => i.orders.findIndex(o => o.id === id))), wait: Uint8Array.from(i.orders, o => (mine.order.wait.includes(o.id) ? 1 : 0)) }).cost;
    expect(c).toBeGreaterThanOrEqual(best - 1e-6); if (c <= best + 1e-6) found++;
  }
  expect(found).toBe(n);
}, 120_000);
test("the checker catches plans that are wrong", () => {
  const i = input([["almond custard", "2027-01-08"], ["sorbet", "2027-01-08"], ["custard", "2027-01-08"]]), good = layOrder(i, { lines: [["o0", "o1", "o2"]] }), broken = (f: (items: Plan["lines"][0]["items"]) => void) => { const p = structuredClone(good); f(p.lines[0].items); return faults(i, p).join("; "); };
  expect(faults(i, good)).toEqual([]);
  expect(broken(x => x.splice(x.findIndex(k => k.kind === "full"), 1))).toContain("sorbet can pick up milk"); expect(broken(x => x.pop())).toContain("o2 is missing");
  expect(broken(x => { const r = x.at(-1)!; if (r.kind === "run") r.parts = [[r.start - 60, r.end - 60]]; })).toContain("two things at once"); expect(broken(x => { const r = x.at(-1)!; if (r.kind === "run") r.parts = [[r.start, r.end - 60]]; })).toContain("not enough time");
  expect(broken(x => { const r = x.at(-1)!; if (r.kind === "run") r.parts = [[r.start + 1440 * 5, r.end + 1440 * 5]]; })).toContain("outside opening hours");
  expect(faults({ ...i, lines: [line({ now: "unknown" })] }, good).join()).toContain("not known");
});
test("the same week gives the same plan", () => { const i = plant(5), a = suggest(i), b = suggest(i); expect(a).toEqual(b); expect(search(prepare(i).q, [{ lines: a.order.lines.map(l => l.map(id => i.orders.findIndex(o => o.id === id))), wait: new Uint8Array(i.orders.length) }], { moves: 0 }).lines).toBeDefined(); });
