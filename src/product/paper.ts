/** Everything that leaves the app on paper or as a table: the running order and the cleaning log. */
import fontkit from "@pdf-lib/fontkit";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { PDFDocument, type PDFFont, type PDFPage, rgb } from "pdf-lib";
import { listNames, rules } from "../engine/allergens.ts";
import { db } from "../server/db.ts";
import { day, dayTime, local, span, time } from "./clock.ts";
import { words } from "./floor.ts";
import { chosenPlan, splitRuns, type Snapshot } from "./planner.ts";
import type { PlanRow, Swab, TaskRow, TryRow } from "./store.ts";
import { stamp } from "../engine/plan.ts";

const INK = rgb(0.06, 0.13, 0.24), SOFT = rgb(0.33, 0.39, 0.47), LINE = rgb(0.75, 0.79, 0.83), BLUE = rgb(0.08, 0.34, 0.68), WASH = rgb(1, 0.8, 0.2), PALE = rgb(0.91, 0.94, 0.97), BAD = rgb(0.74, 0.13, 0.13), WHITE = rgb(1, 1, 1);
const page: [number, number] = [612, 792], M = 42, W = page[0] - 2 * M;
type F = { r: PDFFont; b: PDFFont };
/** Letters that the printed font has; others lose their accent or become "?". */
const NEAR: Record<string, string> = { "€": "€", "Ł": "L", "ł": "l", "Đ": "D", "đ": "d", "ı": "i", "\u2013": "-", "\u2014": "-", "\u2018": "'", "\u2019": "'", "\u201c": '"', "\u201d": '"', "\u2022": "-" };
export const plain = (s: string) => [...s.replace(/\s+/g, " ")].map(c => NEAR[c] ?? ((c >= " " && c <= "~") || (c >= "\u00a1" && c <= "\u00ff" && c !== "\u00ad") ? c : c.normalize("NFKD").replace(/[^\x20-\x7e]/g, "") || "?")).join("");
class Paper {
  p!: PDFPage; y = 0; n = 0; doc: PDFDocument; f: F; head: string;
  constructor(doc: PDFDocument, f: F, head: string) { this.doc = doc; this.f = f; this.head = head; }
  static async start(title: string, head: string) {
    const doc = await PDFDocument.create(); doc.registerFontkit(fontkit); const file = (n: string) => readFileSync(join(/* turbopackIgnore: true */ process.cwd(), "assets/fonts", n));
    const f = { r: await doc.embedFont(file("libre-franklin-400.ttf"), { subset: true }), b: await doc.embedFont(file("libre-franklin-700.ttf"), { subset: true }) }; doc.setTitle(title); doc.setProducer("Plainfirst"); doc.setCreator("Plainfirst"); const x = new Paper(doc, f, head); x.next(); return x;
  }
  next() { this.p = this.doc.addPage(page); this.n++; this.y = page[1] - M; this.p.drawText(this.fit(this.head, this.f.r, 9, W - 60), { x: M, y: this.y, size: 9, font: this.f.r, color: SOFT }); const s = `Page ${this.n}`; this.p.drawText(s, { x: M + W - this.f.r.widthOfTextAtSize(s, 9), y: this.y, size: 9, font: this.f.r, color: SOFT }); this.y -= 26; }
  room(h: number) { if (this.y - h < M) { this.next(); return true; } return false; }
  fit(s: string, font: PDFFont, pt: number, width: number) { let t = plain(s); if (font.widthOfTextAtSize(t, pt) <= width) return t; while (t.length > 1 && font.widthOfTextAtSize(`${t}...`, pt) > width) t = t.slice(0, -1); return `${t.trimEnd()}...`; }
  wrap(s: string, font: PDFFont, pt: number, width: number): string[] { const out: string[] = []; let line = ""; for (let w of plain(s).split(" ")) { while (font.widthOfTextAtSize(w, pt) > width) { let k = w.length - 1; while (k > 1 && font.widthOfTextAtSize(w.slice(0, k), pt) > width) k--; if (line) { out.push(line); line = ""; } out.push(w.slice(0, k)); w = w.slice(k); } const t = line ? `${line} ${w}` : w; if (font.widthOfTextAtSize(t, pt) > width) { out.push(line); line = w; } else line = t; } if (line) out.push(line); return out; }
  put(s: string, x: number, pt: number, { bold = false, width = W - x, color = INK, y = this.y } = {}) { const font = bold ? this.f.b : this.f.r; this.p.drawText(this.fit(s, font, pt, width), { x: M + x, y, size: pt, font, color }); }
  /** Text that takes as many lines, and pages, as it needs. */
  text(s: string, x = 0, pt = 10, { bold = false, width = W - x, color = INK } = {}) { const font = bold ? this.f.b : this.f.r; for (const l of this.wrap(s, font, pt, width)) { this.room(pt + 4); this.p.drawText(l, { x: M + x, y: this.y, size: pt, font, color }); this.y -= pt + 4; } }
  rule(color = LINE, thickness = 0.6) { this.p.drawLine({ start: { x: M, y: this.y }, end: { x: M + W, y: this.y }, color, thickness }); }
  async done() { return (await this.doc.save()) as Uint8Array<ArrayBuffer>; }
}

