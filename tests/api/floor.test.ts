import { expect, test } from "vitest";
import { db } from "@/server/db";
import { join, type Person, signUp } from "./helpers";
import { addLine, addOrder, addProduct, desserts, good, line, start, tasks } from "./plant";

const floor = (p: Person, status?: string) => tasks(db().prepare("select t.* from task t join plan q on q.id = t.plan_id where t.workspace_id = ? and (q.status = 'issued' or t.status != 'planned') order by q.number, t.seq").all(p.ws)).filter(t => !status || t.status === status);
const go = (p: Person, id: string, body: object) => p.ok("POST", `/api/tasks/${id}`, body);
const refuse = async (p: Person, id: string, body: object) => { const r = await p.post(`/api/tasks/${id}`, body); return [r.status, (await r.json()).error] as [number, string]; };
const row = (table: string, id: string) => db().prepare(`select * from ${table} where id = ?`).get(id) as Record<string, any>;

test("a whole week: plan, issue, run, clean, and what is on the line follows", async () => {
  const p = await signUp(), { ids, plan, line: l } = await desserts(p); const got = (await p.ok("GET", `/api/plans/${plan}`)).plan;
  expect([got.byDue.totals.full, got.suggested.totals.full]).toEqual([expect.any(Number), 0]); await p.ok("PATCH", `/api/plans/${plan}`, { do: "issue" });
  expect(floor(p).filter(t => t.kind === "run").map(t => t.product_name)).toEqual(["Sorbet", "Ice cream", "Custard", "Custard with almonds"]);
  const [sorbet, quick, ice] = floor(p); expect(await refuse(p, ice.id, { do: "start" })).toEqual([409, "Sorbet comes first on this line."]);
  await go(p, sorbet.id, { do: "start" }); expect(row("line", l)).toMatchObject({ now_state: "product", now_product: ids.Sorbet }); expect((await refuse(p, quick.id, { do: "done" }))[0]).toBe(409);
  await go(p, sorbet.id, { do: "undo" }); expect(row("line", l).now_state).toBe("clean"); await go(p, sorbet.id, { do: "start" });
  await go(p, sorbet.id, { do: "finish", made: 1180, lot: "S-0301" }); expect(row("customer_order", ids["Sorbet order"])).toMatchObject({ made: 1180, status: "done" });
  expect((await refuse(p, ice.id, { do: "start" }))[1]).toContain("quick clean before this isn't recorded"); await go(p, quick.id, { do: "done" }); await go(p, ice.id, { do: "start" }); expect(JSON.parse(row("line", l).now_allergens)).toEqual(["milk"]);
});

test("a failed swab holds the line until a clean passes, and both tries stay", async () => {
  const p = await signUp(), l = await addLine(p), a = await addProduct(p, l, "Peanut bar", ["peanut"]), b = await addProduct(p, l, "Rice cake", []); await addOrder(p, a, 600, "2027-03-01"); await addOrder(p, b, 600, "2027-03-02");
  await p.ok("PATCH", `/api/lines/${l}`, { now: "product", product_id: a }); const { plan } = await p.ok("POST", "/api/plans", { start }); await p.ok("PATCH", `/api/plans/${plan.id}`, { do: "order", lines: [(JSON.parse(row("plan", plan.id).input).orders as { id: string }[]).map(o => o.id)] }); await p.ok("PATCH", `/api/plans/${plan.id}`, { do: "issue" });
  const [bar, clean, cake] = floor(p); expect([bar.kind, clean.kind, cake.kind]).toEqual(["run", "full", "run"]); await go(p, bar.id, { do: "start" }); await go(p, bar.id, { do: "finish", made: 600 });
  await go(p, clean.id, { do: "start" }); const bad = { ...good(), tests: [{ surface: "Belt", method: "ATP", result: "85 RLU", limit: "under 30 RLU", ok: false }] };
  expect((await refuse(p, clean.id, bad))[1]).toContain("what you will do about it"); expect((await refuse(p, clean.id, { ...good(), tests: [] }))[1]).toBe("Record the ATP test of the belt."); expect((await refuse(p, clean.id, good(2)))[1]).toBe("Answer every cleaning step.");
  expect((await go(p, clean.id, { ...bad, correction: "Wash the belt edges again" })).passed).toBe(false); expect((await refuse(p, cake.id, { do: "start" }))[1]).toContain("did not pass"); expect(row("line", l).now_state).toBe("product");
  await go(p, clean.id, { do: "start" }); expect((await go(p, clean.id, good())).passed).toBe(true); expect(row("line", l).now_state).toBe("clean"); await go(p, cake.id, { do: "start" });
  expect((db().prepare("select passed from clean_try where task_id = ? order by number").all(clean.id) as { passed: number }[]).map(x => x.passed)).toEqual([0, 1]); expect(() => db().prepare("update clean_try set passed = 1").run()).toThrow("cannot be changed");
  expect((await refuse(p, clean.id, { do: "undo" }))[0]).toBe(409);
  const guest = await join(p); expect((await refuse(guest, clean.id, { do: "review" }))[0]).toBe(403); await p.ok("PATCH", "/api/plant", { reviewers: [guest.userId] }); await go(guest, clean.id, { do: "review", note: "Seen" }); expect(row("task", clean.id)).toMatchObject({ reviewed_by: guest.email.split("@")[0], review_note: "Seen" });
  const { records } = await p.ok("GET", "/api/records"); expect(records[0]).toMatchObject({ kind: "full", from_name: "Peanut bar", product_name: "Rice cake", tries: [{ number: 1 }, { number: 2 }] });
});

