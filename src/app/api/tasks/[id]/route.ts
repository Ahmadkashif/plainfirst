import { z } from "zod";
import { Finish, finishRun, recordTry, review, skipRun, startClean, startRun, Try, undo } from "@/product/floor";
import { plantOf, type TaskRow } from "@/product/store";
import { api } from "@/server/api";
import { db } from "@/server/db";
import { Oops } from "@/server/errors";

const Step = z.discriminatedUnion("do", [z.object({ do: z.literal("start") }), z.object({ do: z.literal("undo") }), Finish.extend({ do: z.literal("finish") }), z.object({ do: z.literal("skip"), note: z.string().trim().min(1, "Write why it is skipped").max(1000) }), Try.extend({ do: z.literal("record") }), z.object({ do: z.literal("done") }), z.object({ do: z.literal("review"), note: z.string().trim().max(1000).default("") })]);
export const POST = api(async ({ ws, params, body }) => {
  const t = ws.data.get<TaskRow>("task", params.id, "That step"), g = await body(Step);
  switch (g.do) {
    case "start": return { task: t.kind === "run" ? startRun(ws, t.id) : startClean(ws, t.id) };
    case "undo": return { task: undo(ws, t.id) };
    case "finish": return { task: finishRun(ws, t.id, g) };
    case "skip": return { task: skipRun(ws, t.id, g.note) };
    case "record": return recordTry(ws, t.id, g);
    case "done": // small changes are one press
      if (t.kind !== "quick" && t.kind !== "setup") throw new Oops(400, "This clean needs a full record."); return db().transaction(() => { if (t.status !== "going") startClean(ws, t.id); return recordTry(ws, t.id, Try.parse({})); })();
    case "review": return { task: review(ws, t.id, g.note, JSON.parse(plantOf(ws.data).reviewers)) };
  }
});
