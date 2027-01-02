import { stamp, at } from "../engine/plan.ts";
import { record } from "../server/audit.ts";
import { db } from "../server/db.ts";
import type { Scoped } from "../server/scoped.ts";
import { atMoment, local, utc } from "./clock.ts";
import { finishRun, recordTry, review, startClean, startRun } from "./floor.ts";
import { questions } from "./open.ts";
import { issue, makePlan } from "./planner.ts";
import { plantOf, type Actor, type TaskRow } from "./store.ts";

const ZONE = "America/Chicago";
/** Name, code, allergens, ingredients, pack, units an hour on line 1 and on line 2. All made up. */
const PRODUCTS: [string, string, string[], string, string, number, number][] = [
  ["Rice crisps, sea salt", "RC-10", [], "Rice, sunflower oil, sea salt", "Pouch 5 oz", 1400, 1200],
  ["Corn puffs", "CP-20", [], "Corn meal, sunflower oil, salt", "Pouch 5 oz", 1600, 1300],
  ["Rice crisps, cheddar", "RC-14", ["milk"], "Rice, sunflower oil, cheddar cheese (milk, salt, cultures, enzymes), whey", "Pouch 5 oz", 1300, 1100],
  ["Ranch puffs", "CP-26", ["milk", "egg"], "Corn meal, sunflower oil, buttermilk powder, dried egg yolk, onion, salt", "Pouch 5 oz", 1400, 1200],
  ["Seed clusters", "SC-30", ["sesame"], "Pumpkin seeds, sunflower seeds, sesame seeds, rice syrup, salt", "Bag 8 oz", 700, 900],
  ["Tamari almonds", "TA-41", ["nut:almond", "soy"], "Almonds, tamari (soybeans, salt), tapioca starch", "Bag 8 oz", 0, 800],
  ["Trail mix, classic", "TM-50", ["peanut", "nut:almond", "milk", "soy"], "Peanuts, almonds, raisins, milk chocolate (sugar, cocoa butter, whole milk, soy lecithin)", "Bag 8 oz", 0, 1000],
  ["Peanut bites", "PB-60", ["peanut"], "Peanuts, rice syrup, salt", "Bag 8 oz", 800, 1000],
  ["Pretzel mix", "PM-70", ["wheat", "soy"], "Pretzels (wheat flour, soybean oil, malt, salt), mustard seasoning", "Pouch 5 oz", 1500, 0],
  ["Cheddar pretzels", "PM-74", ["wheat", "milk", "soy"], "Pretzels (wheat flour, soybean oil, malt, salt), cheddar cheese (milk, salt, cultures, enzymes)", "Pouch 5 oz", 1300, 0],
  ["Everything crackers", "EC-80", ["wheat", "sesame"], "Wheat flour, sunflower oil, sesame seeds, poppy seeds, onion, garlic, salt", "Pouch 5 oz", 1100, 0],
  ["Plain roasted chickpeas", "CK-90", [], "Chickpeas, olive oil, salt", "Bag 8 oz", 900, 950],
];
const STEPS = ["Run the line empty and clear all product and film", "Take off the seasoning drum, scales and chute covers", "Dry clean with vacuum and color-coded brushes, top to bottom", "Wash the parts, wet wipe the fixed surfaces", "Sanitize and let dry", "Put the line back together and check for leftover product"];
const TESTS = [{ surface: "Infeed belt", method: "Allergen swab", limit: "none found" }, { surface: "Scale pan 3", method: "ATP", limit: "under 30 RLU" }];

