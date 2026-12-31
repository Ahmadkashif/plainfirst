"use client";
import { useState } from "react";
import type { Swab } from "@/product/store";
import { Do } from "./account-forms";
import { Area, Check } from "./fields";
import { Field, Form } from "./form";
import { send } from "./send";

type Step = { id: string; kind: string; status: string; name: string; qty: number | null; steps: string[]; tests: { surface: string; method: string; limit: string }[]; last?: string };
const reload = () => window.location.reload();
/** The buttons for the first thing on a line that isn't finished. Only that one can be worked on. */
export function StepNow({ t }: { t: Step }) {
  const [open, setOpen] = useState(""), path = `/api/tasks/${t.id}`, small = t.kind === "quick" || t.kind === "setup";
  if (t.kind === "run") return t.status === "planned"
    ? <div className="work"><p className="acts"><Do path={path} body={{ do: "start" }}>Start this run</Do><button type="button" className="plain" aria-expanded={open === "skip"} onClick={() => setOpen(open ? "" : "skip")}>Skip it</button></p>{open === "skip" && <Form button="Skip this run" done={reload} action={async v => { await send(path, { do: "skip", note: v.note }); }}><Field label="Why is it skipped?" name="note" maxLength={1000} /></Form>}</div>
    : <div className="work"><Form button="Finish this run" done={reload} action={async (v, f) => { await send(path, { do: "finish", made: v.made, lot: v.lot, note: v.note, complete: new FormData(f).has("complete") }); }}><div className="inline"><Field label="Good units made" name="made" inputMode="decimal" defaultValue={t.qty ? String(Math.round(t.qty)) : ""} /><Field label="Lot code" name="lot" required={false} maxLength={100} /></div><Check name="complete" on>The order is complete, even if the amount is a little under</Check><Field label="Note" name="note" required={false} maxLength={1000} /></Form><p className="acts"><Do path={path} body={{ do: "undo" }}>Take back the start</Do></p></div>;
  if (small) return <div className="work"><p className="acts"><Do path={path} body={{ do: "done" }}>{t.kind === "quick" ? "Quick clean is done" : "Set-up is done"}</Do></p></div>;
  if (t.status !== "going") return <div className="work">{t.status === "failed" && <p className="warn">The last try did not pass{t.last ? `: ${t.last}` : ""}. The line stays held until a clean passes.</p>}<p className="acts"><Do path={path} body={{ do: "start" }}>{t.status === "failed" ? "Start cleaning again" : "Start this clean"}</Do></p></div>;
  return <CleanRecord t={t} path={path} />;
}
function CleanRecord({ t, path }: { t: Step; path: string }) {
  const [bad, setBad] = useState<Record<string, boolean>>({}), wrong = Object.values(bad).some(Boolean), mark = (k: string, v: boolean) => setBad(b => ({ ...b, [k]: v }));
  return (
    <div className="work"><Form button={wrong ? "Record that it did not pass" : "Record the clean"} done={reload} action={async (v, f) => {
      const d = new FormData(f), tests: Swab[] = t.tests.map((x, i) => ({ ...x, result: v[`r${i}`], ok: v[`ok${i}`] === "yes" })); if (t.tests.some((_, i) => !v[`ok${i}`]) || !v.looked) throw new Error("Answer whether it looked clean and whether each test was good.");
      if (!wrong && t.steps.some((_, i) => !d.has(`s${i}`))) throw new Error("Tick each step that was done. If one wasn't, say so below and record what you will do about it.");
      await send(path, { do: "record", steps: t.steps.map((_, i) => d.has(`s${i}`)), looked_clean: v.looked === "yes", tests, correction: v.correction ?? "", note: v.note });
    }}>
      <fieldset><legend>Steps done</legend>{t.steps.map((s, i) => <Check key={s + i} name={`s${i}`}>{s}</Check>)}<Check name="missed" onChange={v => mark("steps", v)}>A step could not be done</Check></fieldset>
      <fieldset className="yesno"><legend>Did every surface look clean?</legend><label className="check"><input type="radio" name="looked" value="yes" onChange={() => mark("looked", false)} /> <span>Yes</span></label><label className="check"><input type="radio" name="looked" value="no" onChange={() => mark("looked", true)} /> <span>No</span></label></fieldset>
      {t.tests.map((x, i) => <fieldset className="yesno" key={x.surface + x.method}><legend>{x.method}, {x.surface}{x.limit && ` (limit: ${x.limit})`}</legend><Field label="Result" name={`r${i}`} maxLength={100} /><label className="check"><input type="radio" name={`ok${i}`} value="yes" onChange={() => mark(`t${i}`, false)} /> <span>Good</span></label><label className="check"><input type="radio" name={`ok${i}`} value="no" onChange={() => mark(`t${i}`, true)} /> <span>Not good</span></label></fieldset>)}
      {wrong && <Area label="What will you do about it?" name="correction" required hint="It goes on the record with this try. The line stays held." />}
      <Field label="Note" name="note" required={false} maxLength={1000} />
    </Form></div>
  );
}
export const Undo = ({ id, children }: { id: string; children: string }) => <Do path={`/api/tasks/${id}`} body={{ do: "undo" }}>{children}</Do>;
export function PlanForm({ start, again }: { start: string; again?: boolean }) {
  const [say, setSay] = useState("");
  return (
    <Form className="row-form" button={again ? "Plan again" : "Make the plan"} action={async v => { setSay("Trying running orders. This takes a few seconds."); try { const { plan } = await send<{ plan: { id: string } }>("/api/plans", { start: `${v.date}T${v.time}`, until: v.until }); window.location.assign(`/app/plans/${plan.id}`); } finally { setSay(""); } }}>
      <Field label="Start on" name="date" type="date" defaultValue={start.slice(0, 10)} /><Field label="At" name="time" type="time" defaultValue={start.slice(11, 16)} /><Field label="Only orders due by" name="until" type="date" required={false} hint="Leave empty for all open orders." />
      <p role="status" className="busy">{say}</p>
    </Form>
  );
}
export const ReviewForm = ({ id }: { id: string }) => <Form button="Sign as reviewed" done={reload} action={async v => { await send(`/api/tasks/${id}`, { do: "review", note: v.note }); }}><Field label="Note" name="note" required={false} maxLength={1000} hint="Your name and the time are added." /></Form>;
export const NoteForm = ({ token }: { token: string }) => <Form button="Send to the planner" action={async (v, f) => { await send(`/api/shared/${token}`, { note: v.note }); f.reset(); return "Sent. The planner sees it on the board."; }}><Field label="Tell the planner something about this line" name="note" maxLength={300} /></Form>;
export const Print = ({ children }: { children: string }) => <button type="button" className="plain" onClick={() => window.print()}>{children}</button>;
