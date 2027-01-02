import { z } from "zod";
import { product as config } from "@config";
import { readProducts } from "@/product/lists";
import { linesOf, productsOf } from "@/product/store";
import { api } from "@/server/api";
import { db } from "@/server/db";
import { Oops } from "@/server/errors";
import { standing } from "@/server/plans";

/** Looks at a pasted list. With save it adds the products, or updates those with the same name. All of them still need a person to confirm. */
export const POST = api(async ({ ws, body }) => {
  const { text, save } = await body(z.object({ text: z.string().max(1_500_000, "That list is too long"), save: z.boolean().default(false) })), got = readProducts(text, linesOf(ws.data)), have = new Map(productsOf(ws.data).map(p => [p.name.toLowerCase(), p]));
  const rows = got.rows.map(r => ({ ...r, known: have.has(r.name.toLowerCase()) })); if (!save) return { rows, problems: got.problems }; if (!rows.length) throw new Oops(400, got.problems[0] ?? "There is nothing to add.");
  const room = standing(ws.id).plan.limits.products ?? Infinity, fresh = rows.filter(r => !r.known).length; if (have.size + fresh > room) throw new Oops(402, `Your plan has room for ${room} products. This list would make ${have.size + fresh}.`, "limit");
  db().transaction(() => { for (const { line: _l, ask: _a, known, ...r } of rows) { const old = known ? have.get(r.name.toLowerCase())! : null; if (old) ws.data.update("product", old.id, { given: r.given.length || r.ingredients || r.allergens.length ? r.given : JSON.parse(old.given), code: r.code || old.code, ingredients: r.ingredients || old.ingredients, allergens: r.allergens.length || r.ingredients ? r.allergens : JSON.parse(old.allergens), setup: r.setup || old.setup, speeds: { ...JSON.parse(old.speeds), ...r.speeds }, confirmed_by: null, confirmed_at: null }); else ws.data.insert("product", { ...r }); } })();
  ws.record("product.list_added", `${rows.length} products`); return { added: fresh, changed: rows.length - fresh, problems: got.problems, name: config.name };
});
