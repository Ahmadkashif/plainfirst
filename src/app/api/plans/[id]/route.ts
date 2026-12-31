import { z } from "zod";
import { issue, ownOrder } from "@/product/planner";
import type { PlanRow } from "@/product/store";
import { api } from "@/server/api";
import { Oops } from "@/server/errors";

const Change = z.discriminatedUnion("do", [z.object({ do: z.literal("order"), lines: z.array(z.array(z.string()).max(300)).max(50) }), z.object({ do: z.literal("choose"), which: z.enum(["suggested", "own"]) }), z.object({ do: z.literal("issue") })]);
export const GET = api(({ ws, params }) => { const p = ws.data.get<PlanRow>("plan", params.id, "That plan"); return { plan: { id: p.id, number: p.number, status: p.status, chosen: p.chosen, suggested: JSON.parse(p.suggested), byDue: JSON.parse(p.by_due), byLadder: JSON.parse(p.by_ladder), own: p.own && JSON.parse(p.own) } }; });
export const PATCH = api(async ({ ws, params, body }) => {
  const p = ws.data.get<PlanRow>("plan", params.id, "That plan"), c = await body(Change);
  if (c.do === "issue") issue(ws, p.id); else if (c.do === "order") ownOrder(ws, p.id, c.lines);
  else { if (p.status !== "draft") throw new Oops(409, "This plan is already issued."); if (c.which === "own" && !p.own) throw new Oops(400, "You haven't changed the order yet."); ws.data.update("plan", p.id, { chosen: c.which }); }
});
export const DELETE = api(({ ws, params }) => { const p = ws.data.get<PlanRow>("plan", params.id, "That plan"); if (p.status !== "draft") throw new Oops(409, "An issued plan stays on record."); ws.data.remove("plan", p.id); ws.record("plan.deleted", `Plan ${p.number}`); });
