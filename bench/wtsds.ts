/**
 * The search on a public scheduling benchmark: Cicirello's 120 cases of one machine, 60 jobs, changeover times that depend on the order.
 * node bench/wtsds.ts <folder with the .instance files> <best.csv> <design|held> [moves]
 * The last five of each group of ten were set aside before the search was written.
 */
import { readFileSync } from "node:fs";
import { search, walk, type Problem } from "../src/engine/search.ts";
const [dir, bestFile, part, moves = "3000000"] = process.argv.slice(2);
const best = new Map(readFileSync(bestFile, "utf8").trim().split(/\r?\n/).slice(1).map(l => l.split(",").slice(0, 2).map(Number) as [number, number]));
let sum = [0, 0, 0, 0], exact = 0, count = 0, gap = 0, gaps = 0; const t0 = performance.now();
for (let id = 1; id <= 120; id++) {
  if (((id - 1) % 10 >= 5) !== (part === "held")) continue;
  const text = readFileSync(`${dir}/wt_sds_${id}.instance`, "utf8"), block = (a: string, b: string) => text.slice(text.indexOf(a) + a.length, text.indexOf(b)).trim().split(/\s+/).map(Number);
  const run = block("Process Times:", "Weights:"), weight = block("Weights:", "Duedates:"), due = block("Duedates:", "Setup Times:"), raw = block("Setup Times:", "End Problem"), n = run.length, clean = new Float64Array((n + 1) * n);
  for (let i = 0; i < raw.length; i += 3) clean[(raw[i] < 0 ? n : raw[i]) * n + raw[i + 1]] = raw[i + 2];
  const q: Problem = { jobs: n, run: [Float64Array.from(run)], clean: [clean], change: [new Float64Array((n + 1) * n)], from: [new Float64Array(n)], due: [Float64Array.from(due)], weight: Float64Array.from(weight), close: [Float64Array.of(Infinity)], wash: [Uint8Array.of(0)], split: [true], price: { miss: 0, late: 1, clean: 0, end: 0 } };
  const order = (s: number[]) => ({ lines: [s], wait: new Uint8Array(n) }), all = Array.from({ length: n }, (_, i) => i), byDue = [...all].sort((a, b) => due[a] - due[b]);
  // the usual rule of thumb: whatever changes over fastest next
  const near: number[] = []; const left = new Set(all); let p = n; while (left.size) { let b = -1; for (const j of left) if (b < 0 || clean[p * n + j] < clean[p * n + b]) b = j; near.push(b); left.delete(b); p = b; }
  const o = search(q, [order(byDue), order(near)], { moves: +moves, seed: id }), opt = best.get(id)!, d = walk(q, order(byDue)).cost, c = walk(q, order(near)).cost;
  sum = [sum[0] + opt, sum[1] + o.cost, sum[2] + d, sum[3] + c]; count++; if (o.cost <= opt) exact++; if (opt > 0) { gap += o.cost / opt - 1; gaps++; }
  if (o.cost < opt) console.log("BELOW the proven best, so something is wrong", id);
  console.log(`${id}: best ${opt}, ours ${o.cost}, by due date ${d}, fastest change next ${c}`);
}
console.log(`${part}: ${count} cases, ${exact} solved to the proven best; mean gap ${(100 * gap / gaps).toFixed(2)}% over ${gaps} cases with a best above zero; totals: best ${sum[0]}, ours ${sum[1]} (+${(100 * (sum[1] / sum[0] - 1)).toFixed(2)}%), by due date ${sum[2]}, fastest change next ${sum[3]}; ${((performance.now() - t0) / 1000 / count).toFixed(1)} s a case`);
