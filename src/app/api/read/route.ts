import { z } from "zod";
import { readIngredients } from "@/engine/read";
import { api } from "@/server/api";

export const POST = api(async ({ body }) => readIngredients((await body(z.object({ text: z.string().max(10_000, "That is too long for one product") }))).text));
