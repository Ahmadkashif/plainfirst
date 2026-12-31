import { z } from "zod";
import { all, type PairRow, type ProductRow } from "@/product/store";
import { api } from "@/server/api";
import { Oops } from "@/server/errors";

const Pair = z.object({ from_product: z.string(), to_product: z.string(), minutes: z.union([z.literal("").transform(() => null), z.null(), z.coerce.number({ error: "Write a number of minutes" }).int().min(1, "Write at least 1 minute").max(1440)]).default(null) });
export const GET = api(({ ws }) => ({ pairs: ws.data.list<PairRow>("pair_rule", all) }));
export const POST = api(async ({ ws, body }) => {
  const g = await body(Pair), a = ws.data.get<ProductRow>("product", g.from_product, "That product"), b = ws.data.get<ProductRow>("product", g.to_product, "That product"); if (a.id === b.id) throw new Oops(400, "Choose two different products.");
  if (ws.data.list<PairRow>("pair_rule", { where: { from_product: a.id, to_product: b.id } }).length) throw new Oops(409, "There is already a rule for these two.");
  const pair = ws.data.insert<PairRow>("pair_rule", g); ws.record("rule.added", `Full clean from ${a.name} to ${b.name}`); return { pair };
});
