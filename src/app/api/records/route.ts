import { day, local, utc } from "@/product/clock";
import { logCsv, logPdf, records } from "@/product/paper";
import { plantOf, When } from "@/product/store";
import { api, download } from "@/server/api";
import { Oops } from "@/server/errors";

/** ?from=2027-01-04&to=2027-01-08&what=pdf, csv or nothing for JSON. Days at the plant, both included. ?id= for one record. */
export const GET = api(async ({ ws, req }) => {
  const q = new URL(req.url).searchParams, plant = plantOf(ws.data), zone = plant.timezone, today = local(new Date(), zone).slice(0, 10), get = (k: string) => { const v = q.get(k); if (!v) return undefined; if (!When.safeParse(v).success || v.length !== 10) throw new Oops(400, "Write the dates as year-month-day."); return v; };
  const from = get("from"), to = get("to"), id = q.get("id") ?? undefined, next = to && new Date(Date.parse(`${to}T00:00:00Z`) + 86400_000).toISOString().slice(0, 10); if (from && to && to < from) throw new Oops(400, "The last day is before the first day.");
  const rows = records(ws.id, { id, from: from && utc(`${from}T00:00`, zone), to: next && utc(`${next}T00:00`, zone) }), what = q.get("what"), name = `cleaning-log-${from ?? "start"}-to-${to ?? today}`, period = id ? "One record" : `${from ? `From ${day(from)}` : "From the start"} to ${day(to ?? today)}, ${(to ?? today).slice(0, 4)}`;
  if (what === "pdf") return download(await logPdf([...rows].reverse(), { shop: ws.name, address: plant.address, zone, period }), `${name}.pdf`, "application/pdf");
  if (what === "csv") return download(new TextEncoder().encode(logCsv([...rows].reverse(), zone)), `${name}.csv`, "text/csv");
  return { records: rows };
});
