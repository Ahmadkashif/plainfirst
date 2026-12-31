"use client";
import { useState } from "react";
import { send } from "./send";
type Run = { id: string; name: string; note: string; can: string[] };
/** Change the running order by hand. The server lays it out again by the same cleaning rule. */
export function Reorder({ plan, lines, first }: { plan: string; lines: { id: string; name: string }[]; first: Run[][] }) {
  const [rows, setRows] = useState(first), [say, setSay] = useState(""), [busy, setBusy] = useState(false), [told, setTold] = useState(""), changed = JSON.stringify(rows.map(r => r.map(x => x.id))) !== JSON.stringify(first.map(r => r.map(x => x.id)));
  const move = (l: number, i: number, tl: number, ti: number) => { const next = rows.map(r => [...r]), [x] = next[l].splice(i, 1); next[tl].splice(Math.max(0, Math.min(ti, next[tl].length)), 0, x); setRows(next); setTold(`${x.name} is now number ${next[tl].indexOf(x) + 1} on ${lines[tl].name}.`); };
  const save = async () => { setBusy(true); setSay(""); try { await send(`/api/plans/${plan}`, { do: "order", lines: rows.map(r => r.map(x => x.id)) }, "PATCH"); window.location.reload(); } catch (e) { setSay((e as Error).message); setBusy(false); } };
  return (
    <div className="reorder">
      <div>{lines.map((l, li) => <section key={l.id} aria-labelledby={`r${l.id}`}><h3 id={`r${l.id}`}>{l.name}</h3>{!rows[li].length && <p className="hint">Nothing here.</p>}<ol>{rows[li].map((x, i) => <li key={x.id}><span><b>{x.name}</b><small>{x.note}</small></span><span className="moves"><button type="button" className="plain" disabled={!i} aria-label={`Move ${x.name} earlier`} onClick={() => move(li, i, li, i - 1)}><Arrow up /></button><button type="button" className="plain" disabled={i === rows[li].length - 1} aria-label={`Move ${x.name} later`} onClick={() => move(li, i, li, i + 1)}><Arrow /></button>{lines.map((o, oi) => oi !== li && x.can.includes(o.id) && <button key={o.id} type="button" className="plain" aria-label={`Move ${x.name} to ${o.name}`} onClick={() => move(li, i, oi, i)}>To {o.name.split(",")[0]}</button>)}</span></li>)}</ol></section>)}</div>
      <p role="status" className="sr">{told}</p><p role="alert" data-part="error">{say}</p>
      <p className="acts"><button type="button" disabled={!changed || busy} onClick={save}>Work out my order</button><button type="button" className="plain" disabled={!changed || busy} onClick={() => { setRows(first); setTold("Back to the saved order."); }}>Put it back</button></p>
    </div>
  );
}
const Arrow = ({ up }: { up?: boolean }) => <svg width="16" height="16" viewBox="0 0 16 16" aria-hidden="true"><path d={up ? "M8 13V3M3.5 7.5 8 3l4.5 4.5" : "M8 3v10M3.5 8.5 8 13l4.5-4.5"} fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" /></svg>;
