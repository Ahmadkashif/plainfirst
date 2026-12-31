import { db } from "../server/db.ts";
import { scoped } from "../server/scoped.ts";

/** How to count each limit of your own in product.config.ts. "members" and "storageMb" are counted by the kit. */
export const counters: Record<string, (workspaceId: string) => number> = {
  lines: (id) => scoped(id).count("line"),
  products: (id) => (db().prepare("select count(*) n from product where workspace_id = ? and retired = 0").get(id) as { n: number }).n,
};
