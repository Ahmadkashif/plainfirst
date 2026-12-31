"use client";
/** The belt on the home page. Every number and every wash station comes from the engine that plans real weeks. */
import { type CSSProperties, useEffect, useMemo, useRef, useState } from "react";
import { listNames } from "@/engine/allergens";
import { byDueDate, type Input, layOrder, suggest } from "@/engine/plan";
import { Tags } from "@/ui/tags";

type T = { id: string; name: string; has: string[]; due: string; cup: string; band: string; bits?: string };
/** Three of these are the frozen desserts of FDA's own example. Amounts and due dates are made up. */
const TUBS: T[] = [
  { id: "almond", name: "Custard with almonds", has: ["milk", "egg", "nut:almond"], due: "2027-01-05", cup: "#f3dba0", band: "#7a2f3b", bits: "#8c5a2b" },
  { id: "sorbet", name: "Raspberry sorbet", has: [], due: "2027-01-05", cup: "#e0567c", band: "#ffffff" },
  { id: "peanut", name: "Peanut butter swirl", has: ["milk", "peanut"], due: "2027-01-06", cup: "#d9a45b", band: "#5c3410", bits: "#5c3410" },
  { id: "vanilla", name: "Vanilla ice cream", has: ["milk"], due: "2027-01-06", cup: "#fbf3da", band: "#1557ae" },
  { id: "lemon", name: "Lemon sorbet", has: [], due: "2027-01-07", cup: "#f7e04b", band: "#ffffff" },
  { id: "custard", name: "Frozen custard", has: ["milk", "egg"], due: "2027-01-07", cup: "#f6d77a", band: "#0d3a78" },
];
const input: Input = { start: "2027-01-04T06:00", lines: [{ id: "l", name: "Line 1", hours: [null, [360, 1320], [360, 1320], [360, 1320], [360, 1320], [360, 1320], null], washes: Array(7).fill(false), washMinutes: 0, fullClean: 150, quickClean: 20, setupChange: 0, overnight: true, now: "clean" }], products: TUBS.map(t => ({ id: t.id, name: t.name, allergens: t.has, speed: { l: 1000 } })), orders: TUBS.map(t => ({ id: t.id, product: t.id, qty: 5000, due: t.due })) };
const by = new Map(TUBS.map(t => [t.id, t])), START = byDueDate(input).order.lines[0];
const hm = (m: number) => `${Math.floor(m / 60)} h${m % 60 ? ` ${m % 60} min` : ""}`;

