import type { PairRow, ProductRow } from "@/product/store";
import { api } from "@/server/api";

export const DELETE = api(({ ws, params }) => { const r = ws.data.remove<PairRow>("pair_rule", params.id, "That rule"), n = (id: string) => ws.data.find<ProductRow>("product", id)?.name; ws.record("rule.deleted", `Full clean from ${n(r.from_product)} to ${n(r.to_product)}`); });
