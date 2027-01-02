import type { Metadata } from "next";
import Link from "next/link";
import { Do } from "@/client/account-forms";
import { PlanForm, StepNow, Undo } from "@/client/floor";
import { Fresh } from "@/client/nav";
import { at } from "@/engine/plan";
import { listNames } from "@/engine/allergens";
import { checked } from "@/product/open";
import { taskBlocks } from "@/product/blocks";
import { day, dayTime, local, span, time } from "@/product/clock";
import { words } from "@/product/floor";
import { chosenPlan, stale, type Snapshot } from "@/product/planner";
import { latest, linesOf, type OrderRow, plantOf, type ProductRow, productsOf, tasksOn, all, type TryRow } from "@/product/store";
import { amount, nextStart, onLine, ordersOf } from "@/product/view";
import { pageWorkspace } from "@/server/page";
import { Days, Key } from "@/ui/days";
import { Tags } from "@/ui/tags";

export const metadata: Metadata = { title: "Board" };
export default async function Page() {
  const ws = await pageWorkspace(), plant = plantOf(ws.data), zone = plant.timezone, here = local(new Date(), zone), now = at(here), lines = linesOf(ws.data), products = productsOf(ws.data), open = ws.data.list<OrderRow>("customer_order", { where: { status: "open" }, ...all });
  const plan = latest(ws.data, "issued"), draft = latest(ws.data, "draft"), waiting = products.filter(p => !checked(p)).length, steps: [string, string, boolean, string][] = [["Add your lines", "/app/lines/new", lines.length > 0, "Hours, how long a full clean takes, and the cleaning steps."], ["Add your products", "/app/products", products.length > 0, "Paste a list. We suggest the allergens from the ingredients."], ["Check the allergens", "/app/products", products.length > 0 && !waiting, "A person confirms each product before it can be planned."], ["Add this week's orders", "/app/orders", open.length > 0 || !!plan, "Product, quantity and due date."]], todo = steps.filter(s => !s[2]);
  if (!plan && (todo.length || !draft)) return (
    <>
      <h1>{todo.length ? "Set up your plant" : "Ready to make your first plan"}</h1>
      <ol className="setup">{steps.map(([t, to, done, why], i) => <li key={t} data-done={done || undefined}><span aria-hidden="true">{done ? "✓" : i + 1}</span><div><h2>{done ? <>{t}<span className="sr"> (done)</span></> : <Link href={to}>{t}</Link>}</h2><p>{why}</p></div></li>)}<li><span aria-hidden="true">5</span><div><h2>Make the plan</h2>{todo.length ? <p>We put the runs in the order that keeps the due dates with the least cleaning.</p> : <PlanForm start={nextStart(zone)} />}</div></li></ol>
      {todo.length === 4 && !ws.sample && <p>Want to see it filled in first? Sign out and choose &quot;Open the sample plant&quot; on the home page.</p>}
    </>
  );
  const on = lines.map(l => ({ l, tasks: tasksOn(ws.id, l.id) })), orders = ordersOf(ws.data), names = new Map(ws.data.list<ProductRow>("product", all).map(p => [p.id, p.name])), input = plan && (JSON.parse(plan.input) as Snapshot), chosen = plan && chosenPlan(plan);
  const blocks = on.flatMap(o => taskBlocks(o.tasks, zone, now, input, chosen)).filter(b => b.parts.at(-1)![1] > now - 14 * 60), sign = (await import("@/product/paper")).records(ws.id, { limit: 200 }).filter(r => !r.reviewed_at && (r.status === "done" || r.status === "skipped") && (r.kind === "full" || r.kind === "wash")).length;
  const why = draft && stale(ws, draft), old = plan && !draft && stalePlan(ws.data, open, on.flatMap(o => o.tasks));
  return (
    <>
      <Fresh seconds={60} />
      <div className="top"><h1>{day(here)}</h1><p>{time(here)} at the plant{plan && <>, on <Link href={`/app/plans/${plan.id}`}>plan {plan.number}</Link></>}</p></div>
      {draft && <p className="next"><span>{why ? `Plan ${draft.number} is out of date. ${why}` : `Plan ${draft.number} is ready to look at. The floor doesn't see it until you issue it.`}</span> <Link className="button" href={`/app/plans/${draft.id}`}>Look at plan {draft.number}</Link></p>}
      {old && <p className="next"><span>{old}</span> <a className="button" href="#again">Plan again</a></p>}
      {sign > 0 && <p className="next quiet"><span>{sign} cleaning {sign === 1 ? "record waits" : "records wait"} for a signature.</span> <Link href="/app/records">Open the cleaning log</Link></p>}
      <div className="lines">{on.map(({ l, tasks }) => {
        const todo = tasks.filter(t => t.status === "planned" || t.status === "going" || t.status === "failed"), next = todo[0], last = [...tasks].reverse().find(t => t.kind === "run" && (t.status === "done" || t.status === "skipped")), late = todo.filter(t => t.late).length;
        const tryRow = next?.status === "failed" ? ws.data.list<TryRow>("clean_try", { where: { task_id: next.id }, order: "number", desc: true, limit: 1 })[0] : undefined;
        return (
          <section key={l.id} className="line" aria-labelledby={`l${l.id}`}>
            <header><h2 id={`l${l.id}`}>{l.name}</h2><p>{onLine(l, names.get(l.now_product ?? ""), tasks.find(t => t.status === "going"), zone)}</p></header>
            {l.floor_note && <div className="floor-note"><p><b>From the line{l.floor_note_at && `, ${dayTime(local(l.floor_note_at, zone))}`}:</b> {l.floor_note}</p><Do path={`/api/lines/${l.id}`} method="PATCH" body={{ floor_note: null }}>Clear</Do></div>}
            {next ? <div className="now-step" data-kind={next.kind}>
              <p className="what">{next.kind === "run" ? next.product_name : words[next.kind]}</p>
              <p>{next.kind === "run" ? <>{amount(next.qty ?? 0)} units{next.parts > 1 && `, part ${next.part} of ${next.parts}`}{orders.get(next.order_id ?? "")?.number && `, ${orders.get(next.order_id!)!.number}`}</> : (JSON.parse(next.leaving) as string[]).length ? <>Take off {listNames(JSON.parse(next.leaving)).toLowerCase()}{next.product_name && `, before ${next.product_name}`}</> : next.product_name && `Before ${next.product_name}`}</p>
              {next.kind === "run" && <Tags keys={JSON.parse(next.allergens)} names />}
              <p className="when">Planned {dayTime(next.planned_start)} to {next.planned_end.slice(0, 10) === next.planned_start.slice(0, 10) ? time(next.planned_end) : dayTime(next.planned_end)}</p>
              <StepNow key={next.id + next.status} t={{ id: next.id, kind: next.kind, status: next.status, name: next.product_name, qty: next.qty, steps: JSON.parse(next.steps), tests: JSON.parse(l.tests), last: tryRow?.correction }} />
            </div> : <p className="empty">Nothing planned on this line.</p>}
            {todo.length > 1 && <><h3>After that{late ? `, ${late} late` : ""}</h3><ol className="then">{todo.slice(1, 7).map(t => <li key={t.id} data-kind={t.kind}><time>{dayTime(t.planned_start)}</time><span>{t.kind === "run" ? <><b>{t.product_name}</b>{t.late > 0 && <em>{span(t.late)} late</em>}</> : words[t.kind]}</span></li>)}</ol>{todo.length > 7 && plan && <p><Link href={`/app/plans/${plan.id}`}>{`All ${todo.length} steps`}<span className="sr"> on {l.name}</span></Link></p>}</>}
            {last && last.plan_id === plan?.id && !tasks.some(t => t.seq > last.seq && t.plan_id === last.plan_id && t.status !== "planned") && <p className="acts last">{last.product_name} was {last.status === "skipped" ? "skipped" : "finished"} last. <Undo id={last.id}>{last.status === "skipped" ? "Take back the skip" : "Take back the finish"}</Undo></p>}
          </section>
        );
      })}</div>
      {plan && blocks.length > 0 && <section aria-labelledby="pic"><h2 id="pic">The days ahead</h2><Key /><Days blocks={blocks} lines={lines} now={now} label="Runs and cleans by day" /></section>}
      <section id="again" aria-labelledby="ag" className="again"><h2 id="ag">Plan again from now</h2><p>Finished work stays. A run that is going is kept, and the rest is put in a new order with what is really on each line. {open.length} open {open.length === 1 ? "order" : "orders"}.</p><PlanForm start={nextStart(zone)} again /></section>
    </>
  );
}
function stalePlan(_: unknown, open: OrderRow[], tasks: { order_id: string | null; status: string }[]): string | null {
  const planned = new Set(tasks.map(t => t.order_id)), fresh = open.filter(o => !planned.has(o.id)); return fresh.length ? `${fresh.length} open ${fresh.length === 1 ? "order isn't" : "orders aren't"} in the plan on the floor.` : null;
}
