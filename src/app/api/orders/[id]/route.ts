import { OrderChange, type OrderRow, type ProductRow } from "@/product/store";
import { api } from "@/server/api";
import { db } from "@/server/db";
import { Oops } from "@/server/errors";

const label = (o: OrderRow) => o.number || "Order without a number";
export const PATCH = api(async ({ ws, params, body }) => {
  const old = ws.data.get<OrderRow>("customer_order", params.id, "That order"), c = await body(OrderChange);
  if (c.product_id && c.product_id !== old.product_id) { ws.data.get<ProductRow>("product", c.product_id, "That product"); if (old.made > 0 || db().prepare("select 1 from task where workspace_id = ? and order_id = ? and status = 'going'").get(ws.id, old.id)) throw new Oops(409, "Part of this order is already made, so its product can't change."); }
  const order = ws.data.update<OrderRow>("customer_order", old.id, c), pick = (o: OrderRow) => Object.fromEntries(Object.keys(c).map(k => [k, o[k as keyof OrderRow]])); ws.record("order.changed", label(order), pick(old), pick(order)); return { order };
});
export const DELETE = api(({ ws, params }) => {
  const o = ws.data.get<OrderRow>("customer_order", params.id, "That order"); if (db().prepare("select 1 from task where workspace_id = ? and order_id = ? and status != 'planned'").get(ws.id, o.id)) throw new Oops(409, "This order has been run, so it stays. Mark it as done instead.");
  if (db().prepare("select 1 from task where workspace_id = ? and order_id = ?").get(ws.id, o.id)) throw new Oops(409, "This order is in the plan on the floor. Put it on hold and plan again from now.");
  ws.data.remove("customer_order", o.id); ws.record("order.deleted", label(o));
});
