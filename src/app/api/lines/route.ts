import { Line, linesOf, type LineRow } from "@/product/store";
import { api } from "@/server/api";
import { assertRoom } from "@/server/plans";

export const GET = api(({ ws }) => ({ lines: linesOf(ws.data) }));
export const POST = api(async ({ ws, body }) => {
  const g = await body(Line); assertRoom(ws.id, "lines");
  const line = ws.data.insert<LineRow>("line", { ...g }); ws.record("line.added", line.name); return { line };
});
