import type { Metadata } from "next";
import Link from "next/link";
import { ProductForm } from "@/client/products";
import { linesOf } from "@/product/store";
import { pageWorkspace } from "@/server/page";
export const metadata: Metadata = { title: "Add a product" };
export default async function Page() { const ws = await pageWorkspace(), lines = linesOf(ws.data); return <><p className="back"><Link href="/app/products">Products</Link></p><h1>Add a product</h1>{!lines.length && <p className="warn">Add a line first, so that you can say how fast this product runs there. <Link href="/app/lines/new">Add a line</Link></p>}<ProductForm lines={lines.map(l => [l.id, l.name])} /></>; }
