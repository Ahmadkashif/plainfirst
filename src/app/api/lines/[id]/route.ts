import { z } from "zod";
import { LineChange, LineNow, type LineRow, type ProductRow } from "@/product/store";
import { api } from "@/server/api";
import { db } from "@/server/db";
import { Oops } from "@/server/errors";

const Change = z.union([LineNow.strict(), z.object({ floor_note: z.null() }).strict(), LineChange]);
export const PATCH = api(async ({ ws, params, body }) => {
  const old = ws.data.get<LineRow>("line", params.id, "That line"), c = await body(Change);
  if ("floor_note" in c) { ws.record("line.note_cleared", old.name, old.floor_note); return { line: ws.data.update("line", old.id, { floor_note: null, floor_note_at: null }) }; }
  if ("now" in c) {
    if (db().prepare("select 1 from task where workspace_id = ? and line_id = ? and status = 'going'").get(ws.id, old.id)) throw new Oops(409, "Something is going on this line. Finish it first.");
    const p = c.now === "product" ? ws.data.get<ProductRow>("product", c.product_id ?? "", "That product") : null;
    const line = ws.data.update<LineRow>("line", old.id, { now_state: c.now, now_product: p?.id ?? null, now_allergens: p ? JSON.parse(p.allergens) : [], now_since: new Date().toISOString() });
    ws.record("line.state_set", line.name, old.now_state, p?.name ?? c.now); return { line };
  }
  const line = ws.data.update<LineRow>("line", old.id, c), pick = (l: LineRow) => Object.fromEntries(Object.keys(c).map(k => [k, l[k as keyof LineRow]])); ws.record("line.changed", line.name, pick(old), pick(line)); return { line };
});
export const DELETE = api(({ ws, params }) => {
  const l = ws.data.get<LineRow>("line", params.id, "That line");
  if (db().prepare("select 1 from task where workspace_id = ? and line_id = ? and status != 'planned'").get(ws.id, l.id)) throw new Oops(409, "This line has records that you have to keep. Close it on every day instead of deleting it, or rename it.");
  ws.data.remove("line", l.id); ws.record("line.deleted", l.name);
}, { owner: true });
