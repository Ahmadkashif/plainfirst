import { schedulePdf, scheduleCsv } from "@/product/paper";
import { plantOf, type PlanRow } from "@/product/store";
import { api, download } from "@/server/api";
import { Oops } from "@/server/errors";

/** ?what=pdf or csv */
export const GET = api(async ({ ws, params, req }) => {
  const p = ws.data.get<PlanRow>("plan", params.id, "That plan"), what = new URL(req.url).searchParams.get("what"), name = `running-order-plan-${p.number}`;
  if (what === "pdf") return download(await schedulePdf(p, ws.name, plantOf(ws.data).timezone), `${name}.pdf`, "application/pdf");
  if (what === "csv") return download(new TextEncoder().encode(scheduleCsv(p)), `${name}.csv`, "text/csv");
  throw new Oops(400, "Choose pdf or csv.");
});
