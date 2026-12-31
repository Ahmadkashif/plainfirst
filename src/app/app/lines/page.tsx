import type { Metadata } from "next";
import Link from "next/link";
import { span, time } from "@/product/clock";
import { all, linesOf, plantOf, type ProductRow, tasksOn } from "@/product/store";
import { onLine } from "@/product/view";
import { pageWorkspace } from "@/server/page";
export const metadata: Metadata = { title: "Lines" };
const DAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"], at = (m: number) => time(`2000-01-01T${String(Math.floor(m / 60) % 24).padStart(2, "0")}:${String(m % 60).padStart(2, "0")}`);
export default async function Page() {
  const ws = await pageWorkspace(), zone = plantOf(ws.data).timezone, lines = linesOf(ws.data), names = new Map(ws.data.list<ProductRow>("product", all).map(p => [p.id, p.name]));
  return <><div className="top"><h1>Lines</h1><p><Link className="button" href="/app/lines/new">Add a line</Link></p></div>{!lines.length && <p className="empty">No lines yet. A line is anything that runs one product at a time: a packing line, a mixer, a fryer.</p>}<ul className="line-list">{lines.map(l => { const h = JSON.parse(l.hours) as ([number, number] | null)[], w = JSON.parse(l.washes) as boolean[]; return <li key={l.id}><h2><Link href={`/app/lines/${l.id}`}>{l.name}</Link></h2><p>{onLine(l, names.get(l.now_product ?? ""), tasksOn(ws.id, l.id).find(t => t.status === "going"), zone)}</p><dl><div><dt>Full clean</dt><dd>{span(l.full_clean)}</dd></div><div><dt>Quick clean</dt><dd>{span(l.quick_clean)}</dd></div><div><dt>Set-up</dt><dd>{span(l.setup_change)}</dd></div></dl><ol className="week-row">{[1, 2, 3, 4, 5, 6, 0].map(d => <li key={d} data-off={!h[d] || undefined}><b>{DAYS[d]}</b><span>{h[d] ? `${at(h[d]![0])} to ${at(h[d]![1])}` : "Closed"}</span>{w[d] && <em>Sanitation after</em>}</li>)}</ol></li>; })}</ul></>;
}
