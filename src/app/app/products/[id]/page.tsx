import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ProductForm, Retire } from "@/client/products";
import { dayTime, local } from "@/product/clock";
import { linesOf, plantOf, type ProductRow } from "@/product/store";
import { pageWorkspace } from "@/server/page";
export const metadata: Metadata = { title: "Product" };
export default async function Page({ params }: PageProps<"/app/products/[id]">) {
  const ws = await pageWorkspace(), p = ws.data.find<ProductRow>("product", (await params).id); if (!p || p.retired) notFound();
  return <><p className="back"><Link href="/app/products">Products</Link></p><div className="top"><h1>{p.name}</h1><Retire id={p.id} name={p.name} /></div><p>{p.confirmed_at ? `Allergens checked by ${p.confirmed_by}, ${dayTime(local(p.confirmed_at, plantOf(ws.data).timezone))}. If you change them, someone has to check again.` : "Nobody has checked these allergens yet, so this product can't be planned."}</p><ProductForm lines={linesOf(ws.data).map(l => [l.id, l.name])} p={{ id: p.id, name: p.name, code: p.code, ingredients: p.ingredients, allergens: JSON.parse(p.allergens), setup: p.setup, clean_before: !!p.clean_before, speeds: JSON.parse(p.speeds), confirmed: false }} /></>;
}