const amount = (n: number) => (Math.round(n * 10) / 10).toLocaleString("en-US");
/** One page or more for each line: the picture of the days, then every step with a box to tick. */
export async function schedulePdf(plan: PlanRow, shop: string, zone: string): Promise<Uint8Array<ArrayBuffer>> {
  const input = JSON.parse(plan.input) as Snapshot, chosen = chosenPlan(plan), name = new Map(input.products.map(p => [p.id, p])), made = plan.issued_at ? `issued ${dayTime(local(plan.issued_at, zone))} by ${plan.issued_by}` : `draft made by ${plan.made_by}, not issued`;
  const d = await Paper.start(`Running order, plan ${plan.number}`, `${shop}, plan ${plan.number}, ${made}`); let firstLine = true;
  for (const l of chosen.lines) {
    const line = input.lines.find(x => x.id === l.line)!, items = splitRuns(l.items); if (!firstLine) d.next(); firstLine = false;
    d.put(line.name, 0, 24, { bold: true, y: d.y - 8 }); d.y -= 30; const full = l.items.filter(i => i.kind === "full"), last = l.items.filter(i => i.kind === "run").length;
    d.put(`${last} ${last === 1 ? "run" : "runs"}, ${full.length} full ${full.length === 1 ? "clean" : "cleans"} (${span(full.reduce((s, i) => s + i.end - i.start, 0))})`, 0, 11, { color: SOFT }); d.y -= 24;
    if (!items.length) { d.put("Nothing planned on this line.", 0, 11); continue; }
    // days as rows, midnight to midnight
    const D = 1440, d0 = Math.floor(items[0].start / D), d1 = Math.floor((items.at(-1)!.end - 1) / D), at = (t: number) => 70 + (t / D) * (W - 70), rows = Math.min(d1 - d0, 13);
    for (let k = 0; k <= rows; k++) { const y = d.y - k * 24; d.put(day(stamp((d0 + k) * D)), 0, 9, { y: y + 3, width: 66 }); d.p.drawRectangle({ x: M + 70, y: y - 3, width: W - 70, height: 18, color: PALE });
      for (const it of items) for (const [a, b] of it.kind === "run" ? it.parts : [[it.start, it.end]]) { const s = Math.max(a, (d0 + k) * D), e = Math.min(b, (d0 + k + 1) * D); if (e <= s) continue; const x0 = at(s - (d0 + k) * D), w = Math.max(1, at(e - (d0 + k) * D) - x0 - 0.7), kind = it.kind; d.p.drawRectangle({ x: M + x0, y: y - 3, width: w, height: 18, color: kind === "run" ? BLUE : kind === "full" ? WASH : kind === "wash" ? SOFT : LINE }); if (kind === "run" && w > 22) d.put(name.get(it.product)!.name, x0 + 3, 7, { y: y + 3.5, width: w - 5, color: WHITE }); } }
    d.y -= rows * 24 + 16; let x = 70; for (const [c, t] of [[BLUE, "Run"], [WASH, "Full clean"], [LINE, "Quick clean or set-up"], [SOFT, "Sanitation"]] as const) { d.p.drawRectangle({ x: M + x, y: d.y - 1, width: 8, height: 8, color: c }); d.put(t, x + 12, 8, { color: SOFT }); x += 26 + d.f.r.widthOfTextAtSize(t, 8); } d.y -= 24;
    const head = () => { for (const [t, x] of [["Start", 18], ["What", 120], ["Order", 340], ["Amount", 420], ["Lot", 478]] as const) d.put(t, x, 8.5, { bold: true, width: 100 }); d.y -= 6; d.rule(INK, 1); d.y -= 15; }; head(); let was = "";
    for (const it of items) {
      const p = it.kind === "run" ? name.get(it.product)! : undefined, o = it.kind === "run" ? input.names[it.order] : undefined, sub = it.kind === "run" ? [p!.allergens.length ? `Contains ${listNames(p!.allergens)}` : "No allergens", it.of > 1 ? `part ${it.part} of ${it.of}` : "", it.late ? `finishes ${span(it.late)} late` : ""].filter(Boolean).join("; ") : it.kind === "full" ? (it.leaving.length ? `Take off ${listNames(it.leaving)}` : it.why === "unknown" ? "Nobody knows what was on the line" : "Asked for by the plant") : "";
      const lines = sub ? d.wrap(sub, d.f.r, 8.5, 214) : []; if (d.room(22 + lines.length * 11)) head(); const s = stamp(it.start), t = `${s.slice(0, 10) === was ? "" : `${day(s)}  `}${time(s)}`; was = s.slice(0, 10);
      if (it.kind === "full" || it.kind === "wash") d.p.drawRectangle({ x: M, y: d.y - 6 - lines.length * 11, width: W, height: 18 + lines.length * 11, color: it.kind === "full" ? rgb(1, 0.95, 0.77) : PALE });
      d.p.drawRectangle({ x: M + 3, y: d.y - 1, width: 9, height: 9, borderColor: INK, borderWidth: 0.8, color: WHITE }); d.put(t, 18, 9.5, { width: 98 }); d.put(p?.name ?? `${words[it.kind]}, ${span(it.end - it.start)}`, 120, 10.5, { bold: true, width: 214 });
      if (o && it.kind === "run") { d.put(o.number, 340, 9.5, { width: 74 }); d.put(amount(o.qty * it.share), 420, 9.5, { width: 54 }); d.put("________", 478, 9.5, { width: 50, color: LINE }); } d.y -= 12;
      for (const q of lines) { d.p.drawText(q, { x: M + 120, y: d.y, size: 8.5, font: d.f.r, color: it.kind === "run" && it.late ? BAD : SOFT }); d.y -= 11; } d.y -= 3; if (it.kind === "run") d.rule(); d.y -= 12;
    }
  }
  return d.done();
}
const safe = (s: string) => (/^[=+\-@\t\r]/.test(s) ? `'${s}` : s), cell = (v: unknown) => { const s = typeof v === "number" ? String(v) : safe(String(v ?? "")); return /[",\n\r]/.test(s) ? `"${s.replaceAll('"', '""')}"` : s; };
const csv = (rows: unknown[][]) => `\uFEFF${rows.map(r => r.map(cell).join(",")).join("\r\n")}\r\n`;
export function scheduleCsv(plan: PlanRow): string {
  const input = JSON.parse(plan.input) as Snapshot, name = new Map(input.products.map(p => [p.id, p])), rows: unknown[][] = [["Line", "Start", "End", "What", "Product", "Order", "Customer", "Amount", "Contains", "Allergens to take off", "Minutes late"]];
  for (const l of chosenPlan(plan).lines) for (const it of splitRuns(l.items)) { const p = it.kind === "run" ? name.get(it.product)! : undefined, o = it.kind === "run" ? input.names[it.order] : undefined; rows.push([input.lines.find(x => x.id === l.line)!.name, stamp(it.start).replace("T", " "), stamp(it.end).replace("T", " "), words[it.kind], p?.name, o?.number, o?.customer, o && it.kind === "run" ? Math.round(o.qty * it.share * 10) / 10 : "", p ? listNames(p.allergens) : "", it.kind === "full" ? listNames(it.leaving) : "", it.kind === "run" && it.late ? Math.round(it.late) : ""]); }
  return csv(rows);
}

export type Rec = TaskRow & { line_name: string; plan_number: number; tries: TryRow[]; next_lot: string; last_lot: string };
/** Cleans with at least one try or a start, newest first. Dates are days at the plant, given as UTC moments. */
export function records(ws: string, opt: { from?: string; to?: string; id?: string; limit?: number } = {}): Rec[] {
  const lot = (way: "<" | ">") => `(select r.lot from task r where r.plan_id = t.plan_id and r.line_id = t.line_id and r.kind = 'run' and r.status in ('going', 'done') and r.seq ${way} t.seq order by r.seq ${way === "<" ? "desc" : "asc"} limit 1)`;
  const rows = db().prepare(`select t.*, l.name line_name, p.number plan_number, ${lot("<")} last_lot, ${lot(">")} next_lot from task t join line l on l.id = t.line_id join plan p on p.id = t.plan_id where t.workspace_id = @ws and t.kind != 'run' and t.started_at is not null and (@id is null or t.id = @id) and (@from is null or t.started_at >= @from) and (@to is null or t.started_at < @to) order by t.started_at desc, t.seq desc limit @limit`).all({ ws, id: opt.id ?? null, from: opt.from ?? null, to: opt.to ?? null, limit: opt.limit ?? 5000 }) as Omit<Rec, "tries">[];
  const tries = db().prepare("select * from clean_try where workspace_id = ? and task_id = ? order by number"); return rows.map(r => ({ ...r, next_lot: r.next_lot ?? "", last_lot: r.last_lot ?? "", tries: tries.all(ws, r.id) as TryRow[] }));
}
const result = (r: Rec) => (r.status === "done" ? "Passed" : r.status === "skipped" ? "Not finished" : r.status === "failed" ? "Failed, clean again" : "Going");
export async function logPdf(rows: Rec[], at: { shop: string; address: string; zone: string; period: string }): Promise<Uint8Array<ArrayBuffer>> {
  const d = await Paper.start("Cleaning log", [at.shop, at.address, "cleaning log"].filter(Boolean).join(", ")), when = (s: string) => dayTime(local(s, at.zone)); d.put("Cleaning log", 0, 24, { bold: true, y: d.y - 8 }); d.y -= 30; d.text(`${at.period}. ${rows.length} ${rows.length === 1 ? "record" : "records"}. Times are local time at the plant.`, 0, 10.5, { color: SOFT }); d.y -= 6;
  if (!rows.length) d.text("No cleans were recorded in these days.", 0, 11);
  for (const r of rows) {
    d.room(120); d.rule(INK, 1.2); d.y -= 18; d.put(`${words[r.kind]}, ${r.line_name}`, 0, 13, { bold: true, width: W - 130 }); d.put(result(r), W - 120, 11, { bold: true, color: r.status === "done" ? BLUE : BAD }); d.y -= 16;
    d.text([`Plan ${r.plan_number}.`, r.from_name && `After ${r.from_name}${r.last_lot ? `, lot ${r.last_lot}` : ""}.`, r.product_name && `Before ${r.product_name}${r.next_lot ? `, lot ${r.next_lot}` : ""}.`, (JSON.parse(r.leaving) as string[]).length ? `Allergens to take off: ${listNames(JSON.parse(r.leaving))}.` : "", r.note].filter(Boolean).join(" ")); d.y -= 4;
    for (const t of r.tries) {
      const small = r.kind === "quick" || r.kind === "setup"; d.room(46); d.text(small ? `Done ${when(t.finished_at)} by ${t.done_by}` : `Try ${t.number}: ${when(t.started_at)} to ${when(t.finished_at)}, by ${t.done_by}. ${t.passed ? "Passed" : "Did not pass"}.`, 0, 10.5, { bold: true });
      if (!small) { for (const s of JSON.parse(t.steps) as { step: string; done: boolean }[]) d.text(`${s.done ? "Done" : "NOT DONE"}: ${s.step}`, 12, 9.5, { color: s.done ? INK : BAD }); d.text(`Looked clean: ${t.looked_clean ? "yes" : "NO"}`, 12, 9.5, { color: t.looked_clean ? INK : BAD }); for (const s of JSON.parse(t.tests) as Swab[]) d.text(`${s.method}, ${s.surface}: ${s.result}${s.limit ? ` (limit ${s.limit})` : ""}, ${s.ok ? "good" : "NOT GOOD"}`, 12, 9.5, { color: s.ok ? INK : BAD }); }
      if (t.correction) d.text(`What was done about it: ${t.correction}`, 12, 9.5); if (t.note) d.text(`Note: ${t.note}`, 12, 9.5); d.y -= 4;
    }
    d.text(r.reviewed_at ? `Reviewed ${when(r.reviewed_at)} by ${r.reviewed_by}.${r.review_note ? ` ${r.review_note}` : ""}` : r.status === "done" || r.status === "skipped" ? "Not reviewed yet." : "", 0, 10, { bold: true, color: r.reviewed_at ? INK : SOFT }); d.y -= 12;
  }
  d.room(40); d.rule(); d.y -= 14; d.text(`Names were taken from each person's own sign-in. Tries can't be changed after they are saved. Allergen list: FDA's nine major allergens, checked ${rules.checked}, plus any the plant added.`, 0, 8.5, { color: SOFT }); return d.done();
}
export function logCsv(rows: Rec[], zone: string): string {
  const when = (s: string | null) => (s ? local(s, zone).replace("T", " ") : ""), out: unknown[][] = [["Line", "Kind", "Plan", "After product", "After lot", "Before product", "Before lot", "Allergens to take off", "Try", "Started", "Finished", "Steps done", "Looked clean", "Tests", "Passed", "What was done about it", "Note", "By", "Reviewed", "Reviewed by", "Review note"]];
  for (const r of rows) for (const t of r.tries) { const s = JSON.parse(t.steps) as { done: boolean }[]; out.push([r.line_name, words[r.kind], r.plan_number, r.from_name, r.last_lot, r.product_name, r.next_lot, listNames(JSON.parse(r.leaving)), t.number, when(t.started_at), when(t.finished_at), s.length ? `${s.filter(x => x.done).length} of ${s.length}` : "", t.looked_clean ? "yes" : "no", (JSON.parse(t.tests) as Swab[]).map(x => `${x.method}, ${x.surface}: ${x.result}${x.limit ? ` (limit ${x.limit})` : ""}, ${x.ok ? "good" : "not good"}`).join("; "), t.passed ? "yes" : "no", t.correction, t.note, t.done_by, when(r.reviewed_at), r.reviewed_by, r.review_note]); }
  return csv(out);
}
