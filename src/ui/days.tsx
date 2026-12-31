/** The picture of a plan: one row for each day and line, hours from left to right. */
import { listNames } from "@/engine/allergens";
import { at, stamp } from "@/engine/plan";
import { day, span, time } from "@/product/clock";
import { Tags } from "./tags";

export type Block = { id: string; line: string; kind: "run" | "full" | "quick" | "setup" | "wash"; parts: [number, number][]; name: string; allergens: string[]; leaving: string[]; late?: number; state?: string };
const WORD = { run: "Run", full: "Full clean", quick: "Quick clean", setup: "Set-up", wash: "Sanitation" };
const D = 1440;
export function Days({ blocks, lines, now, label }: { blocks: Block[]; lines: { id: string; name: string }[]; now?: number; label: string }) {
  if (!blocks.length) return null;
  const parts = blocks.flatMap(b => b.parts), first = Math.floor(Math.min(...parts.map(p => p[0])) / D), last = Math.floor((Math.max(...parts.map(p => p[1])) - 1) / D);
  let from = 24, to = 0; for (const [a, b] of parts) for (let d = Math.floor(a / D); d * D < b; d++) { from = Math.min(from, Math.floor(Math.max(0, a - d * D) / 60)); to = Math.max(to, Math.ceil(Math.min(D, b - d * D) / 60)); }
  const x = (min: number) => ((min / 60 - from) / (to - from)) * 100, hours = Array.from({ length: Math.floor((to - from) / 2) + 1 }, (_, i) => from + i * 2).filter(h => h < to), days = Array.from({ length: Math.min(last - first + 1, 40) }, (_, i) => first + i).filter(d => parts.some(([a, b]) => a < (d + 1) * D && b > d * D));
  return (
    <div className="days" role="group" aria-label={label} tabIndex={0}>
      <div className="in" style={{ ["--n" as string]: to - from }}>
        <div className="hours" aria-hidden="true">{hours.map(h => <span key={h} style={{ left: `${x(h * 60)}%` }}>{h % 12 || 12} {h % 24 < 12 ? "am" : "pm"}</span>)}</div>
        {days.map(d => <section key={d} aria-label={day(stamp(d * D))}><h3>{day(stamp(d * D))}</h3><div>{lines.filter(l => blocks.some(b => b.line === l.id && b.parts.some(([a, e]) => a < (d + 1) * D && e > d * D))).map(l => {
          const here = blocks.filter(b => b.line === l.id).flatMap(b => b.parts.map(([a, e], i) => ({ b, i, a: Math.max(a, d * D) - d * D, e: Math.min(e, (d + 1) * D) - d * D }))).filter(p => p.e > p.a);
          return <div className="row" key={l.id}><span className="who">{l.name}</span><ol>{here.map(({ b, i, a, e }) => {
            const said = `${b.kind === "run" ? b.name : `${WORD[b.kind]}${b.leaving.length ? `, take off ${listNames(b.leaving)}` : ""}`}, ${time(stamp(d * D + a))} to ${time(stamp(d * D + e))}${b.late ? `, finishes ${span(b.late)} late` : ""}${b.state === "done" ? ", done" : b.state === "going" ? ", going now" : ""}`, w = x(e) - x(a);
            return <li key={b.id + i + d} data-kind={b.kind} data-late={b.late ? "" : undefined} data-state={b.state} style={{ left: `${x(a)}%`, width: `${w}%` }} title={said}><span className="sr">{said}</span>{b.kind === "run" && <span aria-hidden="true"><em>{b.name}</em>{w > 9 && <Tags keys={b.allergens} none="" />}</span>}{(b.kind === "full" || b.kind === "wash") && w > 8 && <span aria-hidden="true"><em>{WORD[b.kind]}</em></span>}</li>;
          })}{now !== undefined && now >= d * D && now < (d + 1) * D && now / 60 - d * 24 >= from && now / 60 - d * 24 <= to && <li className="now" style={{ left: `${x(now - d * D)}%` }}><span className="sr">Now</span></li>}</ol></div>;
        })}</div></section>)}
      </div>
    </div>
  );
}
/** One thin strip for a whole plan, to see at a glance how much of it is cleaning. */
export function Strip({ blocks, lines, end, from, label }: { blocks: Block[]; lines: string[]; from: number; end: number; label: string }) {
  return <div className="strip" role="img" aria-label={label}>{lines.map(l => <div key={l}>{blocks.filter(b => b.line === l).flatMap(b => b.parts.map(([a, e], i) => <i key={b.id + i} data-kind={b.kind} data-late={b.late ? "" : undefined} style={{ left: `${((a - from) / (end - from)) * 100}%`, width: `${((e - a) / (end - from)) * 100}%` }} />))}</div>)}</div>;
}
export const Key = () => <p className="key"><span data-kind="run">Run</span><span data-kind="full">Full clean</span><span data-kind="quick">Quick clean or set-up</span><span data-kind="wash">Sanitation</span><span data-late="">Finishes late</span></p>;
