import type { Metadata } from "next";
import { NoteForm } from "@/client/floor";
import { Fresh } from "@/client/nav";
import { listNames } from "@/engine/allergens";
import { dayTime, local, time } from "@/product/clock";
import { words } from "@/product/floor";
import { type LineRow, type PlantRow, tasksOn } from "@/product/store";
import { amount, onLine } from "@/product/view";
import { db } from "@/server/db";
import { pageShare } from "@/server/page";
import { Logo } from "@/ui/logo";
import { Tags } from "@/ui/tags";

export const metadata: Metadata = { title: "Line screen", robots: "noindex" };
/** Beside the line, without an account: what runs now, what comes next, and what has to come off in between. */
export default async function Page({ params }: PageProps<"/s/[token]">) {
  const { token } = await params, { row: l, workspaceId, workspaceName } = await pageShare<LineRow>("line", token), zone = (db().prepare("select timezone from plant where workspace_id = ?").get(workspaceId) as PlantRow | undefined)?.timezone ?? "America/Chicago";
  const todo = tasksOn(workspaceId, l.id).filter(t => t.status === "planned" || t.status === "going" || t.status === "failed"), next = todo[0], last = l.now_product ? (db().prepare("select name from product where id = ? and workspace_id = ?").get(l.now_product, workspaceId) as { name: string } | undefined)?.name : undefined;
  return (
    <main className="screen">
      <Fresh seconds={20} />
      <header><Logo /><p>{workspaceName}</p></header>
      <h1>{l.name}</h1><p className="lead">{onLine(l, last, todo.find(t => t.status === "going"), zone)}</p>
      {next ? <ol>{todo.slice(0, 12).map((t, i) => <li key={t.id} data-kind={t.kind} data-first={!i || undefined} data-hold={t.status === "failed" || undefined}><p className="when">{t.status === "going" ? `Now, since ${time(local(t.started_at!, zone))}` : dayTime(t.planned_start)}</p><h2>{t.kind === "run" ? t.product_name : words[t.kind]}</h2><p>{t.kind === "run" ? <>{amount(t.qty ?? 0)} units{t.parts > 1 && `, part ${t.part} of ${t.parts}`} <Tags keys={JSON.parse(t.allergens)} names /></> : t.status === "failed" ? "The last clean did not pass. The line is held until one does." : (JSON.parse(t.leaving) as string[]).length ? `Take off ${listNames(JSON.parse(t.leaving)).toLowerCase()}` : t.product_name && `Before ${t.product_name}`}</p></li>)}</ol> : <p className="empty">Nothing is planned on this line.</p>}
      {l.floor_note && <p role="status" className="sent">Your last message to the planner: {l.floor_note}</p>}
      <NoteForm token={token} />
      <p className="soft">This page shows the order and refreshes by itself. Starts, finishes and cleans are recorded by a person who is signed in.</p>
    </main>
  );
}