/** Fills a sample workspace. Used by "try it with sample data" and by `npm run seed`. Every name, amount and recipe is made up. */
export async function seedSample({ id, data }: { id: string; data: Scoped }) {
  const owner = (db().prepare("select userId from member where organizationId = ? order by role = 'owner' desc limit 1").get(id) as { userId: string } | undefined)?.userId ?? null;
  const who = (userName: string, userId: string | null = null): Actor => ({ id, userId, userName, data, record: (...a) => record({ workspaceId: id, userId, userName }, ...a) });
  const planner = who("Sample planner"), lead = who("Sample line lead"), clean = who("Sample sanitation lead"), safety = { ...who("Sample food safety lead", owner), role: "owner" };
  const now = new Date(), here = local(now, ZONE), today = here.slice(0, 10), day = (n: number) => stamp(at(today) + n * 1440).slice(0, 10), moment = (d: number, time: string) => utc(`${day(d)}T${time}`, ZONE);
  /** Rows made now, dated back: their own order is kept. */
  const dated = (when: string, step: () => void) => {
    const from = new Date().toISOString(); atMoment(when, step); const back = `-${Math.max(0, (Date.parse(from) - Date.parse(when)) / 1000)} seconds`, move = (t: string, c: string) => db().prepare(`update "${t}" set ${c} = strftime('%Y-%m-%dT%H:%M:%fZ', ${c}, ?) where workspace_id = ? and ${c} >= ?`).run(back, id, from);
    for (const t of ["line", "product", "customer_order", "pair_rule", "plan", "task"]) move(t, "created_at"); move("audit", "at");
  };
  const products: Record<string, string> = {}, lines: string[] = [];
  const order = (number: string, code: string, qty: number, due: string, customer: string, more: object = {}) => { data.insert("customer_order", { number, product_id: products[code], qty, due, customer: `Sample customer ${customer}`, ...more }); planner.record("order.added", `${number}, ${PRODUCTS.find(p => p[1] === code)![0]}`); };
  dated(moment(-6, "09:10"), () => {
    data.update("plant", plantOf(data).id, { timezone: ZONE, address: "100 Example Road, Springfield" });
    const hours = Array(7).fill([360, 1320]), wash = new Date(`${day(-2)}T00:00:00Z`).getUTCDay(), base = Date.now();
    [["Line 1, pouches", 150, 20], ["Line 2, bags", 180, 25]].forEach(([name, full, quick], i) => { lines.push(data.insert<{ id: string }>("line", { name, hours, washes: hours.map((_, d) => d === wash), wash_minutes: 240, full_clean: full, quick_clean: quick, setup_change: 15, overnight: 1, full_steps: STEPS, tests: TESTS, now_state: "clean", now_since: moment(-6, "22:30"), created_at: new Date(base + i * 5).toISOString() }).id); planner.record("line.added", name as string); });
    for (const [name, code, allergens, ingredients, setup, a, b] of PRODUCTS) { products[code] = data.insert<{ id: string }>("product", { name, code, allergens, ingredients, setup, speeds: { ...(a ? { [lines[0]]: a } : {}), ...(b ? { [lines[1]]: b } : {}) }, settled: Object.fromEntries(questions({ ingredients, allergens }).map(q => [q.id, { key: "", by: safety.userName, at: moment(-6, "11:38") }])), confirmed_by: safety.userName, confirmed_at: moment(-6, "11:40") }).id; safety.record("product.confirmed", name, undefined, { allergens }); }
  });
  dated(moment(-5, "13:30"), () => {
    ([["PO 4101", "PM-74", 5200, -4, "A"], ["PO 4102", "RC-10", 8400, -3, "B"], ["PO 4103", "TM-50", 4500, -4, "C"], ["PO 4104", "RC-14", 6500, -3, "A"], ["PO 4105", "CK-90", 3800, -3, "D"], ["PO 4106", "PB-60", 4000, -2, "B"], ["PO 4107", "CP-20", 9600, -2, "C"], ["PO 4108", "CP-26", 7000, -2, "D"], ["PO 4109", "SC-30", 3600, -1, "A"], ["PO 4110", "EC-80", 5500, -1, "B"], ["PO 4111", "TA-41", 3200, -1, "E"],
      ["PO 4112", "RC-10", 9500, 0, "E"], ["PO 4113", "PM-70", 12000, 0, "C"], ["PO 4114", "TM-50", 8000, 0, "D"], ["PO 4115", "RC-14", 9800, 1, "B"], ["PO 4116", "PB-60", 8500, 1, "A"], ["PO 4117", "PM-74", 11000, 1, "E"], ["PO 4118", "CK-90", 9700, 2, "C"], ["PO 4119", "CP-20", 12000, 2, "D"], ["PO 4120", "SC-30", 8500, 2, "B"], ["PO 4121", "EC-80", 9600, 3, "A"], ["PO 4122", "TA-41", 7000, 3, "C"], ["PO 4123", "CP-26", 9000, 3, "B"], ["PO 4124", "RC-10", 9000, 4, "A"], ["PO 4125", "PB-60", 7000, 4, "D"], ["PO 4126", "TM-50", 7500, 4, "E"]] as const).forEach(([n, c, q, d, k]) => order(n, c, q, day(d), k));
  });
  const from = new Date().toISOString(), first = await makePlan(planner, { start: `${day(-4)}T06:00` }), went = moment(-5, "15:05");
  db().prepare("update plan set created_at = ? where id = ?").run(moment(-5, "14:50"), first.id); db().prepare("update audit set at = ? where workspace_id = ? and at >= ?").run(moment(-5, "14:50"), id, from);
  dated(went, () => void issue(planner, first.id));

  // the floor, up to this minute
  let lot = 300, cleans = 0;
  const work = (data.list<TaskRow>("task", { where: { plan_id: first.id }, order: "planned_start", limit: 1000 })).sort((a, b) => (a.planned_start < b.planned_start ? -1 : a.planned_start > b.planned_start ? 1 : a.seq - b.seq));
  type Event = { at: string; do: () => void }; const events: Event[] = [];
  const later = (s: string, min: number) => utc(stamp(at(s) + min), ZONE);
  for (const t of work) {
    const small = t.kind === "quick" || t.kind === "setup"; if (small) { events.push({ at: later(t.planned_end, -1), do: () => { startClean(clean, t.id); recordTry(clean, t.id, { steps: [], looked_clean: true, tests: [], correction: "", note: "" }); } }); continue; }
    if (t.kind === "run") { events.push({ at: later(t.planned_start, 0), do: () => void startRun(lead, t.id) }, { at: later(t.planned_end, -2), do: () => void finishRun(lead, t.id, { made: Math.round(t.qty! * (0.985 + ((lot * 7) % 13) / 1000)), lot: `L${lot++}`, complete: true, note: "" }) }); continue; }
    const n = ++cleans, answer = (ok: boolean) => ({ steps: STEPS.map(() => true), looked_clean: true, note: "", correction: ok ? "" : "Took the scale pan off again, washed and sanitized it, and swabbed it a second time.", tests: [{ ...TESTS[0], result: "None found", ok: true }, { ...TESTS[1], result: `${ok ? 8 + ((n * 7) % 15) : 64} RLU`, ok }] });
    events.push({ at: later(t.planned_start, 1), do: () => void startClean(clean, t.id) });
    if (n === 2) events.push({ at: later(t.planned_end, -30), do: () => void recordTry(clean, t.id, answer(false)) }, { at: later(t.planned_end, -28), do: () => void startClean(clean, t.id) });
    events.push({ at: later(t.planned_end, -2), do: () => void recordTry(clean, t.id, answer(true)) });
    if (n <= 3) events.push({ at: utc(`${stamp(at(t.planned_end) + 1440).slice(0, 10)}T1${n}:20`, ZONE), do: () => void review(safety, t.id, n === 2 ? "Second swab is good. Seen the first one." : "", []) });
  }
  db().transaction(() => { for (const e of events.sort((a, b) => (a.at < b.at ? -1 : a.at > b.at ? 1 : 0))) if (e.at < now.toISOString()) dated(e.at, e.do); })();

  // what came in since, and a plan that takes it in, ready to look at
  dated(new Date(now.getTime() - 50 * 60_000).toISOString(), () => { order("PO 4130", "RC-10", 3000, day(1), "F", { rush: 1 }); order("PO 4131", "TM-50", 3500, day(4), "C"); order("PO 4132", "RC-14", 5200, day(4), "E"); order("PO 4133", "CP-20", 6000, day(5), "A"); data.update("line", lines[1], { floor_note: "Scale 2 was reading low. We recalibrated it at the start of the shift.", floor_note_at: new Date(now.getTime() - 35 * 60_000).toISOString() }); });
  await makePlan(planner, { start: stamp(Math.ceil((at(here) + 1) / 15) * 15) });
}
