import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import QR from "qrcode";
import { Do, ShareLink } from "@/client/account-forms";
import { LineForm, NowForm, UseTime } from "@/client/lines";
import { realCleanTime } from "@/product/floor";
import { all, DEFAULT_STEPS, type LineRow, plantOf, type ProductRow, productsOf, tasksOn } from "@/product/store";
import { onLine } from "@/product/view";
import { pageWorkspace } from "@/server/page";
import { getShare } from "@/server/share";
export const metadata: Metadata = { title: "Line" };
export default async function Page({ params }: PageProps<"/app/lines/[id]">) {
  const ws = await pageWorkspace(), l = ws.data.find<LineRow>("line", (await params).id); if (!l) notFound();
  const link = getShare(ws, "line", l.id), qr = link && (await QR.toString(link.url, { type: "svg", margin: 1, color: { dark: "#0f2440", light: "#ffffff" } })), real = realCleanTime(ws, l.id), going = tasksOn(ws.id, l.id).find(t => t.status === "going"), J = JSON.parse, was = l.now_product ? ws.data.list<ProductRow>("product", { where: { id: l.now_product }, ...all })[0]?.name : undefined;
  return (
    <>
      <p className="back"><Link href="/app/lines">Lines</Link></p><div className="top"><h1>{l.name}</h1>{ws.role === "owner" && <Do path={`/api/lines/${l.id}`} method="DELETE" confirm={`Delete ${l.name}?`} then="/app/lines">Delete</Do>}</div>
      <div className="pair">
        <section aria-labelledby="now"><h2 id="now">What is on it</h2><p>{onLine(l, was, going, plantOf(ws.data).timezone)}</p>{going ? <p className="hint">You can set this by hand when nothing is going on.</p> : <NowForm id={l.id} now={l.now_state} product={l.now_product ?? ""} products={productsOf(ws.data).map(p => [p.id, p.name])} />}</section>
        <section aria-labelledby="scr"><h2 id="scr">Screen at the line</h2><p>A link for a tablet or a phone beside the line. It shows this line&apos;s running order without signing in, and lets the crew send the planner a short message. Nothing else can be changed there.</p>{qr && <div className="qr" role="img" aria-label="Code that opens the line screen" dangerouslySetInnerHTML={{ __html: qr }} />}<ShareLink kind="line" id={l.id} link={link} /></section>
      </div>
      {real && Math.abs(real.minutes - l.full_clean) >= 5 && <p className="next"><span>Your last {real.count} full cleans that passed took {real.minutes} minutes in the middle. The plan uses {l.full_clean}.</span> <UseTime id={l.id} minutes={real.minutes} /></p>}
      <section aria-labelledby="set"><h2 id="set">Settings</h2><LineForm steps={DEFAULT_STEPS} l={{ id: l.id, name: l.name, hours: J(l.hours), washes: J(l.washes), wash_minutes: l.wash_minutes, full_clean: l.full_clean, quick_clean: l.quick_clean, setup_change: l.setup_change, overnight: !!l.overnight, closed: J(l.closed), full_steps: J(l.full_steps), tests: J(l.tests) }} /></section>
    </>
  );
}
