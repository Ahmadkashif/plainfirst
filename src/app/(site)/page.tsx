import Link from "next/link";
import { Do } from "@/client/account-forms";
import { Belt } from "@/client/belt";
import { Label } from "@/client/label";
import { LABELS, WEEKS } from "@/ui/results";

export default function Page() {
  return (
    <>
      <section className="hero">
        <div className="wrap"><div className="say"><h1>Run it in the right order and wash the line less.</h1><p>Plainfirst plans a food plant&apos;s week so that allergens build up instead of going back and forth. Due dates come first, then the fewest full cleans.</p><div className="acts"><Do path="/api/sample" then="/app">Open the sample plant</Do><Link className="button plain" href="/sign-up" prefetch={false}>Start free</Link></div></div></div>
        <Belt />
      </section>

      <section className="wrap labels" aria-labelledby="lab">
        <div><h2 id="lab">Paste the ingredients. It finds what counts.</h2><p>Ghee is milk. Tahini is sesame. Soybean oil may be exempt, so it asks. A person confirms every product before it can be planned.</p><p>On {LABELS.labels.toLocaleString("en-US")} real US labels it missed {LABELS.missed} of {LABELS.allergens.toLocaleString("en-US")} declared allergens. Looking for the nine names alone missed {LABELS.names}. <Link href="/method" prefetch={false}>How we counted</Link></p></div>
        <Label />
      </section>

      <section className="held" aria-labelledby="hel"><div className="wrap">
        <h2 id="hel">The next run can&apos;t start until the clean is good.</h2>
        <ol>
          <li data-s="run"><i aria-hidden="true" /><time>1:10 PM</time><h3>Peanut bites finish</h3><p>Peanut is on Line 2 now. The next product has none.</p></li>
          <li data-s="bad"><i aria-hidden="true" /><time>3:40 PM</time><h3>ATP swab: 64, limit 30</h3><p>The try is on record with what the crew did about it. The line stays held.</p></li>
          <li data-s="good"><i aria-hidden="true" /><time>4:15 PM</time><h3>Second swab: 12</h3><p>All steps ticked, surfaces clean, test good. The line is free.</p></li>
          <li data-s="run"><i aria-hidden="true" /><time>4:16 PM</time><h3>Rice crisps start</h3><p>The food safety lead signs the record later, from the log.</p></li>
        </ol>
        <p className="fine">A made-up afternoon. The log prints as a PDF with names, times, results and lots.</p>
      </div></section>

      <section className="wrap proof" aria-labelledby="pro">
        <h2 id="pro">{WEEKS.count} made-up weeks, planned {WEEKS.rows.length} ways</h2>
        <table><caption>Full cleans in a week on average, and orders finished late out of {WEEKS.orders.toLocaleString("en-US")}</caption><thead><tr><th scope="col">Way of planning</th><th scope="col">Full cleans a week</th><th scope="col">Late</th></tr></thead><tbody>{WEEKS.rows.map(([n, full, , late], i) => <tr key={n} data-us={i === 3 || undefined}><th scope="row">{n}</th><td><span className="barr" style={{ width: `${(full / 14.6) * 78}%` }} /><b>{full}</b></td><td>{late}</td></tr>)}</tbody></table>
        <p>We drew up bakery, snack and sauce plants by computer, because no plant publishes its real orders. Your own week will differ, so every plan shows your orders both ways, side by side. <Link href="/method" prefetch={false}>Read the method and its limits</Link></p>
      </section>

      <section className="fit" aria-labelledby="fit"><div className="wrap">
        <div><h2 id="fit">Made for the plant that shares its lines</h2><p>One to six lines, a planner with a whiteboard or a spreadsheet, and several recipes a day that don&apos;t have the same allergens.</p><p><b>From $149 a month for one line.</b> The first 30 days are free, without a card. <Link href="/pricing" prefetch={false}>See the prices</Link></p></div>
        <div><h3>It won&apos;t help you when</h3><ul><li>each line runs one product, or products with the same allergens</li><li>your cleans depend on something other than what ran before</li><li>you need stock, purchasing and invoices in one system</li></ul></div>
      </div></section>
    </>
  );
}
