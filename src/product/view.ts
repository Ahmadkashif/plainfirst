/** Small pieces that several pages show. */
import type { Scoped } from "../server/scoped.ts";
import { dayTime, local, span } from "./clock.ts";
import { all, type LineRow, type OrderRow, type PairRow, type TaskRow } from "./store.ts";
import { listNames } from "../engine/allergens.ts";

export const amount = (n: number) => (Math.round(n * 10) / 10).toLocaleString("en-US");
/** The next quarter of an hour at the plant. */
export const nextStart = (zone: string) => local(new Date(Math.ceil((Date.now() + 60_000) / 900_000) * 900_000), zone);
export const ordersOf = (data: Scoped) => new Map(data.list<OrderRow>("customer_order", all).map(o => [o.id, o]));
export const pairsOf = (data: Scoped) => data.list<PairRow>("pair_rule", all);
export function onLine(l: LineRow, name: string | undefined, going: TaskRow | undefined, zone: string): string {
  const since = l.now_since ? ` since ${dayTime(local(l.now_since, zone))}` : "";
  if (going) return `${going.kind === "run" ? `Running ${going.product_name}` : going.kind === "wash" ? "Sanitation" : "Being cleaned"} since ${dayTime(local(going.started_at!, zone))}`;
  const a = JSON.parse(l.now_allergens) as string[]; return l.now_state === "clean" ? `Clean${since}` : l.now_state === "unknown" ? "Nobody has said what is on it" : `${name ?? "A product"} ran last. ${a.length ? `${listNames(a)} may be on the line.` : "It has no allergens."}`;
}
export const cleanText = (minutes: number) => span(minutes);
