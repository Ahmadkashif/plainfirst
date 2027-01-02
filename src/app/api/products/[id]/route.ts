import { confirmed, ProductChange, type ProductRow, settle, speedsFor } from "@/product/store";
import { api } from "@/server/api";
import { db } from "@/server/db";
import { Oops } from "@/server/errors";

const same = (a: string[], b: string[]) => [...a].sort().join() === [...b].sort().join();
export const PATCH = api(async ({ ws, params, body }) => {
  const old = ws.data.get<ProductRow>("product", params.id, "That product"), { confirm, settled: answers = {}, ...c } = await body(ProductChange);
  const s = settle(ws, { ingredients: c.ingredients ?? old.ingredients, allergens: c.allergens ?? JSON.parse(old.allergens), given: JSON.parse(old.given), settled: JSON.parse(old.settled) }, answers, !!confirm);
  // new ingredients or allergens need a new look by a person
  const changed = !same(s.allergens, JSON.parse(old.allergens)) || (c.ingredients !== undefined && c.ingredients !== old.ingredients);
  const product = ws.data.update<ProductRow>("product", old.id, { ...c, ...s, ...(c.speeds ? { speeds: speedsFor(ws.data, c.speeds) } : {}), ...(confirm ? confirmed(ws) : changed ? { confirmed_by: null, confirmed_at: null } : {}) });
  const show = (p: ProductRow) => ({ name: p.name, allergens: JSON.parse(p.allergens), settled: JSON.parse(p.settled), confirmed_by: p.confirmed_by }); ws.record(confirm ? "product.confirmed" : "product.changed", product.name, show(old), show(product)); return { product };
});
export const DELETE = api(({ ws, params }) => {
  const p = ws.data.get<ProductRow>("product", params.id, "That product");
  if (db().prepare("select 1 from customer_order where workspace_id = ? and product_id = ? and status != 'done'").get(ws.id, p.id)) throw new Oops(409, `${p.name} still has open orders. Finish or remove them first.`);
  // it stays in old plans and records, out of sight
  ws.data.update("product", p.id, { retired: 1 }); ws.record("product.retired", p.name);
});
