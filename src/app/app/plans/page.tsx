import type { Metadata } from "next";
import Link from "next/link";
import type { Plan } from "@/engine/plan";
import { dayTime, local, span } from "@/product/clock";
import { chosenPlan } from "@/product/planner";
import { all, type PlanRow, plantOf } from "@/product/store";
import { pageWorkspace } from "@/server/page";
export const metadata: Metadata = { title: "Plans" };
export default async function Page() {
  const ws = await pageWorkspace(), zone = plantOf(ws.data).timezone, plans = ws.data.list<PlanRow>("plan", { order: "number", desc: true, ...all });
  return (
    <>
      <h1>Plans</h1>
      {!plans.length ? <p className="empty">No plan yet. <Link href="/app">Make one on the board</Link> once your lines, products and orders are in.</p> : <div className="scroll" role="region" aria-label="Plans" tabIndex={0}><table><thead><tr><th scope="col">Plan</th><th scope="col">State</th><th scope="col">Starts</th><th scope="col">Full cleans</th><th scope="col">Line time on cleaning</th><th scope="col">Late</th><th scope="col">Issued</th></tr></thead><tbody>{plans.map(p => { const t = chosenPlan(p).totals, by = (JSON.parse(p.by_due) as Plan).totals; return <tr key={p.id}><th scope="row"><Link href={`/app/plans/${p.id}`}>Plan {p.number}</Link></th><td>{p.status === "draft" ? "Not issued" : p.status === "issued" ? "On the floor" : "Replaced"}</td><td>{dayTime(p.start)}</td><td>{t.full} <small>(by due date {by.full})</small></td><td>{span(t.minutes)}</td><td>{t.late}</td><td>{p.issued_at ? `${dayTime(local(p.issued_at, zone))}, ${p.issued_by}` : ""}</td></tr>; })}</tbody></table></div>}
    </>
  );
}
