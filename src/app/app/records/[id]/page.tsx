import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ReviewForm } from "@/client/floor";
import { dayTime, local, time } from "@/product/clock";
import { words } from "@/product/floor";
import { records } from "@/product/paper";
import { plantOf, says, type Swab } from "@/product/store";
import { pageWorkspace } from "@/server/page";
export const metadata: Metadata = { title: "Cleaning record" };
export default async function Page({ params }: PageProps<"/app/records/[id]">) {
  const ws = await pageWorkspace(), { id } = await params, r = records(ws.id, { id })[0]; if (!r) notFound();
  const plant = plantOf(ws.data), when = (s: string) => dayTime(local(s, plant.timezone)), sign = (JSON.parse(plant.reviewers) as string[]), may = sign.length ? sign.includes(ws.userId) : ws.role === "owner", over = r.status === "done" || r.status === "skipped";
  return (
    <>
      <p className="back"><Link href="/app/records">Cleaning log</Link></p><h1>{words[r.kind]}, {r.line_name}</h1>
      <p>{r.from_name && `After ${r.from_name}${r.last_lot ? `, lot ${r.last_lot}` : ""}. `}{r.product_name && `Before ${r.product_name}${r.next_lot ? `, lot ${r.next_lot}` : ""}. `}{(JSON.parse(r.leaving) as string[]).length > 0 && `Allergens to take off: ${says(JSON.parse(r.leaving)).toLowerCase()}. `}{r.note}</p>
      <p className="acts"><a className="button plain" href={`/api/records?what=pdf&id=${r.id}`} download>This record, PDF</a></p>
      {r.tries.length === 0 && <p className="empty">Started {when(r.started_at!)} by {r.started_by}. {over ? "It was never finished." : "Nothing is recorded yet."}</p>}
      <ol className="tries">{r.tries.map(t => <li key={t.id} data-ok={!!t.passed}><h2>{r.tries.length > 1 && `Try ${t.number}: `}{t.passed ? "Passed" : "Did not pass"}</h2><p>{when(t.started_at)} to {time(local(t.finished_at, plant.timezone))}, by {t.done_by}</p>
        {(JSON.parse(t.steps) as { step: string; done: boolean }[]).length > 0 && <ul className="ticks">{(JSON.parse(t.steps) as { step: string; done: boolean }[]).map((s, i) => <li key={i} data-ok={s.done}><span aria-hidden="true">{s.done ? "✓" : "✕"}</span><span>{s.step}{!s.done && " (not done)"}</span></li>)}<li data-ok={!!t.looked_clean}><span aria-hidden="true">{t.looked_clean ? "✓" : "✕"}</span><span>{t.looked_clean ? "Every surface looked clean" : "Not every surface looked clean"}</span></li>{(JSON.parse(t.tests) as Swab[]).map((s, i) => <li key={`t${i}`} data-ok={s.ok}><span aria-hidden="true">{s.ok ? "✓" : "✕"}</span><span>{s.method}, {s.surface}: {s.result}{s.limit && ` (limit: ${s.limit})`}{!s.ok && ", not good"}</span></li>)}</ul>}
        {t.correction && <p><b>What was done about it:</b> {t.correction}</p>}{t.note && <p><b>Note:</b> {t.note}</p>}</li>)}</ol>
      <section aria-labelledby="rev"><h2 id="rev">Review</h2>{r.reviewed_at ? <p>Signed by {r.reviewed_by}, {when(r.reviewed_at)}.{r.review_note && ` ${r.review_note}`}</p> : !over ? <p>It can be signed when the clean is finished.</p> : may ? <ReviewForm id={r.id} /> : <p>A named reviewer has to sign this. An owner chooses them in <Link href="/app/plant">Plant and rules</Link>.</p>}</section>
    </>
  );
}
