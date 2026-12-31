import type { Person } from "./helpers";
const day = [360, 1320];
export const line = (name = "Line 1", more = {}) => ({ name, hours: [null, day, day, day, day, day, null], washes: [false, false, false, false, false, true, false], wash_minutes: 240, full_clean: 150, quick_clean: 20, setup_change: 15, overnight: true, closed: [], full_steps: ["Dry clean", "Wash", "Sanitize"], tests: [{ surface: "Belt", method: "ATP", limit: "under 30 RLU" }], ...more });
export const addLine = async (p: Person, name?: string, more = {}) => (await p.ok("POST", "/api/lines", line(name, more))).line.id as string;
export const addProduct = async (p: Person, lineId: string, name: string, allergens: string[], more = {}) => (await p.ok("POST", "/api/products", { name, allergens, speeds: { [lineId]: 600 }, confirm: true, ...more })).product.id as string;
export const addOrder = async (p: Person, product_id: string, qty = 1200, due = "2027-03-05", more = {}) => (await p.ok("POST", "/api/orders", { product_id, qty, due, ...more })).order.id as string;
export const start = "2027-03-01T06:00";
/** FDA's frozen desserts on one line, planned. */
export async function desserts(p: Person, prefix = "") {
  const l = await addLine(p, `${prefix}Line 1`); await p.ok("PATCH", `/api/lines/${l}`, { now: "clean" });
  const ids: Record<string, string> = {}; for (const [n, a] of [["Custard with almonds", ["milk", "egg", "nut:almond"]], ["Sorbet", []], ["Custard", ["milk", "egg"]], ["Ice cream", ["milk"]]] as const) { ids[n] = await addProduct(p, l, prefix + n, [...a]); ids[`${n} order`] = await addOrder(p, ids[n]); }
  const { plan } = await p.ok("POST", "/api/plans", { start }); return { line: l, ids, plan: plan.id as string };
}
export const tasks = (rows: unknown[]) => rows as { id: string; kind: string; status: string; product_name: string; seq: number; line_id: string; qty: number; part: number; parts: number; plan_id: string }[];
export const good = (n = 3) => ({ do: "record", steps: Array(n).fill(true), looked_clean: true, tests: [{ surface: "Belt", method: "ATP", result: "12 RLU", limit: "under 30 RLU", ok: true }] });
