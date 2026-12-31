import type { Metadata } from "next";
import { Do } from "@/client/account-forms";
import { PlantForm } from "@/client/lines";
import { PairForm } from "@/client/products";
import { rules } from "@/engine/allergens";
import { ZONES } from "@/product/clock";
import { all, plantOf, type ProductRow, productsOf } from "@/product/store";
import { pairsOf } from "@/product/view";
import { db } from "@/server/db";
import { pageWorkspace } from "@/server/page";
export const metadata: Metadata = { title: "Plant and rules" };
export default async function Page() {
  const ws = await pageWorkspace(), p = plantOf(ws.data), people = db().prepare("select u.id, u.name from member m join user u on u.id = m.userId where m.organizationId = ? order by u.name").all(ws.id) as { id: string; name: string }[], products = productsOf(ws.data), names = new Map(ws.data.list<ProductRow>("product", all).map(x => [x.id, x.name])), pairs = pairsOf(ws.data), chosen = JSON.parse(p.reviewers) as string[];
  return (
    <>
      <h1>Plant and rules</h1>
      <section aria-labelledby="rule"><h2 id="rule">The cleaning rule</h2><p className="lead">If the last product has an allergen that the next one doesn&apos;t, the line gets a full clean in between. Otherwise a quick clean is enough.</p><p>You can ask for more full cleans than this. Nobody can ask for fewer. Kinds of tree nut, fish and shellfish count one by one: almond is no cover for walnut. The allergen list is <a href={rules.sources.list.url}>FDA&apos;s nine</a>, checked {rules.checked}. The idea of running from plain to complex is in <a href={rules.sources.order.url}>FDA&apos;s draft guidance on allergen programs</a>.</p></section>
      <section aria-labelledby="own"><h2 id="own">Your own extra cleans</h2><p>For a pair where a quick clean isn&apos;t enough for another reason, such as a strong color or flavor.</p>{pairs.length ? <ul className="pairs">{pairs.map(x => <li key={x.id}><span>Full clean after <b>{names.get(x.from_product)}</b>, before <b>{names.get(x.to_product)}</b>{x.minutes ? `, ${x.minutes} minutes` : ""}</span><Do path={`/api/pairs/${x.id}`} method="DELETE">Remove</Do></li>)}</ul> : <p className="empty">No extra rules. The allergens alone decide.</p>}{products.length > 1 && <PairForm products={products.map(x => [x.id, x.name])} />}</section>
      <section aria-labelledby="pl"><h2 id="pl">Plant</h2>{ws.role === "owner" ? <PlantForm zones={ZONES.map(z => [z[0], z[1]])} plant={{ timezone: p.timezone, address: p.address, reviewers: chosen }} people={people.map(x => [x.id, x.name])} owner /> : <p>{ZONES.find(z => z[0] === p.timezone)?.[1]} time. {p.address} Reviewers: {people.filter(x => chosen.includes(x.id)).map(x => x.name).join(", ") || "owners"}. An owner can change this.</p>}</section>
    </>
  );
}
