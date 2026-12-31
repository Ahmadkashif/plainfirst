"use client";
import { useState } from "react";
import { Do } from "./account-forms";
import { Check, PasteList, Select } from "./fields";
import { Field, Form } from "./form";
import { send } from "./send";
type O = { id: string; number: string; product_id: string; qty: number; made: number; due: string; earliest: string | null; customer: string; rush: number; status: string };
const reload = () => window.location.reload();
export function OrderForm({ products, order: o, today }: { products: [string, string][]; order?: O; today: string }) {
  return (
    <Form className="grid-form" button={o ? "Save changes" : "Add the order"} done={reload} action={async (v, f) => { const g = { number: v.number, product_id: v.product, qty: v.qty.replaceAll(",", ""), due: v.time ? `${v.due}T${v.time}` : v.due, earliest: v.earliest, customer: v.customer, rush: new FormData(f).has("rush") }; await send(o ? `/api/orders/${o.id}` : "/api/orders", g, o ? "PATCH" : "POST"); }}>
      <Select label="Product" name="product" options={o ? products : [["", "Choose a product"], ...products]} value={o?.product_id} /><Field label="Quantity" name="qty" inputMode="decimal" defaultValue={o?.qty} />
      <Field label="Due on" name="due" type="date" min={o ? undefined : today} defaultValue={o?.due.slice(0, 10)} /><Field label="By this time" name="time" type="time" required={false} defaultValue={o?.due.slice(11, 16)} hint="Empty means the end of that day." />
      <Field label="Order number" name="number" required={false} maxLength={60} defaultValue={o?.number} /><Field label="Customer" name="customer" required={false} maxLength={100} defaultValue={o?.customer} />
      <Field label="Can't start before" name="earliest" type="date" required={false} defaultValue={o?.earliest?.slice(0, 10)} hint="If ingredients come later." /><Check name="rush" on={!!o?.rush}>Rush: being late on this one is worse</Check>
    </Form>
  );
}
export function OrderRow({ o, products, today, children }: { o: O; products: [string, string][]; today: string; children: React.ReactNode }) {
  const [edit, setEdit] = useState(false), path = `/api/orders/${o.id}`, name = o.number || "this order";
  return <li>{children}<div className="acts"><button type="button" className="plain" aria-expanded={edit} aria-label={`Change ${name}`} onClick={() => setEdit(!edit)}>{edit ? "Close" : "Change"}</button>{o.status === "open" ? <Do path={path} method="PATCH" body={{ status: "hold" }}>Hold</Do> : <Do path={path} method="PATCH" body={{ status: "open" }}>Open again</Do>}{o.status === "open" && o.made > 0 && <Do path={path} method="PATCH" body={{ status: "done" }}>Mark as done</Do>}{o.made === 0 && <Do path={path} method="DELETE" confirm={`Delete ${name}?`}>Delete</Do>}</div>{edit && <OrderForm products={products} order={o} today={today} />}</li>;
}
export const OrderList = () => <PasteList path="/api/orders/list" columns="The columns we look for are product (name or code), quantity and due date. Order number, customer, earliest start and rush are used when they are there." example={"Order\tProduct\tQty\tDue date\tCustomer\n1001\tLemon cake\t2,000\t3/4/2027\tSample Foods"} look={r => <><b>{r.product}</b>, {r.qty.toLocaleString("en-US")} by {r.due.replace("T", " ")}{r.number && `, ${r.number}`}{r.customer && `, ${r.customer}`}{r.rush && ", rush"}</>} />;
