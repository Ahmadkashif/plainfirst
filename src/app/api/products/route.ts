import { confirmed, Product, productsOf, type ProductRow, speedsFor } from "@/product/store";
import { api } from "@/server/api";
import { assertRoom } from "@/server/plans";

export const GET = api(({ ws }) => ({ products: productsOf(ws.data) }));
export const POST = api(async ({ ws, body }) => {
  const { confirm, ...g } = await body(Product); assertRoom(ws.id, "products");
  const product = ws.data.insert<ProductRow>("product", { ...g, speeds: speedsFor(ws.data, g.speeds), ...(confirm ? confirmed(ws) : {}) });
  ws.record("product.added", product.name, undefined, { allergens: g.allergens, confirmed: confirm }); return { product };
});
