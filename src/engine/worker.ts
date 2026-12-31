/** Makes one plan away from the web server's thread. */
import { parentPort, workerData } from "node:worker_threads";
import { faults } from "./check.ts";
import { byDueDate, byLadder, suggest, type Input, type Plan } from "./plan.ts";

export interface Made { suggested: Plan; byDue: Plan; byLadder: Plan }
export function make(input: Input): Made {
  const out: Made = { suggested: suggest(input, { ms: 20_000 }), byDue: byDueDate(input), byLadder: byLadder(input) };
  // a second look by code that knows nothing of how the plan was made
  for (const p of Object.values(out)) { const f = faults(input, p); if (f.length) throw new Error(`FAULT ${f.join("; ")}`); }
  return out;
}
if (parentPort) try { parentPort.postMessage({ made: make(workerData as Input) }); } catch (e) { parentPort.postMessage({ error: (e as Error).message }); }
