"use client";
import { useDeferredValue, useMemo, useState } from "react";
import { ALLERGENS, listNames, nameOf } from "@/engine/allergens";
import { Do } from "./account-forms";
import { Allergens, Area, Check, PasteList, useReader } from "./fields";
import { Field, Form } from "./form";
import { type Answer, type Question, questions } from "@/product/open";
import { send } from "./send";
const count = (n: number) => `${n} ${n === 1 ? "thing" : "things"} to settle`;
/** One choice for each word that the reader can't settle. Nothing is chosen beforehand. */
function Settle({ open, extra = [], value, onChange }: { open: Question[]; extra?: string[]; value: Record<string, string>; onChange: (id: string, key: string) => void }) {
  return <ul className="settle">{open.map(q => { const group = q.keys[0]?.split(":")[0], more = extra.filter(k => !ALLERGENS.some(a => a.key === k) && (!q.keys.length || k.startsWith(`${group}:`))), keys = [...(q.keys.length ? q.keys : ALLERGENS.map(a => a.key)), ...more.filter(k => !q.keys.includes(k))]; return <li key={q.id}><label><b>{q.word}</b> <span>{q.question}</span><select value={value[q.id] ?? "?"} onChange={e => onChange(q.id, e.target.value)}><option value="?">Choose an answer</option><option value="">{q.keys.length === 1 ? `No ${nameOf(q.keys[0]).toLowerCase()} in the product from this` : "No allergen in it"}</option>{keys.map(k => <option key={k} value={k}>{q.keys.length === 1 ? `Yes, ${nameOf(k).toLowerCase()}` : nameOf(k)}</option>)}</select></label></li>; })}</ul>;
}
const chosen = (v: Record<string, string>) => Object.fromEntries(Object.entries(v).filter(([, k]) => k !== "?"));
type P = { id: string; name: string; code: string; ingredients: string; allergens: string[]; setup: string; clean_before: boolean; speeds: Record<string, number>; confirmed: boolean; given: string[]; settled: Record<string, Answer> };
export function ProductForm({ lines, p }: { lines: [string, string][]; p?: P }) {
  const [keys, setKeys] = useState<string[]>(p?.allergens ?? []), [text, setText] = useState(p?.ingredients ?? ""), { read, view } = useReader(found => setKeys(k => [...new Set([...k, ...found])]));
  const [answers, setAnswers] = useState<Record<string, string>>({}), late = useDeferredValue(text), all = useMemo(() => questions({ ingredients: late, allergens: keys, given: p?.given, settled: p?.settled }), [late, keys, p]), open = all.filter(q => q.id !== "nothing|"), left = open.filter(q => (answers[q.id] ?? "?") === "?" || (answers[q.id] !== "" && !keys.includes(answers[q.id])));
  const answer = (id: string, key: string) => { setAnswers(a => ({ ...a, [id]: key })); if (key && key !== "?") setKeys(k => (k.includes(key) ? k : [...k, key])); };
  // an answered question stays in view until the product is saved
  const [seen, setSeen] = useState<Question[]>([]), shown = [...open, ...seen.filter(s => answers[s.id] !== undefined && !open.some(q => q.id === s.id) && late.trim())]; if (open.some(q => !seen.some(s => s.id === q.id))) setSeen(s => [...s, ...open.filter(q => !s.some(x => x.id === q.id))]);
  return (
    <Form className="product-form" button={p ? "Save changes" : "Add the product"} done={() => window.location.assign("/app/products")} action={async (v, f) => {
      const d = new FormData(f), g = { name: v.name, code: v.code, ingredients: v.ingredients, allergens: keys, setup: v.setup, clean_before: d.has("clean_before"), speeds: Object.fromEntries(lines.map(([id]) => [id, (v[`speed-${id}`] || "0").replaceAll(",", "")])), settled: chosen(answers), confirm: d.has("confirm") }; await send(p ? `/api/products/${p.id}` : "/api/products", g, p ? "PATCH" : "POST");
    }}>
      <div className="inline"><Field label="Product name" name="name" maxLength={160} defaultValue={p?.name} /><Field label="Code" name="code" required={false} maxLength={60} defaultValue={p?.code} /></div>
      <Area label="Ingredients, as on the label" name="ingredients" rows={4} value={p?.ingredients} onChange={setText} /><p className="acts"><button type="button" className="plain" onClick={() => read(text)}>Find allergens in this text</button></p>{view}
      <Allergens value={keys} onChange={setKeys} />
      {shown.length > 0 && <fieldset className="tosettle"><legend>{left.length ? count(left.length) : "Everything is settled"}</legend><p className="hint">The reader doesn&apos;t know these, or can&apos;t tell. Look at the recipe or the supplier&apos;s sheet. If one has more than one allergen, choose one here and tick the others above.</p><Settle open={shown} extra={keys} value={answers} onChange={answer} /></fieldset>}
      <fieldset><legend>Units an hour</legend><p className="hint">Leave a line empty if this product can&apos;t run there.</p><div className="inline">{lines.map(([id, name]) => <Field key={id} label={name} name={`speed-${id}`} required={false} inputMode="decimal" defaultValue={p?.speeds[id] || ""} />)}</div></fieldset>
      <Field label="Pack or tooling" name="setup" required={false} maxLength={60} defaultValue={p?.setup} hint="Products with the same text need no set-up change between them. For example: Pouch 5 oz." />
      <Check name="clean_before" on={p?.clean_before}>Always do a full clean before this product, for a &quot;free from&quot; claim for example</Check>
      <div className="confirm"><Check name="confirm" on={p?.confirmed}>I have checked these allergens against the recipe and the suppliers&apos; sheets{left.length ? `. First settle ${left.length === 1 ? `"${left[0].word}"` : `the ${left.length} words above`}` : keys.length ? `: ${listNames(keys)}` : ": none"}</Check><p className="hint">Only products that a person has checked can be planned. Your name and the time go on record.</p></div>
    </Form>
  );
}
type Wait = { id: string; name: string; ingredients: string; allergens: string[]; open: Question[]; may: string };
/** Suggestions waiting for a person. Only products with nothing left to settle can be confirmed as shown. */
export function Waiting({ rows }: { rows: Wait[] }) {
  const ready = rows.filter(r => !r.open.length), rest = rows.filter(r => r.open.length), [on, setOn] = useState<Set<string>>(new Set()), [say, setSay] = useState("");
  const go = async () => { try { await send("/api/products/confirm", { products: ready.filter(r => on.has(r.id)).map(r => ({ id: r.id, allergens: r.allergens })) }); window.location.reload(); } catch (e) { setSay((e as Error).message); } };
  return <div className="waiting">
    {rest.length > 0 && <><h3>{rest.length} with something to settle first</h3><p>If a word has more than one allergen in it, open the product with &quot;Change&quot; and tick them all there.</p><ul>{rest.map(r => <Unsettled key={r.id} r={r} />)}</ul></>}
    {ready.length > 0 && <>{rest.length > 0 && <h3>{ready.length} ready to check</h3>}<ul>{ready.map(r => <li key={r.id}><label className="check"><input type="checkbox" checked={on.has(r.id)} onChange={() => setOn(s => { const n = new Set(s); if (!n.delete(r.id)) n.add(r.id); return n; })} /> <span><b>{r.name}</b> contains {r.allergens.length ? listNames(r.allergens).toLowerCase() : "no allergens"}</span></label>{r.ingredients && <p>{r.ingredients}</p>}{r.may && <p>Left out: {r.may}.</p>}<a href={`/app/products/${r.id}`} aria-label={`Change ${r.name}`}>Change</a></li>)}</ul>
      <p role="alert" data-part="error">{say}</p><p className="acts"><button type="button" disabled={!on.size} onClick={go}>{on.size ? `Confirm ${on.size} as shown` : "Tick the ones you have checked"}</button></p></>}
  </div>;
}
function Unsettled({ r }: { r: Wait }) {
  const [v, setV] = useState<Record<string, string>>({}), [say, setSay] = useState(""), n = Object.keys(chosen(v)).length;
  const save = async () => { try { await send(`/api/products/${r.id}`, { settled: chosen(v) }, "PATCH"); window.location.reload(); } catch (e) { setSay((e as Error).message); } };
  return <li><p className="name"><b>{r.name}</b> has {count(r.open.length)}. {r.allergens.length ? `Found so far: ${listNames(r.allergens).toLowerCase()}.` : "Nothing found so far."}</p>{r.ingredients && <p>{r.ingredients}</p>}{r.may && <p>Left out: {r.may}.</p>}<Settle open={r.open} value={v} onChange={(id, k) => setV(o => ({ ...o, [id]: k }))} /><p role="alert" data-part="error">{say}</p><p className="acts"><button type="button" disabled={!n} onClick={save}>{n ? `Save ${n === 1 ? "this answer" : `these ${n} answers`}` : "Choose the answers"}<span className="sr"> for {r.name}</span></button></p><a href={`/app/products/${r.id}`} aria-label={`Change ${r.name}`}>Change</a></li>;
}
export const Retire = ({ id, name }: { id: string; name: string }) => <Do path={`/api/products/${id}`} method="DELETE" confirm={`Retire ${name}? It stays in old plans and records.`} then="/app/products">Retire</Do>;
export const ProductList = ({ lines }: { lines: string[] }) => <PasteList path="/api/products/list" columns={<>The columns we look for are name, code, ingredients, allergens and pack format. For speed, use one column called &quot;Units per hour&quot;, or one for each line with the line&apos;s own name{lines.length ? <> ({lines.join("; ")})</> : ""}. Products with a name you already have are updated.</>} example={"Product\tIngredients\tPack\tUnits per hour\nLemon cake\tWheat flour, eggs, butter\tBox\t900"} look={r => <><b>{r.name}</b>{r.known && " (updates the one you have)"}: {r.allergens.length ? listNames(r.allergens).toLowerCase() : r.ask.length ? "nothing found yet" : "no allergens found"}{r.ask.length > 0 && <small> {count(r.ask.length)}: {r.ask.join(" ")}</small>}</>} />;
export function PairForm({ products }: { products: [string, string][] }) {
  const o = <><option value="">Choose a product</option>{products.map(([v, t]) => <option key={v} value={v}>{t}</option>)}</>;
  return <Form className="row-form" button="Add the rule" done={() => window.location.reload()} action={async v => { await send("/api/pairs", { from_product: v.from, to_product: v.to, minutes: v.minutes }); }}><p data-part="field"><label htmlFor="pf">After</label><select id="pf" name="from" required>{o}</select></p><p data-part="field"><label htmlFor="pt">Before</label><select id="pt" name="to" required>{o}</select></p><Field label="Minutes" name="minutes" inputMode="numeric" required={false} hint="Empty means the line's own time." /></Form>;
}
