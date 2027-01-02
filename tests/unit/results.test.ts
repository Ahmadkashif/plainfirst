import { readFileSync } from "node:fs";
import { expect, test } from "vitest";
import { LABELS, WEEKS } from "@/ui/results";
test("the numbers on the website are the ones in the saved results", () => {
  const weeks = readFileSync("docs/results/weeks-held.txt", "utf8"), read = readFileSync("docs/results/read-held.txt", "utf8");
  expect(weeks).toContain(`${WEEKS.count} weeks`); expect(weeks).toContain(`${WEEKS.orders} orders`);
  for (const [i, name] of ["by due date", "ladder, 1 day", "best by hand", "planner"].entries()) { const row = weeks.split("\n").find(l => l.startsWith(name) && /\d\s+\d/.test(l))!; expect(row.slice(name.length).trim().split(/\s+/).map(Number), name).toEqual(WEEKS.rows[i].slice(1)); }
  expect(read).toContain(`${LABELS.labels} labels, ${LABELS.allergens} allergens`); expect(read).toContain(`asked about ${LABELS.asked}, missed ${LABELS.missed} `); expect(read).toContain(`misses ${LABELS.names} `); expect(read).toContain(`left for a person to settle: ${LABELS.silent}. Labels with something to settle: `); expect(read).toContain(`(${LABELS.open}%)`);
});
