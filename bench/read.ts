/**
 * The ingredient reader on real labels: USDA FoodData Central, branded foods, 29 October 2026.
 * The reader sees the ingredient list only. The answer is the "Contains" statement printed on the same label.
 * node bench/read.ts <design|held>.jsonl [show]
 */
import { readFileSync } from "node:fs";
import { readIngredients } from "../src/engine/read.ts";
const GROUPS = ["milk", "egg", "peanut", "wheat", "soy", "sesame", "nut", "fish", "shellfish"] as const; type G = typeof GROUPS[number];
const SAYS: [RegExp, G][] = [[/\b(milk|dairy)\b/i, "milk"], [/\beggs?\b/i, "egg"], [/\bpeanuts?\b/i, "peanut"], [/\bwheat\b/i, "wheat"], [/\bsoy(a|beans?)?\b/i, "soy"], [/\bsesame\b/i, "sesame"], [/\b(tree ?nuts?|almonds?|walnuts?|pecans?|cashews?|hazelnuts?|pistachios?|macadamias?|brazil nuts?|pine nuts?)\b/i, "nut"], [/(?<!shell ?)\bfish\b|\b(anchov(y|ies)|salmon|tuna|cod|pollock|tilapia)\b/i, "fish"], [/\b(shellfish|crustaceans?|shrimp|crab|lobster)\b/i, "shellfish"]];
// only labels whose statement is nothing but allergen names, after a list whose brackets are closed
const REST = /\b(milk|dairy|eggs?|peanuts?|wheat|soy(a|beans?)?|sesame|tree|nuts?|almonds?|walnuts?|pecans?|cashews?|hazelnuts?|pistachios?|macadamias?|brazil|pine|coconuts?|fish|shellfish|crustaceans?|shrimp|crab|lobster|anchov(y|ies)|salmon|tuna|cod|pollock|tilapia|ingredients?|and|products?|seeds?|gluten)\b/gi;
const simple = (t: string) => GROUPS.filter(g => new RegExp({ nut: "tree nut", shellfish: "shellfish" }[g as string] ?? g, "i").test(t)); // looking for the nine names
let n = 0, clean = 0; const T = Object.fromEntries(GROUPS.map(g => [g, { has: 0, sure: 0, ask: 0, miss: 0, extra: 0, asked: 0, sMiss: 0, sExtra: 0 }])) as Record<G, Record<"has" | "sure" | "ask" | "miss" | "extra" | "asked" | "sMiss" | "sExtra", number>>; let missed = 0, sMissed = 0, quiet = 0, open = 0, words = 0;
for (const line of readFileSync(process.argv[2], "utf8").trim().split("\n")) {
  const d = JSON.parse(line) as { id: string; text: string; says: string };
  if (/may\s*(also)?\s*$/i.test(d.text) || (d.text.match(/[([]/g)?.length ?? 0) !== (d.text.match(/[)\]]/g)?.length ?? 0) || d.says.replace(REST, "").replace(/[\s,.&:;()/*-]/g, "") !== "") continue;
  const says = new Set(SAYS.filter(([re]) => re.test(d.says)).map(s => s[1])); if (/coconut/i.test(d.says) && !/almond|walnut|pecan|cashew|hazelnut|pistachio|macadamia|brazil|pine nut/i.test(d.says)) says.delete("nut"); // coconut is no longer a tree nut in FDA's list
  if (!says.size) continue; n++;
  const r = readIngredients(d.text), sure = new Set(r.sure.map(s => s.key.split(":")[0] as G)), ask = new Set(r.ask.map(a => a.keys[0].split(":")[0] as G)), s = new Set(simple(d.text)); let bad = false, sBad = false;
  for (const g of GROUPS) { const t = T[g]; if (says.has(g)) { t.has++; if (sure.has(g)) t.sure++; else if (ask.has(g)) t.ask++; else { t.miss++; bad = true; if (!r.unknown.length && !r.ask.length) quiet++; if (process.argv[3] === g) console.log("MISS", d.id, "|", d.text.slice(0, 900), "|| says", d.says); } if (!s.has(g)) { t.sMiss++; sBad = true; } } else { if (sure.has(g)) { t.extra++; if (process.argv[3] === `x${g}`) console.log("EXTRA", r.sure.filter(q => q.key.startsWith(g)).map(q => q.word), "|", d.text.slice(0, 300), "|| says", d.says); } else if (ask.has(g)) t.asked++; if (s.has(g)) t.sExtra++; } }
  words += r.unknown.length + r.ask.length; if (r.unknown.length + r.ask.length) open++;
  if (!bad) clean++; if (bad) missed++; if (sBad) sMissed++;
}
console.log("allergen   on label  read  asked  missed | not on label: read  asked | nine names only: missed  extra");
for (const g of GROUPS) { const t = T[g]; console.log(`${g.padEnd(10)} ${String(t.has).padStart(8)} ${String(t.sure).padStart(5)} ${String(t.ask).padStart(6)} ${String(t.miss).padStart(7)} | ${String(t.extra).padStart(18)} ${String(t.asked).padStart(6)} | ${String(t.sMiss).padStart(23)} ${String(t.sExtra).padStart(6)}`); }
const all = Object.values(T), sum = (k: keyof typeof T.milk) => all.reduce((s, t) => s + t[k], 0);
console.log(`${n} labels, ${sum("has")} allergens: read ${sum("sure")}, asked about ${sum("ask")}, missed ${sum("miss")} (${(100 * sum("miss") / sum("has")).toFixed(2)}%). Looking for the nine names misses ${sum("sMiss")} (${(100 * sum("sMiss") / sum("has")).toFixed(2)}%). Labels with a miss: ${missed} (${(100 * missed / n).toFixed(1)}%), nine names ${sMissed} (${(100 * sMissed / n).toFixed(1)}%)`);
console.log(`Missed allergens on a label where nothing was left for a person to settle: ${quiet}. Labels with something to settle: ${open} (${(100 * open / n).toFixed(0)}%), ${(words / open).toFixed(1)} each`);
