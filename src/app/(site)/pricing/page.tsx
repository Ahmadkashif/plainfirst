import type { Metadata } from "next";
import Link from "next/link";
import { product } from "@config";
import { Worth } from "@/client/worth";
export const metadata: Metadata = { title: "Pricing", description: "$149 a month for one line, $299 for a plant with up to six. 30 days free, without a card." };
export default function Page() {
  return (
    <>
      <div className="wrap page-head"><h1>Priced by the line, not by the person</h1><p className="lead">Try everything free for {product.trialDays} days with up to {product.trial.limits.lines} lines. No card needed. After that, choose a plan, or read and export what you have.</p></div>
      <ul className="prices wrap">{product.plans.map(p => <li key={p.id}><div className="rails" aria-hidden="true">{Array.from({ length: p.limits.lines }, (_, i) => <i key={i} />)}</div><h2>{p.name}</h2><p className="money"><b>${p.monthly}</b> a month</p><p>{p.limits.lines === 1 ? "One line" : `Up to ${p.limits.lines} lines`}, {p.limits.products.toLocaleString("en-US")} products, {p.limits.members} people.</p><p>{p.id === "line" ? "For a plant where one shared line is the bottleneck." : "For a plant where a product can go on more than one line. Plainfirst chooses the line too."}</p><Link className={p.id === "plant" ? "button" : "button plain"} href="/sign-up" prefetch={false}>Start free</Link></li>)}</ul>
      <section className="wrap both" aria-labelledby="both"><h2 id="both">In both plans</h2><ul><li>Plans, replans and changes by hand, as many as you like</li><li>Allergen reading from ingredient lists</li><li>The board, held lines and line screens</li><li>Cleaning log with signatures, PDF and CSV</li><li>Full export of your data at any time</li></ul></section>
      <section className="sums" aria-labelledby="sums"><div className="wrap"><h2 id="sums">What is one clean worth to you?</h2><Worth plans={product.plans.map(p => ({ name: p.name, monthly: p.monthly }))} /></div></section>
      <section className="wrap plain-list" aria-labelledby="q"><h2 id="q">Before you decide</h2><dl><div><dt>More than six lines, or several plants?</dt><dd>Use one workspace for each plant. If one plant has more than six lines, <Link href="/contact" prefetch={false}>write to us</Link>.</dd></div><div><dt>Can we stop?</dt><dd>Yes, at the end of any month. You can still read and export everything.</dd></div><div><dt>Is there tax on top?</dt><dd>Where sales tax applies, it is added at checkout.</dd></div></dl></section>
    </>
  );
}
