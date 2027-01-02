/** Reads products and orders pasted from a spreadsheet: a heading row, then one row for each. */
import { readIngredients, readList } from "../engine/read.ts";
import { questions } from "./open.ts";
import { at } from "../engine/plan.ts";

export function cells(text: string): string[][] {
  const head = text.split("\n")[0], tab = head.includes("\t"), sep = tab ? "\t" : (head.match(/;/g)?.length ?? 0) > (head.match(/,/g)?.length ?? 0) ? ";" : ",";
  const rows: string[][] = []; let row: string[] = [], cell = "", quoted = false; const s = `${text.replace(/^\uFEFF/, "").replace(/\r\n?/g, "\n")}\n`;
  for (let i = 0; i < s.length; i++) {
    const c = s[i]; if (quoted) { if (c === '"') { if (s[i + 1] === '"') { cell += '"'; i++; } else quoted = false; } else cell += c; continue; }
    if (c === '"' && !cell.trim()) { quoted = true; cell = ""; } else if (c === sep) { row.push(cell.trim()); cell = ""; } else if (c === "\n") { row.push(cell.trim()); cell = ""; if (row.some(Boolean)) rows.push(row); row = []; } else cell += c;
  }
  return rows;
}
const num = (s: string) => (/^\d{1,3}(,\d{3})+(\.\d+)?$/.test(s) ? Number(s.replaceAll(",", "")) : /^\d+(\.\d+)?$/.test(s) ? Number(s) : null);
const norm = (s: string) => s.toLowerCase().replace(/\s+/g, " ").trim();
const yes = (s: string) => /^(y|yes|x|true|1|rush)$/i.test(s);
/** "1/8/2027", "1/8/27", "2027-01-08", "Jan 8, 2027", "1/8", with or without a time after it. */
export function readDate(s: string, today: string): string | null {
  const t = s.trim().replace(/^(sun|mon|tue|wed|thu|fri|sat)[a-z]*,?\s+/i, ""), hm = /[ T](\d{1,2}):(\d\d)(?::\d\d)?\s*(am|pm)?$/i.exec(t), d = hm ? t.slice(0, hm.index) : t; let y = 0, m = 0, a = 0; let x: RegExpExecArray | null;
  if ((x = /^(\d{4})-(\d\d?)-(\d\d?)$/.exec(d))) [y, m, a] = [+x[1], +x[2], +x[3]];
  else if ((x = /^(\d\d?)[/-](\d\d?)(?:[/-](\d{4}|\d\d))?$/.exec(d))) [m, a, y] = [+x[1], +x[2], x[3] ? +x[3] + (x[3].length === 2 ? 2000 : 0) : 0];
  else if ((x = /^([a-z]{3})[a-z]*\.? (\d\d?)(?:,? (\d{4}))?$/i.exec(d))) [m, a, y] = [["jan", "feb", "mar", "apr", "may", "jun", "jul", "aug", "sep", "oct", "nov", "dec"].indexOf(x[1].toLowerCase()) + 1, +x[2], x[3] ? +x[3] : 0];
  else return null;
  const two = (n: number) => String(n).padStart(2, "0"), of = (year: number) => `${year}-${two(m)}-${two(a)}`;
  if (!y) { y = +today.slice(0, 4); if (Date.parse(of(y)) < Date.parse(today) - 180 * 86400_000) y++; }
  let h = hm ? +hm[1] : 0; if (hm?.[3]) h = (h % 12) + (/pm/i.test(hm[3]) ? 12 : 0); const out = of(y) + (hm ? `T${two(h)}:${hm[2]}` : ""); try { at(out); return out; } catch { return null; }
}
type Rows<T> = { rows: T[]; problems: string[] };
function table(text: string, columns: [string, RegExp][], need: string[]): { get: (r: string[], k: string) => string; body: string[][]; head: string[]; problem?: string } {
  const t = cells(text), head = t[0] ?? []; const map = new Map<string, number>(); head.forEach((h, i) => { const c = columns.find(([k, r]) => !map.has(k) && r.test(h)); if (c) map.set(c[0], i); });
  const gone = need.filter(k => !map.has(k)); return { get: (r, k) => (map.has(k) ? r[map.get(k)!] ?? "" : ""), body: t.slice(1, 2001), head, problem: !t.length ? "The list is empty." : gone.length ? `No column for ${gone.join(" or ")} was found. The first row must name the columns.` : t.length > 2001 ? "That is more than 2,000 rows. Split the list." : undefined };
}
export interface ProductIn { line: number; name: string; code: string; ingredients: string; allergens: string[]; given: string[]; ask: string[]; setup: string; speeds: Record<string, number> }
/** Allergens come from their own column when there is one, else from the ingredients. Either way a person confirms them later. */
export function readProducts(text: string, lines: { id: string; name: string }[]): Rows<ProductIn> {
  const t = table(text, [["code", /^(code|sku|item|item (no|number|code).*|product code)$/i], ["ingredients", /ingredient/i], ["allergens", /^(?!.*\b(?:may|free|cross|shared|without|not?)\b).*(?:allergen|contains)/i], ["setup", /set-?up|format|pack|tool|die|mold/i], ["name", /name|product|description/i], ["speed", /^(speed|rate|units?.*(hour|hr|h)|per hour|pcs.*)$/i]], ["name"]); if (t.problem) return { rows: [], problems: [t.problem] };
  const own = lines.map(l => ({ id: l.id, i: t.head.findIndex(h => norm(h) === norm(l.name) || norm(h) === `${norm(l.name)} per hour`) })), rows: ProductIn[] = [], problems: string[] = [], seen = new Set<string>();
  t.body.forEach((r, i) => {
    const line = i + 2, name = t.get(r, "name"), bad = (s: string) => void problems.push(`Row ${line}: ${s}`); if (!name) return bad("no name."); if (name.length > 160) return bad("the name is too long."); if (seen.has(norm(name))) return bad(`${name} is in the list twice.`); seen.add(norm(name));
    const speeds: Record<string, number> = {}, all = t.get(r, "speed"); for (const { id, i: c } of own) { const s = c >= 0 ? r[c] ?? "" : all; if (!s) continue; const v = num(s); if (v === null) return bad(`"${s}" is not a speed.`); if (v) speeds[id] = v; }
    const ingredients = t.get(r, "ingredients").slice(0, 10_000), given = t.get(r, "allergens"), a = readList(given), read = readIngredients(ingredients), keys = new Set([...a.keys, ...read.sure.map(s => s.key)]);
    rows.push({ line, name, code: t.get(r, "code").slice(0, 60), ingredients, allergens: [...keys], given: a.unknown, ask: questions({ ingredients, allergens: [...keys], given: a.unknown }).map(q => `${q.word}: ${q.question}`), setup: t.get(r, "setup").slice(0, 60), speeds });
  });
  return { rows, problems };
}
export interface OrderIn { line: number; number: string; product_id: string; qty: number; due: string; earliest: string | null; customer: string; rush: boolean }
export function readOrders(text: string, products: { id: string; name: string; code: string }[], today: string): Rows<OrderIn> {
  const t = table(text, [["due", /due|need|ship|deliver/i], ["earliest", /earliest|not before|start|ready/i], ["qty", /qty|quant|units|cases|amount|count/i], ["customer", /customer|client|account|ship to/i], ["rush", /rush|urgent|priority/i], ["product", /product|item|sku|description/i], ["number", /order|number|no\.?$|^po$|^#$/i]], ["product", "qty", "due"]); if (t.problem) return { rows: [], problems: [t.problem.replace("qty", "quantity").replace("due", "due date")] };
  const by = new Map<string, string>(); for (const p of products) { by.set(norm(p.name), p.id); if (p.code) by.set(norm(p.code), p.id); } const rows: OrderIn[] = [], problems: string[] = [];
  t.body.forEach((r, i) => {
    const line = i + 2, bad = (s: string) => void problems.push(`Row ${line}: ${s}`), p = t.get(r, "product"), id = by.get(norm(p)), qty = num(t.get(r, "qty")), due = readDate(t.get(r, "due"), today), e = t.get(r, "earliest"), earliest = e ? readDate(e, today) : null;
    if (!p) return bad("no product."); if (!id) return bad(`there is no product called "${p.slice(0, 80)}".`); if (!qty) return bad(`"${t.get(r, "qty")}" is not a quantity.`); if (!due) return bad(`"${t.get(r, "due")}" is not a date.`); if (e && !earliest) return bad(`"${e}" is not a date.`);
    rows.push({ line, number: t.get(r, "number").slice(0, 60), product_id: id, qty, due, earliest, customer: t.get(r, "customer").slice(0, 100), rush: yes(t.get(r, "rush")) });
  });
  return { rows, problems };
}
