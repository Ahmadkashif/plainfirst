import { z } from "zod";
import { confirmed, type ProductRow } from "@/product/store";
import { api } from "@/server/api";
import { db } from "@/server/db";
import { Oops } from "@/server/errors";

/** One person says that they checked these allergens. The page sends what they saw, so that a change in between is noticed. */
export const POST = api(async ({ ws, body }) => {
  const { products } = await body(z.object({ products: z.array(z.object({ id: z.string(), allergens: z.array(z.string()) })).min(1, "Choose at least one product").max(2000) }));
  db().transaction(() => { for (const g of products) { const p = ws.data.get<ProductRow>("product", g.id, "That product"); if ([...g.allergens].sort().join() !== [...(JSON.parse(p.allergens) as string[])].sort().join()) throw new Oops(409, `Someone changed ${p.name} just now. Reload the page and look again.`); ws.data.update("product", p.id, confirmed(ws)); ws.record("product.confirmed", p.name, undefined, { allergens: g.allergens }); } })();
  return { confirmed: products.length };
});
