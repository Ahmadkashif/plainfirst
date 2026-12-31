import { z } from "zod";
import type { LineRow } from "@/product/store";
import { visitor } from "@/server/api";

/** A word from the line to the planner. It is the only thing a line screen can change. */
export const POST = visitor<LineRow>("line", async ({ visit, body }) => {
  const { note } = await body(z.object({ note: z.string().trim().min(1, "Write a message").max(300) })), old = visit.row.floor_note;
  visit.update({ floor_note: note, floor_note_at: new Date().toISOString() }); visit.record("Line screen", "line.note", visit.row.name, old, note);
});