test("an allergen that changes after the plan stops the run and the issuing", async () => {
  const p = await signUp(), { ids, plan } = await desserts(p); await p.ok("PATCH", `/api/products/${ids.Sorbet}`, { allergens: ["soy"], confirm: true });
  const r = await p.call("PATCH", `/api/plans/${plan}`, { do: "issue" }); expect([r.status, (await r.json()).error]).toEqual([409, "The allergens of Sorbet changed. Make the plan again."]);
  const { plan: two } = await p.ok("POST", "/api/plans", { start }); await p.ok("PATCH", `/api/plans/${two.id}`, { do: "issue" }); const first = floor(p).find(t => t.kind === "run")!; const id = Object.entries(ids).find(([k]) => k === first.product_name)![1];
  await p.ok("PATCH", `/api/products/${id}`, { allergens: ["fish:cod"] }); expect((await refuse(p, first.id, { do: "start" }))[1]).toContain("has to check the allergens"); await p.ok("PATCH", `/api/products/${id}`, { confirm: true }); expect((await refuse(p, first.id, { do: "start" }))[1]).toContain("changed after this plan was made");
});

test("skipping a run can't let an allergen through: the line itself is checked", async () => {
  const p = await signUp(), { plan, line: l } = await desserts(p); await p.ok("PATCH", `/api/plans/${plan}`, { do: "issue" }); const s = floor(p);
  await p.ok("PATCH", `/api/lines/${l}`, { now: "product", product_id: (await p.ok("GET", "/api/products")).products.find((x: { name: string }) => x.name === "Custard with almonds").id });
  expect((await refuse(p, s[0].id, { do: "start" }))[1]).toBe("Milk, egg and almond may still be on Line 1, and Sorbet doesn't have it. Plan again from now to get a full clean in between.");
  await go(p, s[0].id, { do: "skip", note: "No fruit" }); await go(p, s[1].id, { do: "done" }); expect((await refuse(p, s[2].id, { do: "start" }))[1]).toContain("may still be on Line 1");
});

test("plan again from now: what is done stays, the running run is kept, the rest is new", async () => {
  const p = await signUp(), { plan, ids } = await desserts(p); await p.ok("PATCH", `/api/plans/${plan}`, { do: "issue" }); const [s, q, ice] = floor(p); await go(p, s.id, { do: "start" }); await go(p, s.id, { do: "finish", made: 1200 }); await go(p, q.id, { do: "done" }); await go(p, ice.id, { do: "start" });
  const rush = await addOrder(p, ids.Sorbet, 300, "2027-03-01T20:00", { rush: true, number: "RUSH-1" }); const { plan: two } = await p.ok("POST", "/api/plans", { start }); const input = JSON.parse(row("plan", two.id).input);
  expect(input.orders.map((o: { id: string }) => o.id).sort()).toEqual([rush, ids["Custard order"], ids["Custard with almonds order"]].sort()); expect(input.lines[0].now).not.toBe("clean"); await p.ok("PATCH", `/api/plans/${two.id}`, { do: "issue" });
  const now = floor(p); expect(now.filter(t => t.status === "done")).toHaveLength(2); expect(now.filter(t => t.status === "going").map(t => t.id)).toEqual([ice.id]); expect(now.some(t => t.kind === "full" && t.plan_id === two.id)).toBe(true); expect(row("plan", plan).status).toBe("replaced");
  const next = now.find(t => t.status === "planned")!; expect((await refuse(p, next.id, { do: "start" }))[1]).toBe("Ice cream comes first on this line."); await go(p, ice.id, { do: "finish", made: 1200 });
});

