"use client";
import { type ReactNode, useId, useState } from "react";
import { ALLERGENS, nameOf, ownKey, rules } from "@/engine/allergens";
import type { Reading } from "@/engine/read";
import { send } from "./send";

export function Select({ label, name, options, value = "", hint, onChange }: { label: string; name: string; options: [string, string][]; value?: string; hint?: string; onChange?: (v: string) => void }) {
  const id = useId(); return <p data-part="field"><label htmlFor={id}>{label}</label><select id={id} name={name} defaultValue={value} onChange={e => onChange?.(e.target.value)} aria-describedby={hint ? `${id}-h` : undefined}>{options.map(([v, t]) => <option key={v} value={v}>{t}</option>)}</select>{hint && <small id={`${id}-h`}>{hint}</small>}</p>;
}
export function Area({ label, name, hint, rows = 3, value = "", required, onChange }: { label: string; name: string; hint?: string; rows?: number; value?: string; required?: boolean; onChange?: (v: string) => void }) {
  const id = useId(); return <p data-part="field"><label htmlFor={id}>{label}</label><textarea id={id} name={name} rows={rows} defaultValue={value} required={required} onChange={e => onChange?.(e.target.value)} aria-describedby={hint ? `${id}-h` : undefined} />{hint && <small id={`${id}-h`}>{hint}</small>}</p>;
}
export const Check = ({ name, value = "on", on, children, onChange }: { name: string; value?: string; on?: boolean; children: ReactNode; onChange?: (v: boolean) => void }) => <label className="check"><input type="checkbox" name={name} value={value} defaultChecked={on} onChange={e => onChange?.(e.target.checked)} /> <span>{children}</span></label>;

const GROUPS = rules.groups.map(g => ({ ...g, all: ALLERGENS.filter(a => a.key.startsWith(`${g.id}:`)) }));
/** Ticks for the nine, kinds of nut, fish and shellfish by name, and room for the plant's own. */
export function Allergens({ value, onChange }: { value: string[]; onChange: (v: string[]) => void }) {
  const has = new Set(value), flip = (k: string) => onChange(has.has(k) ? value.filter(x => x !== k) : [...value, k]), [more, setMore] = useState(""), [kind, setKind] = useState("own"), [bad, setBad] = useState(""), id = useId();
  const extra = value.filter(k => !ALLERGENS.some(a => a.key === k)), add = () => { try { const k = ownKey(more, kind); if (!has.has(k)) onChange([...value, k]); setMore(""); setBad(""); } catch (e) { setBad((e as Error).message); } };
  const box = (k: string) => <label key={k} className="pick"><input type="checkbox" checked={has.has(k)} onChange={() => flip(k)} /> <span>{nameOf(k)}</span></label>;
  return (
    <fieldset className="allergens"><legend>Contains</legend>
      <div className="picks">{ALLERGENS.filter(a => !a.group).map(a => box(a.key))}</div>
      {GROUPS.map(g => { const n = g.all.filter(a => has.has(a.key)).length; return <details key={g.id} open={n > 0 || undefined}><summary>{g.name}{n ? `, ${n} chosen` : ""}</summary><div className="picks">{g.all.map(a => box(a.key))}</div></details>; })}
      {extra.length > 0 && <div className="picks">{extra.map(box)}</div>}
      <div className="inline"><p data-part="field"><label htmlFor={id}>Something else</label><input id={id} value={more} maxLength={40} onChange={e => setMore(e.target.value)} onKeyDown={e => { if (e.key === "Enter") { e.preventDefault(); add(); } }} /></p><p data-part="field"><label htmlFor={`${id}k`}>It is</label><select id={`${id}k`} value={kind} onChange={e => setKind(e.target.value)}><option value="own">another allergen we track</option><option value="fish">a kind of fish</option><option value="shellfish">a kind of shellfish</option></select></p><button type="button" className="plain" onClick={add}>Add it</button></div>
      <p role="alert" data-part="error">{bad}</p>
    </fieldset>
  );
}
/** What the reader found in an ingredient list, with the words it found it in. */
export function useReader(set: (keys: string[]) => void) {
  const [got, setGot] = useState<Reading | null>(null), [say, setSay] = useState("");
  const read = async (text: string) => { setSay(""); if (!text.trim()) { setSay("Paste the ingredients first."); return; } try { const r = await send<Reading & Record<string, unknown>>("/api/read", { text }); setGot(r); set(r.sure.map(s => s.key)); } catch (e) { setSay((e as Error).message); } };
  const view = <div role="status" className="found">{say}{got && <>
    <p>{got.sure.length ? <>Found {got.sure.map((s, i) => <span key={s.key}>{i > 0 && ", "}<b>{nameOf(s.key)}</b> ({s.word})</span>)}.</> : "No allergen found by name."}</p>
    {got.ask.length > 0 && <><p>Check these with the supplier&apos;s sheet, and tick them above if they apply:</p><ul>{got.ask.map(a => <li key={a.group + a.word}><b>{a.word}</b>: {a.question}</li>)}</ul></>}
    {got.may && <p>The label also says &quot;{got.may}&quot;. That is about shared equipment, not the recipe, so we left it out.</p>}
    <p>This is a suggestion. Read the ingredients yourself before you confirm.</p></>}</div>;
  return { read, view };
}
/** Paste a list, look at what was understood, then add it. */
export function PasteList({ path, columns, example, look }: { path: string; columns: ReactNode; example: string; look: (row: any) => ReactNode }) {
  const [text, setText] = useState(""), [got, setGot] = useState<{ rows: any[]; problems: string[] } | null>(null), [say, setSay] = useState(""), [busy, setBusy] = useState(false), id = useId();
  const run = async (save: boolean) => { setBusy(true); setSay(""); try { const r = await send<any>(path, { text, save }); if (save) window.location.reload(); else setGot(r); } catch (e) { setSay((e as Error).message); setGot(null); } setBusy(false); };
  return (
    <div className="paste">
      <p>{columns}</p>
      <p data-part="field"><label htmlFor={id}>Paste from your spreadsheet, headings included</label><textarea id={id} rows={6} value={text} placeholder={example} onChange={e => { setText(e.target.value); setGot(null); }} /></p>
      <p data-part="field"><label htmlFor={`${id}f`}>Or choose a CSV file</label><input id={`${id}f`} type="file" accept=".csv,.txt,.tsv,text/csv,text/plain" onChange={async e => { const f = e.target.files?.[0]; if (!f) return; if (f.size > 1_500_000) { setSay("That file is too large. Split the list."); return; } setText(await f.text()); setGot(null); }} /></p>
      <p role="alert" data-part="error">{say}</p>
      {got && <div role="status"><p><b>{got.rows.length} {got.rows.length === 1 ? "row" : "rows"} understood{got.problems.length ? `, ${got.problems.length} not` : ""}.</b></p>{got.problems.length > 0 && <ul className="bad">{got.problems.slice(0, 20).map(p => <li key={p}>{p}</li>)}{got.problems.length > 20 && <li>and {got.problems.length - 20} more</li>}</ul>}{got.rows.length > 0 && <ul className="seen">{got.rows.slice(0, 12).map((r, i) => <li key={i}>{look(r)}</li>)}{got.rows.length > 12 && <li>and {got.rows.length - 12} more</li>}</ul>}</div>}
      <p className="acts">{got?.rows.length ? <button type="button" disabled={busy} onClick={() => run(true)}>{`Add ${got.rows.length} ${got.rows.length === 1 ? "row" : "rows"}`}</button> : <button type="button" disabled={busy || !text.trim()} onClick={() => run(false)}>Look at the list</button>}</p>
    </div>
  );
}
