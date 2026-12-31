import { expect, test } from "vitest";
import { pdfText } from "../pdf";
import { Browser, signUp } from "./helpers";
import { desserts } from "./plant";
const bytes = async (r: Response) => new Uint8Array(await r.arrayBuffer());

test("the printed running order says what to run, when, and what to wash off", async () => {
  const p = await signUp("Pia Foods"), { plan } = await desserts(p), r = await p.call("GET", `/api/plans/${plan}/file?what=pdf`); expect(r.headers.get("content-type")).toBe("application/pdf");
  const all = (await pdfText(await bytes(r))).join("\n"); for (const w of ["Sorbet", "Ice cream", "Custard with almonds", "Line 1", "1,200"]) expect(all).toContain(w); expect(all).not.toMatch(/\ufffd|\?\d|undefined|NaN/);
  expect(all.indexOf("Sorbet")).toBeLessThan(all.indexOf("Custard with almonds"));
  const csv = await (await p.call("GET", `/api/plans/${plan}/file?what=csv`)).text(), rows = csv.trim().split(/\r?\n/); expect(rows.length).toBeGreaterThan(4); expect(csv).toContain("Sorbet");
});
test("the printed cleaning log has the plant, people, results, both tries and the lots", async () => {
  const s = new Browser(); await s.ok("POST", "/api/sample"); const pages = await pdfText(await bytes(await s.call("GET", "/api/records?what=pdf"))), all = pages.join("\n");
  for (const w of ["100 Example Road, Springfield", "Sample sanitation lead", "Sample food safety lead", "under 30 RLU"]) expect(all).toContain(w); expect(all).toMatch(/L3\d\d/); expect(all).toMatch(/not pass/i); expect(all).not.toMatch(/\ufffd|undefined|NaN/);
  const csv = await (await s.call("GET", "/api/records?what=csv")).text(); expect(csv).toContain("Sample sanitation lead"); expect(csv).not.toMatch(/undefined|NaN/);
});
test("names in other alphabets don't stop the printing, and a formula can't get into a table", async () => {
  const p = await signUp("Zoë"), { addLine, addOrder, addProduct } = await import("./plant"), l = await addLine(p, "=1+1"); await p.ok("PATCH", `/api/lines/${l}`, { now: "clean" });
  await addOrder(p, await addProduct(p, l, "Crème brûlée 酱油", ["milk"])); const { plan } = await p.ok("POST", "/api/plans", { start: "2027-03-01T06:00" });
  const all = (await pdfText(await bytes(await p.call("GET", `/api/plans/${plan.id}/file?what=pdf`)))).join("\n"); expect(all).toContain("Crème brûlée");
  expect(await (await p.call("GET", `/api/plans/${plan.id}/file?what=csv`)).text()).not.toMatch(/(^|,)"?=1/m);
});
