import type { Metadata } from "next";
import Link from "next/link";
import { ProductList, Waiting } from "@/client/products";
import { readIngredients } from "@/engine/read";
import { checked, openOf } from "@/product/open";
import { day, local } from "@/product/clock";
import { linesOf, plantOf, productsOf } from "@/product/store";
import { pageWorkspace } from "@/server/page";
import { Tags } from "@/ui/tags";
export const metadata: Metadata = { title: "Products" };
export default async function Page() {
  const ws = await pageWorkspace(), zone = plantOf(ws.data).timezone, lines = linesOf(ws.data), products = productsOf(ws.data), wait = products.filter(p => !checked(p));
  return (
    <>
      <div className="top"><h1>Products</h1><p><Link className="button" href="/app/products/new">Add a product</Link></p></div>
      <details className="adders-one" open={!products.length || undefined}><summary>Paste a list</summary><ProductList lines={lines.map(l => l.name)} /></details>
      {wait.length > 0 && <section aria-labelledby="w" className="wait"><h2 id="w">{wait.length} {wait.length === 1 ? "product waits" : "products wait"} for a person</h2><p>We read the ingredients and suggest what is in them. What we don&apos;t know, you settle first. Then check each product against the recipe and the suppliers&apos; sheets. Your name goes on the record.</p><Waiting rows={wait.map(p => ({ id: p.id, name: p.name, ingredients: p.ingredients, allergens: JSON.parse(p.allergens), open: openOf(p), may: readIngredients(p.ingredients).may }))} /></section>}
      {products.length > 0 ? <div className="scroll" role="region" aria-label="All products" tabIndex={0}><table><thead><tr><th scope="col">Product</th><th scope="col">Contains</th><th scope="col">Pack</th><th scope="col">Units an hour</th><th scope="col">Allergens checked</th></tr></thead><tbody>{products.map(p => { const s = JSON.parse(p.speeds) as Record<string, number>, runs = lines.filter(l => s[l.id] > 0); return <tr key={p.id}><th scope="row"><Link href={`/app/products/${p.id}`}>{p.name}</Link>{p.code && <small> {p.code}</small>}</th><td><Tags keys={JSON.parse(p.allergens)} names none={checked(p) ? undefined : openOf(p).length ? "Not settled yet" : "None found"} /></td><td>{p.setup}{!!p.clean_before && <small> Full clean before it, always</small>}</td><td>{runs.length ? runs.map(l => <span key={l.id} className="speed">{s[l.id].toLocaleString("en-US")} <small>{l.name.split(",")[0]}</small></span>) : <span className="bad">No speed yet</span>}</td><td>{p.confirmed_at && checked(p) ? <>{p.confirmed_by}<small> {day(local(p.confirmed_at, zone))}</small></> : <span className="bad">Not yet</span>}</td></tr>; })}</tbody></table></div> : <p className="empty">No products yet. Paste your list above, or add them one by one.</p>}
    </>
  );
}
