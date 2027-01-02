import { expect, test } from "vitest";
import { db } from "@/server/db";
import { signUp } from "./helpers";
import { addLine, addOrder, addProduct, start } from "./plant";

const list = "Product\tIngredients\tUnits per hour\nOat bar\tOats, no added sugar, wheat flour, milk powder\t1200\nDate bites\tDates, rice, may contain tree nuts, peanut butter, salt\t1200\nRice cake\tRice, salt\t1200\nButter cookie\tWheat flour, butter, sugar\t1200\nSpice mix\tRice, zorblat, natural flavor\t1200\nPlain name\t\t1200";
type P = { id: string; name: string; allergens: string; confirmed_at: string | null; settled: string };
test("nothing unsettled can be confirmed or planned, and the settled plan cleans after wheat, milk and peanut", async () => {
  const p = await signUp(), l = await addLine(p); await p.ok("PATCH", `/api/lines/${l}`, { now: "clean" });
  const look = await p.ok("POST", "/api/products/list", { text: list }); expect(look.rows.map((r: { ask: string[] }) => r.ask.length)).toEqual([0, 1, 0, 0, 2, 1]);
  await p.ok("POST", "/api/products/list", { text: list, save: true });
  const all = async () => Object.fromEntries(((await p.ok("GET", "/api/products")).products as P[]).map(x => [x.name, x])), ps = await all(), as = (x: P) => ({ id: x.id, allergens: JSON.parse(x.allergens) });
  expect(JSON.parse(ps["Oat bar"].allergens).sort()).toEqual(["milk", "wheat"]);
  for (const n of ["Date bites", "Spice mix", "Plain name"]) { const r = await p.post("/api/products/confirm", { products: [as(ps["Rice cake"]), as(ps[n])] }); expect(r.status, n).toBe(409); expect((await r.json()).error).toContain(n); }
  expect((await all())["Rice cake"].confirmed_at).toBeNull();
  await p.ok("POST", "/api/products/confirm", { products: ["Rice cake", "Oat bar", "Butter cookie"].map(n => as(ps[n])) });
  const ask = await p.call("PATCH", `/api/products/${ps["Date bites"].id}`, { confirm: true }); expect(ask.status).toBe(409); expect((await ask.json()).error).toContain("peanut");
  // one answer names an allergen, and it is ticked with it
  await p.ok("PATCH", `/api/products/${ps["Date bites"].id}`, { settled: { "Peanut|peanut": "peanut" } }); const date = (await all())["Date bites"]; expect(JSON.parse(date.allergens)).toEqual(["peanut"]); expect(JSON.parse(date.settled)["Peanut|peanut"]).toMatchObject({ key: "peanut", by: expect.any(String) }); await p.ok("POST", "/api/products/confirm", { products: [as(date)] });
  await p.ok("PATCH", `/api/products/${ps["Spice mix"].id}`, { settled: { "unknown|zorblat": "" } }); expect((await p.call("PATCH", `/api/products/${ps["Spice mix"].id}`, { confirm: true })).status).toBe(409);
  await p.ok("PATCH", `/api/products/${ps["Spice mix"].id}`, { settled: { "unknown|natural flavor": "" }, confirm: true });
  for (const n of ["Oat bar", "Date bites", "Butter cookie", "Rice cake"]) await addOrder(p, ps[n].id);
  const { plan } = await p.ok("POST", "/api/plans", { start }), row = db().prepare("select suggested from plan where id = ?").get(plan.id) as { suggested: string }, items = JSON.parse(row.suggested).lines[0].items as { kind: string; product?: string }[];
  expect(items.filter(i => i.kind === "run")[0].product).toBe(ps["Rice cake"].id); expect(items.filter(i => i.kind === "full").length).toBeGreaterThan(0);
  // new ingredients open the question again
  await p.ok("PATCH", `/api/products/${ps["Rice cake"].id}`, { ingredients: "Rice, salt, seasoning" }); expect((await p.call("PATCH", `/api/products/${ps["Rice cake"].id}`, { confirm: true })).status).toBe(409);
});
test("a confirmed product can't leave out what its ingredients name, and the allergen column's words stay open", async () => {
  const p = await signUp(), l = await addLine(p), bad = await p.post("/api/products", { name: "Roll", ingredients: "Wheat flour, water", speeds: { [l]: 1 }, confirm: true }); expect(bad.status).toBe(409); expect((await bad.json()).error).toContain("wheat");
  await p.ok("POST", "/api/products", { name: "Roll", ingredients: "Wheat flour, water", speeds: { [l]: 1 }, settled: { "left out|wheat": "wheat" }, confirm: true });
  await p.ok("POST", "/api/products/list", { text: "Name\tContains\tMay contain\nBar\tmilk, celery\tpeanuts\nChip\tnone\t", save: true }); const ps = (await p.ok("GET", "/api/products")).products as (P & { given: string })[], bar = ps.find(x => x.name === "Bar")!; expect([bar.allergens, bar.given]).toEqual(['["milk"]', '["celery"]']);
  expect((await p.post("/api/products/confirm", { products: [{ id: bar.id, allergens: ["milk"] }] })).status).toBe(409); await p.ok("PATCH", `/api/products/${bar.id}`, { settled: { "column|celery": "own:celery" }, confirm: true });
});
test("products that were confirmed before a word was open are held back", async () => {
  const p = await signUp(), l = await addLine(p), id = await addProduct(p, l, "Old one", []); await addOrder(p, id); db().prepare("update product set ingredients = 'Rice, zorblat', settled = '{}' where id = ?").run(id);
  const r = await p.post("/api/plans", { start }); expect(r.status).toBe(400); expect((await r.json()).error).toContain("Someone has to check the allergens of Old one");
});
test("the same orders give the same plan every time, in the order they were added", async () => {
  const names: [string, string[], number, string][] = [["Peanut bars", ["peanut"], 3, "2027-03-02"], ["Corn chips", [], 1, "2027-03-02"], ["Cheese puffs", ["milk"], 4, "2027-03-02"], ["Rice cakes", [], 2, "2027-03-02"], ["Butter crackers", ["milk", "wheat"], 5, "2027-03-03"], ["Sesame sticks", ["sesame"], 6, "2027-03-03"], ["Peanut bars", ["peanut"], 7, "2027-03-03"], ["Corn chips", [], 8, "2027-03-03"]], got: string[] = [];
  for (let k = 0; k < 5; k++) {
    const p = await signUp(), l = await addLine(p); await p.ok("PATCH", `/api/lines/${l}`, { now: "clean" }); const ids: Record<string, string> = {}; for (const [n, a] of names) ids[n] ??= await addProduct(p, l, n, a);
    const o = await p.ok("POST", "/api/orders/list", { text: `Order,Item,Qty,Due date\n${names.map(([n, , no, due]) => `${no},${n},600,${due}`).join("\n")}`, save: true }); expect(o.added).toBe(8);
    const { plan } = await p.ok("POST", "/api/plans", { start }), row = db().prepare("select * from plan where id = ?").get(plan.id) as Record<string, string>, no = JSON.parse(row.input).names; got.push(["by_due", "by_ladder", "suggested"].map(c => JSON.parse(row[c]).order.lines[0].map((x: string) => no[x].number).join(" ")).join(" | "));
  }
  expect(new Set(got).size, got.join("\n")).toBe(1); expect(got[0].split(" | ")[0]).toBe("3 1 4 2 5 6 7 8");
}, 120_000);
