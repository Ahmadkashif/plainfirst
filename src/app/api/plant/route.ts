import { z } from "zod";
import { ZONES } from "@/product/clock";
import { plantOf } from "@/product/store";
import { api } from "@/server/api";
import { db } from "@/server/db";
import { Oops } from "@/server/errors";

const Change = z.object({ timezone: z.string().refine(t => ZONES.some(z => z[0] === t), "Choose a time zone from the list"), address: z.string().trim().max(300), reviewers: z.array(z.string()).max(50) }).partial();
export const GET = api(({ ws }) => { const p = plantOf(ws.data); return { plant: { timezone: p.timezone, address: p.address, reviewers: JSON.parse(p.reviewers) } }; });
export const PATCH = api(async ({ ws, body }) => {
  const c = await body(Change), old = plantOf(ws.data);
  for (const u of c.reviewers ?? []) if (!db().prepare("select 1 from member where organizationId = ? and userId = ?").get(ws.id, u)) throw new Oops(400, "That person isn't in this workspace.");
  ws.data.update("plant", old.id, c); ws.record("plant.changed", undefined, { timezone: old.timezone, address: old.address, reviewers: JSON.parse(old.reviewers).length }, { ...c, ...(c.reviewers ? { reviewers: c.reviewers.length } : {}) });
}, { owner: true });
