import { all, Order, type OrderRow, type ProductRow } from "@/product/store";
import { api } from "@/server/api";

export const GET = api(({ ws }) => ({ orders: ws.data.list<OrderRow>("customer_order", { order: "due", ...all }) }));
export const POST = api(async ({ ws, body }) => {
  const g = await body(Order), p = ws.data.get<ProductRow>("product", g.product_id, "That product");
  const order = ws.data.insert<OrderRow>("customer_order", { ...g, earliest: g.earliest || null }); ws.record("order.added", `${g.number || "Order"}, ${p.name}`); return { order };
});
