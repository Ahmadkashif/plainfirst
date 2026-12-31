import type { Metadata } from "next";
import Link from "next/link";
import { OrderForm, OrderList, OrderRow as Row } from "@/client/orders";
import { day, dayTime, local, time } from "@/product/clock";
import { all, latest, type OrderRow, plantOf, type ProductRow, productsOf, tasksOn, linesOf } from "@/product/store";
import { amount } from "@/product/view";
import { pageWorkspace } from "@/server/page";
export const metadata: Metadata = { title: "Orders" };
export default async function Page() {
  const ws = await pageWorkspace(), today = local(new Date(), plantOf(ws.data).timezone).slice(0, 10), products = productsOf(ws.data), names = new Map(ws.data.list<ProductRow>("product", all).map(p => [p.id, p.name])), opts = products.map((p): [string, string] => [p.id, p.name]), orders = ws.data.list<OrderRow>("customer_order", { order: "due", ...all }), plan = latest(ws.data, "issued");
  const ends = new Map(linesOf(ws.data).flatMap(l => tasksOn(ws.id, l.id)).filter(t => t.kind === "run" && t.order_id && t.status !== "done").map(t => [t.order_id!, t])), open = orders.filter(o => o.status === "open"), hold = orders.filter(o => o.status === "hold"), done = orders.filter(o => o.status === "done").reverse();
  const show = (o: OrderRow) => { const t = ends.get(o.id), late = o.status === "open" && o.due.slice(0, 10) < today; return <Row key={o.id} o={o} products={opts} today={today}><div className="o"><p className="due" data-late={late || undefined}>{day(o.due)}{o.due.length > 10 && ` ${time(o.due)}`}</p><p><b>{names.get(o.product_id)}</b> {amount(o.qty)}{o.made > 0 && `, ${amount(o.made)} made`}{!!o.rush && <em className="rush">Rush</em>}</p><p className="soft">{[o.number, o.customer].filter(Boolean).join(", ")}</p><p className="soft">{o.status !== "open" ? "" : t ? (t.status === "going" ? "Running now" : `Planned to finish ${dayTime(t.planned_end)}`) : plan ? "Not in the plan on the floor" : ""}{late && " Past its due date"}</p></div></Row>; };
  return (
    <>
      <h1>Orders</h1>
      {!products.length ? <p className="empty">Orders need products first. <Link href="/app/products">Add your products</Link></p> : <>
        <div className="adders"><details open={!orders.length || undefined}><summary>Add an order</summary><OrderForm products={opts} today={today} /></details><details><summary>Paste a list</summary><OrderList /></details></div>
        <section aria-labelledby="op"><h2 id="op">Open, {open.length}</h2>{open.length ? <ul className="orders">{open.map(show)}</ul> : <p className="empty">No open orders.</p>}</section>
        {hold.length > 0 && <section aria-labelledby="ho"><h2 id="ho">On hold, {hold.length}</h2><ul className="orders">{hold.map(show)}</ul></section>}
        {done.length > 0 && <details className="done"><summary>Done, {done.length}</summary><ul className="orders">{done.slice(0, 200).map(show)}</ul></details>}
      </>}
    </>
  );
}
