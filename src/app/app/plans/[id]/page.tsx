import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Do } from "@/client/account-forms";
import { Reorder } from "@/client/reorder";
import { listNames, nameOf } from "@/engine/allergens";
import { at, type Plan, stamp } from "@/engine/plan";
import { planBlocks } from "@/product/blocks";
import { day, dayTime, local, span } from "@/product/clock";
import { chosenPlan, type Snapshot, stale } from "@/product/planner";
import { plantOf, type PlanRow } from "@/product/store";
import { amount } from "@/product/view";
import { pageWorkspace } from "@/server/page";
import { Days, Key, Strip } from "@/ui/days";

export const metadata: Metadata = { title: "Plan" };
export default async function Page({ params }: PageProps<"/app/plans/[id]">) {
  const ws = await pageWorkspace(), p = ws.data.find<PlanRow>("plan", (await params).id); if (!p) notFound();
  const input = JSON.parse(p.input) as Snapshot, ours = JSON.parse(p.suggested) as Plan, due = JSON.parse(p.by_due) as Plan, ladder = JSON.parse(p.by_ladder) as Plan, own = p.own ? (JSON.parse(p.own) as Plan) : null, now = chosenPlan(p), t = now.totals, zone = plantOf(ws.data).timezone, name = new Map(input.products.map(x => [x.id, x])), order = new Map(input.orders.map(o => [o.id, o]));
  const all: [string, string, Plan, string][] = [["suggested", "Plainfirst", ours, "Late orders first, then the least cleaning"], ...(own ? [["own", "Your order", own, "The runs as you put them"] as [string, string, Plan, string]] : []), ["due", "By due date", due, "What is due first runs first"], ["ladder", "Plain to complex, day by day", ladder, "The usual whiteboard rule"]];
  const from = at(input.start), end = Math.max(...all.map(a => a[2].totals.end)), draft = p.status === "draft", why = draft ? stale(ws, p) : null, late = now.lines.flatMap(l => l.items.flatMap(i => (i.kind === "run" && i.late ? [i] : []))), saved = due.totals.fullMinutes - t.fullMinutes;
  const cleans = now.lines.flatMap(l => l.items.flatMap(i => (i.kind === "full" ? [{ ...i, line: input.lines.find(x => x.id === l.line)!.name }] : [])));
  const plural = (n: number, one: string) => `${n} ${one}${n === 1 ? "" : "s"}`;
  return (
    <>
      <div className="top"><h1>Plan {p.number}</h1><p>From {dayTime(input.start)}. {p.status === "issued" ? `On the floor since ${dayTime(local(p.issued_at!, zone))}, issued by ${p.issued_by}.` : p.status === "replaced" ? "A newer plan has replaced this one." : `Made by ${p.made_by}, not issued yet.`}</p></div>
      <p className="verdict"><strong>{plural(t.full, "full clean")}</strong> and <strong>{t.late ? plural(t.late, "late order") : "no late orders"}</strong> for {plural(input.orders.length, "order")}. {saved > 0 ? `By due date it would be ${plural(due.totals.full, "full clean")} and ${due.totals.late ? plural(due.totals.late, "late order") : "none late"}: ${span(saved)} more standing still for full cleans.` : ""}</p>
      {why && <p className="warn" role="alert">{why} This plan can&apos;t be issued any more. <Link href="/app#again">Plan again from now</Link></p>}
      <div className="acts big">{draft && !why && <Do path={`/api/plans/${p.id}`} method="PATCH" body={{ do: "issue" }} then="/app">Issue to the floor</Do>}<a className="button plain" href={`/api/plans/${p.id}/file?what=pdf`} download>Running order, PDF</a><a className="button plain" href={`/api/plans/${p.id}/file?what=csv`} download>Table, CSV</a>{draft && <Do path={`/api/plans/${p.id}`} method="DELETE" confirm={`Delete plan ${p.number}?`} then="/app">Delete</Do>}</div>

      <section aria-labelledby="cmp"><h2 id="cmp">The same orders, {all.length} ways</h2><Key />
        <ul className="ways">{all.map(([id, title, plan, how]) => { const T = plan.totals, on = (id === "own" ? p.chosen === "own" : id === "suggested" && p.chosen === "suggested"); return <li key={id} data-on={on || undefined}><div><h3>{title}{on && <small> in use</small>}</h3><p>{how}</p></div><Strip blocks={planBlocks(input, plan)} lines={input.lines.map(l => l.id)} from={from} end={end} label={`${title}: ${plural(T.full, "full clean")}, ${T.late} late`} /><dl><div><dt>Full cleans</dt><dd>{T.full}</dd></div><div><dt>All cleaning and set-up</dt><dd>{span(T.minutes)}</dd></div><div data-bad={T.late > 0 || undefined}><dt>Late</dt><dd>{T.late}</dd></div><div><dt>Done</dt><dd>{day(stamp(T.end))}</dd></div></dl>{draft && !on && (id === "own" || id === "suggested") && <Do path={`/api/plans/${p.id}`} method="PATCH" body={{ do: "choose", which: id }}>{id === "own" ? "Use your order" : "Use the Plainfirst order"}</Do>}</li>; })}</ul>
      </section>

      <section aria-labelledby="days"><h2 id="days">Day by day</h2><Days blocks={planBlocks(input, now)} lines={input.lines} label={`Plan ${p.number} by day`} /></section>

      <div className="pair">
        <section aria-labelledby="why"><h2 id="why">Why each full clean is there</h2>{cleans.length ? <ol className="why">{cleans.map((c, i) => <li key={i}><b>{dayTime(stamp(c.start))}, {c.line}</b><span>{c.leaving.length ? `${name.get(c.from!)!.name} has ${c.leaving.map(nameOf).join(", ").toLowerCase()}. ${name.get(c.to)!.name} doesn't.` : c.why === "unknown" ? `Nobody has said what was on the line before ${name.get(c.to)!.name}.` : `Your own rule asks for it before ${name.get(c.to)!.name}.`}</span></li>)}</ol> : <p>This plan needs no full clean at all.</p>}</section>
        <section aria-labelledby="late"><h2 id="late">Late orders</h2>{late.length ? <ul className="why">{late.map(i => <li key={i.order}><b>{input.names[i.order].number || name.get(i.product)!.name}{input.names[i.order].customer && `, ${input.names[i.order].customer}`}</b><span>{name.get(i.product)!.name}, due {order.get(i.order)!.due.length > 10 ? dayTime(order.get(i.order)!.due) : day(order.get(i.order)!.due)}, done {dayTime(stamp(i.end))}: {span(i.late)} late.</span></li>)}</ul> : <p>Every order is done by its due date.</p>}</section>
      </div>

      {draft && !why && <details className="change"><summary>Change the running order by hand</summary><p>Move runs, then let us work out the times and cleans again. A full clean can&apos;t be left out: it comes from the allergens.</p><Reorder key={p.chosen + (p.own?.length ?? 0) + JSON.stringify(now.order.lines).length + now.totals.end} plan={p.id} lines={input.lines.map(l => ({ id: l.id, name: l.name }))} first={now.order.lines.map(l => l.map(id => { const o = order.get(id)!, x = name.get(o.product)!; return { id, name: x.name, note: `${input.names[id].number ? `${input.names[id].number}, ` : ""}${amount(o.qty)}, due ${day(o.due)}${x.allergens.length ? `, has ${listNames(x.allergens).toLowerCase()}` : ", no allergens"}`, can: input.lines.filter(y => (x.speed[y.id] ?? 0) > 0).map(y => y.id) }; }))} /></details>}
    </>
  );
}
