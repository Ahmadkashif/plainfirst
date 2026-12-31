"use client";
import { useState } from "react";
/** Plain sums with the visitor's own numbers. We don't put in a figure for what they would save. */
export function Worth({ plans }: { plans: { name: string; monthly: number }[] }) {
  const [hours, setHours] = useState("2.5"), [cost, setCost] = useState("300"), h = Number(hours), c = Number(cost), one = h * c, ok = one > 0 && Number.isFinite(one);
  return (
    <div className="worth">
      <div><p data-part="field"><label htmlFor="wh">Hours your line stops for one full clean</label><input id="wh" inputMode="decimal" value={hours} onChange={e => setHours(e.target.value)} /></p><p data-part="field"><label htmlFor="wc">What an hour of a stopped line costs you, in dollars</label><input id="wc" inputMode="decimal" value={cost} onChange={e => setCost(e.target.value)} /></p></div>
      <p role="status">{ok ? <>One full clean costs you <b>${Math.round(one).toLocaleString("en-US")}</b> of line time. {plans.map((p, i) => <span key={p.name}>{i ? " " : ""}<b>{p.name}</b> pays for itself with {Math.ceil(p.monthly / one)} full {Math.ceil(p.monthly / one) === 1 ? "clean" : "cleans"} fewer in a month.</span>)}</> : "Write both numbers to see it."}</p>
      <p className="soft">The numbers in the boxes are only a start. Put in your own.</p>
    </div>
  );
}
