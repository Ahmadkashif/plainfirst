import { confirmed, Product, settle, productsOf, type ProductRow, speedsFor } from "@/product/store";
import { api } from "@/server/api";
import { assertRoom } from "@/server/plans";

export const GET = api(({ ws }) => ({ products: productsOf(ws.data) }));
export const POST = api(async ({ ws, body }) => {
  const { confirm, settled: answers, ...g } = await body(Product); assertRoom(ws.id, "products");
  const s = settle(ws, { ...g, given: [], settled: {} }, answers, confirm);
  const product = ws.data.insert<ProductRow>("product", { ...g, ...s, speeds: speedsFor(ws.data, g.speeds), ...(confirm ? confirmed(ws) : {}) });
  ws.record("product.added", product.name, undefined, { allergens: s.allergens, settled: s.settled, confirmed: confirm }); return { product };
});
