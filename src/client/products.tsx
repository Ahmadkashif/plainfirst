"use client";
import { useState } from "react";
import { listNames } from "@/engine/allergens";
import { Do } from "./account-forms";
import { Allergens, Area, Check, PasteList, useReader } from "./fields";
import { Field, Form } from "./form";
import { send } from "./send";
type P = { id: string; name: string; code: string; ingredients: string; allergens: string[]; setup: string; clean_before: boolean; speeds: Record<string, number>; confirmed: boolean };
export function ProductForm({ lines, p }: { lines: [string, string][]; p?: P }) {
  const [keys, setKeys] = useState<string[]>(p?.allergens ?? []), [text, setText] = useState(p?.ingredients ?? ""), { read, view } = useReader(found => setKeys(k => [...new Set([...k, ...found])]));
  return (
    <Form className="product-form" button={p ? "Save changes" : "Add the product"} done={() => window.location.assign("/app/products")} action={async (v, f) => {
      const d = new FormData(f), g = { name: v.name, code: v.code, ingredients: v.ingredients, allergens: keys, setup: v.setup, clean_before: d.has("clean_before"), speeds: Object.fromEntries(lines.map(([id]) => [id, (v[`speed-${id}`] || "0").replaceAll(",", "")])), confirm: d.has("confirm") }; await send(p ? `/api/products/${p.id}` : "/api/products", g, p ? "PATCH" : "POST");
    }}>
      <div className="inline"><Field label="Product name" name="name" maxLength={160} defaultValue={p?.name} /><Field label="Code" name="code" required={false} maxLength={60} defaultValue={p?.code} /></div>
      <Area label="Ingredients, as on the label" name="ingredients" rows={4} value={p?.ingredients} onChange={setText} /><p className="acts"><button type="button" className="plain" onClick={() => read(text)}>Find allergens in this text</button></p>{view}
      <Allergens value={keys} onChange={setKeys} />
      <fieldset><legend>Units an hour</legend><p className="hint">Leave a line empty if this product can&apos;t run there.</p><div className="inline">{lines.map(([id, name]) => <Field key={id} label={name} name={`speed-${id}`} required={false} inputMode="decimal" defaultValue={p?.speeds[id] || ""} />)}</div></fieldset>
      <Field label="Pack or tooling" name="setup" required={false} maxLength={60} defaultValue={p?.setup} hint="Products with the same text need no set-up change between them. For example: Pouch 5 oz." />
      <Check name="clean_before" on={p?.clean_before}>Always do a full clean before this product, for a &quot;free from&quot; claim for example</Check>
      <div className="confirm"><Check name="confirm" on={p?.confirmed}>I have checked these allergens against the recipe and the suppliers&apos; sheets{keys.length ? `: ${listNames(keys)}` : ": none"}</Check><p className="hint">Only products that a person has checked can be planned. Your name and the time go on record.</p></div>
    </Form>
  );
}
/** Suggestions waiting for a person. Each is confirmed as shown, or opened to be changed. */
export function Waiting({ rows }: { rows: { id: string; name: string; ingredients: string; allergens: string[]; ask: string[] }[] }) {
  const [on, setOn] = useState<Set<string>>(new Set()), [say, setSay] = useState("");
  const go = async () => { try { await send("/api/products/confirm", { products: rows.filter(r => on.has(r.id)).map(r => ({ id: r.id, allergens: r.allergens })) }); window.location.reload(); } catch (e) { setSay((e as Error).message); } };
  return <div className="waiting"><ul>{rows.map(r => <li key={r.id}><label className="check"><input type="checkbox" checked={on.has(r.id)} onChange={() => setOn(s => { const n = new Set(s); if (!n.delete(r.id)) n.add(r.id); return n; })} /> <span><b>{r.name}</b> contains {r.allergens.length ? listNames(r.allergens).toLowerCase() : "no allergens"}</span></label>{r.ingredients && <p>{r.ingredients}</p>}{r.ask.length > 0 && <p className="ask">Check first: {r.ask.join(" ")}</p>}<a href={`/app/products/${r.id}`} aria-label={`Change ${r.name}`}>Change</a></li>)}</ul><p role="alert" data-part="error">{say}</p><p className="acts"><button type="button" disabled={!on.size} onClick={go}>{on.size ? `Confirm ${on.size} as shown` : "Tick the ones you have checked"}</button></p></div>;
}
export const Retire = ({ id, name }: { id: string; name: string }) => <Do path={`/api/products/${id}`} method="DELETE" confirm={`Retire ${name}? It stays in old plans and records.`} then="/app/products">Retire</Do>;
export const ProductList = ({ lines }: { lines: string[] }) => <PasteList path="/api/products/list" columns={<>The columns we look for are name, code, ingredients, allergens and pack format. For speed, use one column called &quot;Units per hour&quot;, or one for each line with the line&apos;s own name{lines.length ? <> ({lines.join("; ")})</> : ""}. Products with a name you already have are updated.</>} example={"Product\tIngredients\tPack\tUnits per hour\nLemon cake\tWheat flour, eggs, butter\tBox\t900"} look={r => <><b>{r.name}</b>{r.known && " (updates the one you have)"}: {r.allergens.length ? listNames(r.allergens).toLowerCase() : "no allergens found"}{r.ask.length > 0 && <small> To check: {r.ask.join(" ")}</small>}</>} />;
export function PairForm({ products }: { products: [string, string][] }) {
  const o = <><option value="">Choose a product</option>{products.map(([v, t]) => <option key={v} value={v}>{t}</option>)}</>;
  return <Form className="row-form" button="Add the rule" done={() => window.location.reload()} action={async v => { await send("/api/pairs", { from_product: v.from, to_product: v.to, minutes: v.minutes }); }}><p data-part="field"><label htmlFor="pf">After</label><select id="pf" name="from" required>{o}</select></p><p data-part="field"><label htmlFor="pt">Before</label><select id="pt" name="to" required>{o}</select></p><Field label="Minutes" name="minutes" inputMode="numeric" required={false} hint="Empty means the line's own time." /></Form>;
}
