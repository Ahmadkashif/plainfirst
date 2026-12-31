import { expect, test } from "vitest";
import { ALLERGENS, ownKey } from "@/engine/allergens";
import { local, ZONES } from "@/product/clock";
import { db } from "@/server/db";
import { pdfText } from "../pdf";
import { signUp } from "./helpers";
import { addLine, addOrder, addProduct, line, start } from "./plant";

test("every time zone on the list works from plan to finished run", async () => {
  const p = await signUp("Zones"), l = await addLine(p); await p.ok("PATCH", `/api/lines/${l}`, { now: "clean" }); const milk = await addProduct(p, l, "Milk tart", ["milk"]);
  for (const [zone] of ZONES) {
    await p.ok("PATCH", "/api/plant", { timezone: zone, address: "", reviewers: [] }); await p.ok("PATCH", `/api/lines/${l}`, { now: "clean" });
    await addOrder(p, milk, 600, "2027-03-05"); const { plan } = await p.ok("POST", "/api/plans", { start }); await p.ok("PATCH", `/api/plans/${plan.id}`, { do: "issue" });
    const t = db().prepare("select id from task where plan_id = ? and kind = 'run'").get(plan.id) as { id: string }; await p.ok("POST", `/api/tasks/${t.id}`, { do: "start" }); await p.ok("POST", `/api/tasks/${t.id}`, { do: "finish", made: 600, complete: true });
    const row = db().prepare("select finished_at from task where id = ?").get(t.id) as { finished_at: string }; expect(local(row.finished_at, zone), zone).toMatch(/^\d{4}-\d\d-\d\dT\d\d:\d\d$/);
  }
  await expect(p.ok("PATCH", "/api/plant", { timezone: "Europe/Paris", address: "", reviewers: [] })).rejects.toThrow(/400|422/);
}, 90_000);

test("every allergen on the list, and one of your own, forces a full clean before a plain product and prints by name", async () => {
  const p = await signUp("Allergens"), l = await addLine(p); await p.ok("PATCH", `/api/lines/${l}`, { now: "clean" });
  const keys = [...ALLERGENS.map(a => [a.key, a.name]), [ownKey("Mustard"), "Mustard"]] as [string, string][]; expect(keys.length).toBeGreaterThan(20); const plain = await addProduct(p, l, "Plain", []); await addOrder(p, plain, 60, "2027-03-02");
  for (const [k, name] of keys) {
    const one = await addProduct(p, l, `With ${name}`, [k]); await p.ok("PATCH", `/api/lines/${l}`, { now: "product", product_id: one }); const { plan } = await p.ok("POST", "/api/plans", { start }), full = (await p.ok("GET", `/api/plans/${plan.id}`)).plan.suggested.totals.full; expect(full, k).toBe(1);
    expect((await pdfText(new Uint8Array(await (await p.call("GET", `/api/plans/${plan.id}/file?what=pdf`)).arrayBuffer()))).join(" ").toLowerCase(), k).toContain(name.toLowerCase());
  }
}, 120_000);

test("what is on the line: clean, a product or not known", async () => {
  const p = await signUp("States"), l = await addLine(p), plain = await addProduct(p, l, "Plain", []), nut = await addProduct(p, l, "Nut bar", ["peanut"]); await addOrder(p, plain, 60, "2027-03-02");
  for (const [body, full] of [[{ now: "clean" }, 0], [{ now: "product", product_id: plain }, 0], [{ now: "product", product_id: nut }, 1], [{ now: "unknown" }, 1]] as const) { await p.ok("PATCH", `/api/lines/${l}`, body); const { plan } = await p.ok("POST", "/api/plans", { start }); expect((await p.ok("GET", `/api/plans/${plan.id}`)).plan.suggested.totals.full, JSON.stringify(body)).toBe(full); }
});

test("a line can be open any one day, day or night, and refuses none at all", async () => {
  const p = await signUp("Days");
  for (let d = 0; d < 7; d++) for (const h of [[360, 840], [1320, 1800]]) { const l = await addLine(p, `D${d} ${h[0]}`, { hours: Array.from({ length: 7 }, (_, i) => (i === d ? h : null)), washes: Array(7).fill(false) }); await p.ok("PATCH", `/api/lines/${l}`, { now: "clean" }); const x = await addProduct(p, l, `P${d}${h[0]}`, []); await addOrder(p, x, 60, "2027-03-20"); const { plan } = await p.ok("POST", "/api/plans", { start }), t = (await p.ok("GET", `/api/plans/${plan.id}`)).plan.suggested.totals; expect(t.late, `${d} ${h}`).toBe(0); const o = (await p.ok("GET", "/api/orders")).orders[0]; await p.ok("DELETE", `/api/orders/${o.id}`); await p.ok("DELETE", `/api/products/${x}`); await p.ok("DELETE", `/api/lines/${l}`); }
  expect((await p.call("POST", "/api/lines", line("Never", { hours: Array(7).fill(null) }))).status).toBe(400);
}, 90_000);
