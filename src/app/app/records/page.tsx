import type { Metadata } from "next";
import Link from "next/link";
import { rules } from "@/engine/allergens";
import { at, stamp } from "@/engine/plan";
import { day, dayTime, local, utc, workingDaysAfter } from "@/product/clock";
import { words } from "@/product/floor";
import { records } from "@/product/paper";
import { plantOf, says } from "@/product/store";
import { pageWorkspace } from "@/server/page";
export const metadata: Metadata = { title: "Cleaning log" };
export default async function Page({ searchParams }: PageProps<"/app/records">) {
  const ws = await pageWorkspace(), q = await searchParams, zone = plantOf(ws.data).timezone, today = local(new Date(), zone).slice(0, 10), ok = (v: unknown, d: string) => { try { if (typeof v === "string" && v.length === 10) { at(v); return v; } } catch { /* not a date */ } return d; };
  const from = ok(q.from, stamp(at(today) - 27 * 1440).slice(0, 10)), to = ok(q.to, today), small = q.small === "on", every = records(ws.id, { from: utc(`${from}T00:00`, zone), to: utc(`${stamp(at(to) + 1440).slice(0, 10)}T00:00`, zone) }), rows = every.filter(r => small || r.kind === "full" || r.kind === "wash");
  return (
    <>
      <h1>Cleaning log</h1>
      <form className="row-form" method="get"><p data-part="field"><label htmlFor="from">From</label><input id="from" name="from" type="date" defaultValue={from} /></p><p data-part="field"><label htmlFor="to">To</label><input id="to" name="to" type="date" defaultValue={to} /></p><label className="check"><input type="checkbox" name="small" defaultChecked={small} /> <span>Quick cleans too</span></label><button type="submit" className="plain">Show</button></form>
      {rows.length ? <><p className="acts"><a className="button" href={`/api/records?what=pdf&from=${from}&to=${to}`} download>These days, PDF</a><a className="button plain" href={`/api/records?what=csv&from=${from}&to=${to}`} download>Table, CSV</a></p>
        <ul className="log">{rows.map(r => { const due = r.finished_at && workingDaysAfter(local(r.finished_at, zone), 7), big = r.kind === "full" || r.kind === "wash"; return <li key={r.id} data-kind={r.kind}><div><h2><Link href={`/app/records/${r.id}`}>{words[r.kind]}, {r.line_name}</Link></h2><p>{dayTime(local(r.started_at!, zone))}, by {r.finished_by ?? r.started_by}</p></div><p>{big ? <>Off: {says(JSON.parse(r.leaving)).toLowerCase()}</> : `Before ${r.product_name}`}{r.tries.length > 1 && <b>{r.tries.length} tries</b>}</p><p className="sig" data-s={r.reviewed_at ? "ok" : r.status === "done" || r.status === "skipped" ? "wait" : "bad"}>{r.reviewed_at ? `Signed by ${r.reviewed_by}` : r.status === "going" ? "Going now" : r.status === "failed" ? "Did not pass, line held" : r.status === "skipped" ? "Not finished, needs a signature" : big ? `Sign by ${day(due!)}${due! < today ? ", overdue" : ""}` : "Done"}</p></li>; })}</ul></> : <p className="empty">No cleans were recorded in these days. They appear here when the crew records them on the <Link href="/app">board</Link>.</p>}
      <p className="soft">In the US, corrective action and monitoring records are reviewed within 7 working days (21 CFR 117.165) and kept for at least 2 years (21 CFR 117.315). What a record has to show is in <a href={rules.sources.records.url}>21 CFR 117.305</a>. We counted Monday to Friday, without holidays.</p>
    </>
  );
}
