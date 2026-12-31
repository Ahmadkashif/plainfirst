import { expect, test } from "vitest";
import { db } from "@/server/db";
import { Browser } from "./helpers";

test("the sample plant has a week behind it, work going on and a plan to compare", async () => {
  const s = new Browser(); await s.ok("POST", "/api/sample"); const { plans } = await s.ok("GET", "/api/plans"); expect(plans.map((p: { number: number; status: string }) => [p.number, p.status])).toEqual([[2, "draft"], [1, "issued"]]);
  const [draft, first] = (await Promise.all(plans.map((p: { id: string }) => s.ok("GET", `/api/plans/${p.id}`)))).map(x => x.plan);
  if (process.env.SHOW) for (const p of [first, draft]) for (const k of ["byDue", "byLadder", "suggested"]) console.log(p.number, k, JSON.stringify(p[k].totals));
  for (const p of [first, draft]) { expect(p.suggested.totals.full).toBeLessThan(p.byDue.totals.full); expect(p.suggested.totals.late).toBeLessThanOrEqual(p.byDue.totals.late); }
  const { records } = await s.ok("GET", "/api/records"); const big = records.filter((r: { kind: string }) => r.kind === "full" || r.kind === "wash"); expect(big.length).toBeGreaterThan(3); expect(records.some((r: { tries: unknown[] }) => r.tries.length === 2)).toBe(true); expect(big.some((r: { reviewed_at: string | null }) => r.reviewed_at)).toBe(true); expect(big.some((r: { reviewed_at: string | null; status: string }) => !r.reviewed_at && r.status === "done")).toBe(true);
  if (process.env.SHOW) console.log(db().prepare("select kind, status, count(*) n from task group by 1, 2").all());
  const at = (db().prepare("select at from audit order by id").all() as { at: string }[]).map(x => x.at); expect(new Set(at.map(x => x.slice(0, 10))).size).toBeGreaterThan(4); expect(at.every(x => x <= new Date().toISOString())).toBe(true); expect(db().prepare("select count(*) n from clean_try where finished_at > strftime('%Y-%m-%dT%H:%M:%fZ', 'now') or started_at > finished_at").get()).toEqual({ n: 0 });
}, 60_000);
