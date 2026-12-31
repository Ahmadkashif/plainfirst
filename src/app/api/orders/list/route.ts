import { z } from "zod";
import { local } from "@/product/clock";
import { readOrders } from "@/product/lists";
import { plantOf, productsOf } from "@/product/store";
import { api } from "@/server/api";
import { db } from "@/server/db";
import { Oops } from "@/server/errors";

export const POST = api(async ({ ws, body }) => {
  const { text, save } = await body(z.object({ text: z.string().max(1_500_000, "That list is too long"), save: z.boolean().default(false) })), products = productsOf(ws.data), got = readOrders(text, products, local(new Date(), plantOf(ws.data).timezone).slice(0, 10)), names = new Map(products.map(p => [p.id, p.name]));
  if (!save) return { rows: got.rows.map(r => ({ ...r, product: names.get(r.product_id) })), problems: got.problems }; if (!got.rows.length) throw new Oops(400, got.problems[0] ?? "There is nothing to add.");
  db().transaction(() => { for (const { line: _l, ...r } of got.rows) ws.data.insert("customer_order", r); })(); ws.record("order.list_added", `${got.rows.length} orders`); return { added: got.rows.length, problems: got.problems };
});
