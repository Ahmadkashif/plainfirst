import { db } from "@/server/db";
import { pdf, type Person, upload } from "./helpers";
import { addLine, addOrder, addProduct, desserts } from "./plant";

/**
 * One line for each address with an id in it. `make` creates the thing as its owner and returns its address.
 * The isolation test tries every method on it from another workspace. A route that is missing here fails the test.
 */
const clear = (p: Person) => void db().prepare("delete from line where workspace_id = ? and id not in (select line_id from task)").run(p.ws);
const planned = async (p: Person) => { clear(p); db().prepare("delete from plan where workspace_id = ?").run(p.ws); db().prepare("delete from customer_order where workspace_id = ?").run(p.ws); db().prepare("delete from line where workspace_id = ?").run(p.ws); return desserts(p, "SECRET-A "); };
export const cases: Record<string, { make: (p: Person) => Promise<string>; change?: unknown }> = {
  "/api/files/[id]": { make: async (p) => `/api/files/${(await p.ok("POST", "/api/files", upload("secret.pdf", pdf))).file.id}` },
  "/api/lines/[id]": { make: async (p) => `/api/lines/${await addLine(p, "SECRET-A line")}`, change: { name: "stolen" } },
  "/api/products/[id]": { make: async (p) => { clear(p); return `/api/products/${await addProduct(p, await addLine(p), "SECRET-A cake", ["egg"])}`; }, change: { name: "stolen", allergens: [] } },
  "/api/orders/[id]": { make: async (p) => { clear(p); return `/api/orders/${await addOrder(p, await addProduct(p, await addLine(p), "SECRET-A pie", []))}`; }, change: { qty: 1 } },
  "/api/pairs/[id]": { make: async (p) => { clear(p); const l = await addLine(p), a = await addProduct(p, l, "SECRET-A one", []), b = await addProduct(p, l, "SECRET-A two", []); return `/api/pairs/${(await p.ok("POST", "/api/pairs", { from_product: a, to_product: b })).pair.id}`; } },
  "/api/plans/[id]": { make: async (p) => `/api/plans/${(await planned(p)).plan}`, change: { do: "issue" } },
  "/api/plans/[id]/file": { make: async (p) => `/api/plans/${(await planned(p)).plan}/file?what=csv` },
  "/api/tasks/[id]": { make: async (p) => { const { plan } = await planned(p); await p.ok("PATCH", `/api/plans/${plan}`, { do: "issue" }); return `/api/tasks/${(db().prepare("select id from task where plan_id = ? order by seq").get(plan) as { id: string }).id}`; }, change: { do: "start" } },
};

/** Routes that do not need a workspace. Everything else must answer 401 to a stranger. */
export const open = ["/api/auth/[...all]", "/api/health", "/api/sample", "/api/billing/webhook", "/api/shared/[token]", "/api/contact"];
