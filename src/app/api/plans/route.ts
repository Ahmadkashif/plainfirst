import { z } from "zod";
import { makePlan } from "@/product/planner";
import { all, type PlanRow, When } from "@/product/store";
import { api } from "@/server/api";

const short = ({ id, number, status, start, made_by, issued_by, issued_at, created_at }: PlanRow) => ({ id, number, status, start, made_by, issued_by, issued_at, created_at });
export const GET = api(({ ws }) => ({ plans: ws.data.list<PlanRow>("plan", { order: "number", desc: true, ...all }).map(short) }));
export const POST = api(async ({ ws, body }) => { const g = await body(z.object({ start: When, until: z.iso.date().nullish().or(z.literal("")) })); return { plan: short(await makePlan(ws, { start: g.start, until: g.until || undefined })) }; });