export function Belt() {
  const [order, setOrder] = useState(START), [on, setOn] = useState<string | null>(null), [drag, setDrag] = useState(false), [ours, setOurs] = useState(false), [told, setTold] = useState(""), list = useRef<HTMLOListElement>(null);
  const plan = useMemo(() => layOrder(input, { lines: [order] }), [order]), items = plan.lines[0].items, T = plan.totals, before = new Map<string, { full: boolean; leaving: string[] }>(), late = new Set(items.flatMap(i => (i.kind === "run" && i.late ? [i.order] : [])));
  for (const i of items) if (i.kind === "full" || i.kind === "quick") before.set(i.to, { full: i.kind === "full", leaving: i.kind === "full" ? i.leaving : [] });
  const put = (id: string, to: number) => { const next = order.filter(x => x !== id); next.splice(Math.max(0, Math.min(to, next.length)), 0, id); if (next.join() === order.join()) return; setOrder(next); setOurs(false); const t = layOrder(input, { lines: [next] }).totals; setTold(`${by.get(id)!.name} is number ${next.indexOf(id) + 1}. ${t.full} full cleans, ${t.late} late.`); };
  const step = (id: string, d: number) => put(id, order.indexOf(id) + d);
  const over = (x: number, y: number) => { const els = [...list.current!.querySelectorAll<HTMLElement>("[data-tub]")]; let best = 0, far = Infinity; els.forEach((e, i) => { const r = e.getBoundingClientRect(), d = Math.hypot(x - r.left - r.width / 2, (y - r.top - r.height / 2) * 1.5); if (d < far) { far = d; best = i; } }); return best; };
  // The page follows the mouse, not the tub: a tub that changes place loses its own hold on the pointer.
  const follow = useRef((_: PointerEvent) => {}); useEffect(() => { follow.current = e => { if (on) put(on, over(e.clientX, e.clientY)); }; });
  useEffect(() => { if (!drag) return; const move = (e: PointerEvent) => follow.current(e), end = () => setDrag(false); addEventListener("pointermove", move); addEventListener("pointerup", end); addEventListener("pointercancel", end); return () => { removeEventListener("pointermove", move); removeEventListener("pointerup", end); removeEventListener("pointercancel", end); }; }, [drag]);
  const solve = () => { const p = suggest(input, { moves: 30_000, seed: 1 }); setOrder(p.order.lines[0]); setOn(null); setOurs(true); setTold(`Plainfirst order: ${p.totals.full} full cleans, ${p.totals.late} late.`); };
  return (
    <div className="plant">
      <div className="board" aria-live="off"><p>Full cleans<b data-hot={T.full > 1 || undefined}>{T.full}</b></p><p>Line stopped<b>{hm(T.minutes)}</b></p><p>Late<b data-hot={T.late > 0 || undefined}>{T.late}</b></p></div>
      <ol ref={list} className="belt" aria-label="Running order. Choose a tub and use the arrow keys to move it.">
        {order.map((id, i) => { const t = by.get(id)!, b = before.get(id); return (
          <li key={id} data-wash={b?.full || undefined}>
            {b?.full && <div className="arch"><Arch /><span>{b.leaving.length ? `Wash off ${listNames(b.leaving).toLowerCase()}` : "Wash"}</span></div>}
            <button type="button" data-tub={id} aria-pressed={on === id} data-drag={(drag && on === id) || undefined}
              onPointerDown={e => { setOn(id); if (e.pointerType === "mouse" && e.button === 0) setDrag(true); }}
              onClick={() => setOn(id)} onFocus={() => setOn(id)} onKeyDown={e => { const d = { ArrowLeft: -1, ArrowRight: 1 }[e.key]; if (d) { e.preventDefault(); step(id, d); } }}>
              <Tub t={t} /><span className="name">{t.name}</span><span className="sr">, {t.has.length ? `contains ${listNames(t.has).toLowerCase()}` : "no allergens"}, </span><span aria-hidden="true" className="wraptags"><Tags keys={t.has} none="None" /></span><span className="tag-due" data-late={late.has(id) || undefined}>{late.has(id) ? "Late, due " : "Due "}{DAY[t.due].slice(0, 3)}</span>
            </button>
          </li>); })}
      </ol>
      <div className="control">
        <button type="button" className="go" onClick={solve} disabled={ours}>{ours ? "This is the Plainfirst order" : "Let Plainfirst order it"}</button>
        <p>{on ? <><b>{by.get(on)!.name}</b><button type="button" className="plain" disabled={order[0] === on} onClick={() => step(on, -1)}>Earlier</button><button type="button" className="plain" disabled={order.at(-1) === on} onClick={() => step(on, 1)}>Later</button></> : <span>Or pick a tub and move it yourself.</span>}</p>
        <p className="sr" role="status">{told}</p>
      </div>
    </div>
  );
}
const DAY: Record<string, string> = { "2027-01-05": "Tuesday", "2027-01-06": "Wednesday", "2027-01-07": "Thursday" };
const Tub = ({ t }: { t: T }) => (
  <svg className="tub" viewBox="0 0 80 92" aria-hidden="true" style={{ "--cup": t.cup } as CSSProperties}>
    <path d="M9 20h62l-6 68a4 4 0 0 1-4 4H19a4 4 0 0 1-4-4z" fill={t.cup} /><path d="M58 20h13l-6 68a4 4 0 0 1-4 4h-8z" fill="#0f2440" opacity=".1" />
    <path d="M12.200 52h55.600l-2.300 24H14.500z" fill={t.band} /><path d="M10.700 40q8 9 14.600 0t14.600 0 14.600 0 14.600 0l-1 12H12.200z" fill={t.band} />
    {t.bits && <g fill={t.bits}><ellipse cx="22" cy="31" rx="4" ry="2.500" transform="rotate(-20 22 31)" /><ellipse cx="42" cy="29" rx="4" ry="2.500" transform="rotate(25 42 29)" /><ellipse cx="58" cy="32" rx="4" ry="2.500" transform="rotate(-35 58 32)" /></g>}
    <rect x="4" y="8" width="72" height="13" rx="3" fill="#fff" stroke="#0f2440" strokeWidth="1.500" /><rect x="9" y="3" width="62" height="7" rx="3" fill="#fff" stroke="#0f2440" strokeWidth="1.500" />
  </svg>
);
const Arch = () => (
  <svg viewBox="0 0 76 200" aria-hidden="true" preserveAspectRatio="none"><path d="M6 200V34Q6 8 32 8h12q26 0 26 26v166H58V40q0-20-14-20H32q-14 0-14 20v160z" fill="#ffcb2e" stroke="#8a6900" strokeWidth="1.500" /><g stroke="#4d8fd6" strokeWidth="2.500" strokeLinecap="round" strokeDasharray="5 8" className="spray"><path d="M28 34 22 176M38 34v142M48 34l6 142" /></g><g fill="#0f2440"><rect x="24" y="22" width="8" height="10" rx="2" /><rect x="34" y="22" width="8" height="10" rx="2" /><rect x="44" y="22" width="8" height="10" rx="2" /></g></svg>
);