test("a run that goes on after a sanitation is two parts, and the order ends with the second", async () => {
  const p = await signUp(), l = await addLine(p), a = await addProduct(p, l, "Long bread", ["wheat"]); await p.ok("PATCH", `/api/lines/${l}`, { now: "clean" }); const o = await addOrder(p, a, 600 * 20, "2027-03-31"); const { plan } = await p.ok("POST", "/api/plans", { start: "2027-03-05T12:00" }); await p.ok("PATCH", `/api/plans/${plan.id}`, { do: "issue" });
  const s = floor(p); expect(s.map(t => [t.kind, t.part, t.parts, t.qty])).toEqual([["run", 1, 2, 6000], ["wash", 1, 1, null], ["run", 2, 2, 6000]]);
  await go(p, s[0].id, { do: "start" }); const { plan: again } = await p.ok("POST", "/api/plans", { start: "2027-03-05T12:00" }); expect(JSON.parse(row("plan", again.id).input).orders[0].qty).toBe(6000);
  await go(p, s[0].id, { do: "finish", made: 6000 }); expect(row("customer_order", o).status).toBe("open"); await go(p, s[1].id, { do: "start" }); await go(p, s[1].id, good()); await go(p, s[2].id, { do: "start" }); await go(p, s[2].id, { do: "finish", made: 5900 }); expect(row("customer_order", o)).toMatchObject({ made: 11900, status: "done" });
});

test("what stops a plan is said in plain words", async () => {
  const p = await signUp(), ask = async (body: object = { start }) => { const r = await p.post("/api/plans", body); return [r.status, (await r.json()).error]; };
  expect(await ask()).toEqual([400, "Add a line first."]); const l = await addLine(p); expect(await ask()).toEqual([400, "There are no open orders to plan. Add an order first."]);
  const a = await addProduct(p, l, "Granola", ["nut:almond"], { confirm: false }); await addOrder(p, a); expect((await ask())[1]).toContain("Someone has to check the allergens of Granola first"); await p.ok("POST", "/api/products/confirm", { products: [{ id: a, allergens: ["nut:almond"] }] });
  expect((await ask({ start: "2027-02-30T06:00" }))[1]).toContain("Write a real date"); await p.ok("PATCH", `/api/products/${a}`, { speeds: {} }); expect((await ask())[1]).toContain("Write how fast Granola runs"); await p.ok("PATCH", `/api/products/${a}`, { speeds: { [l]: 300 } }); expect((await ask())[0]).toBe(200);
  const r = await p.post("/api/products/confirm", { products: [{ id: a, allergens: [] }] }); expect(r.status).toBe(409); expect((await p.post("/api/products", { name: "X", speeds: { nope: 5 } })).status).toBe(400); expect((await p.post("/api/products", { name: "X", allergens: ["unicorn"] })).status).toBe(400);
  const bad = await p.post("/api/lines", line("Bad", { hours: Array(7).fill(null) })); expect((await bad.json()).error).toContain("at least one day");
});

test("lists: products read their allergens, orders find their products", async () => {
  const p = await signUp(); const l = await addLine(p, "Oven line"); const text = "Product\tCode\tIngredients\tPack format\tOven line\nLemon cake\tLC1\tWheat flour, eggs, butter, soybean oil\tbox\t900\nRice crisp\tRC1\tRice, salt\tbag\t1,200\nBroken\t\t\t\tfast";
  const look = await p.ok("POST", "/api/products/list", { text }); expect(look.rows.map((r: { allergens: string[] }) => r.allergens.sort())).toEqual([["egg", "milk", "wheat"], []]); expect(look.rows[0].ask[0]).toContain("highly refined"); expect(look.problems).toEqual(['Row 4: "fast" is not a speed.']); expect((await p.ok("GET", "/api/products")).products).toHaveLength(0);
  await p.ok("POST", "/api/products/list", { text, save: true }); const { products } = await p.ok("GET", "/api/products"); expect(products.map((x: { name: string; confirmed_at: string | null; speeds: string }) => [x.name, x.confirmed_at, JSON.parse(x.speeds)[l]])).toEqual([["Lemon cake", null, 900], ["Rice crisp", null, 1200]]);
  const orders = "Order,Item,Qty,Due date,Customer,Rush\n1001,LC1,\"2,000\",3/4/2027,\"Smith, Co\",\n1002,rice crisp,500,2027-03-05 14:00,,yes\n1003,Pie,5,3/4/2027,,\n1004,LC1,5,2/30/2027,,"; const o = await p.ok("POST", "/api/orders/list", { text: orders, save: true }); expect(o.added).toBe(2); expect(o.problems).toEqual(['Row 4: there is no product called "Pie".', 'Row 5: "2/30/2027" is not a date.']);
  expect((await p.ok("GET", "/api/orders")).orders.map((x: Record<string, unknown>) => [x.number, x.qty, x.due, x.customer, x.rush])).toEqual([["1001", 2000, "2027-03-04", "Smith, Co", 0], ["1002", 500, "2027-03-05T14:00", "", 1]]);
});
