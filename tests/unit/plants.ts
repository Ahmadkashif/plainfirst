import { rng } from "../../src/engine/search.ts";
import type { Input, Line, OrderIn, Product } from "../../src/engine/plan.ts";
/** A made-up plant, different for each seed: one to three lines, odd shifts, sanitation on some days, some orders with a start date. */
export function plant(seed: number, size: { orders?: number; lines?: number } = {}): Input {
  const r = rng(seed), pick = <T>(a: T[]) => a[(r() * a.length) | 0], many = size.lines ?? 1 + ((r() * 3) | 0), all = ["milk", "egg", "soy", "wheat", "nut:almond", "nut:walnut", "own:mustard"];
  const products: Product[] = Array.from({ length: 3 + ((r() * 7) | 0) }, (_, i) => ({ id: `p${i}`, name: `Product ${i}`, allergens: all.filter(() => r() < 0.35), setup: pick(["bag", "box", "bag"]), cleanBefore: r() < 0.08, speed: {} as Record<string, number> }));
  const lines: Line[] = Array.from({ length: many }, (_, i) => {
    const kind = pick(["day", "two", "night", "round"]), h: [number, number] = kind === "day" ? [480, 1020] : kind === "two" ? [360, 1320] : kind === "night" ? [1080, 1800] : [0, 1440], wash = [0, 1, 2, 3, 4, 5, 6].map(d => kind !== "round" && (d === 5 || r() < 0.2));
    return { id: `l${i}`, name: `Line ${i}`, hours: [0, 1, 2, 3, 4, 5, 6].map(d => (d === 0 || (d === 6 && kind !== "round") ? null : h)), washes: wash, washMinutes: 180, fullClean: 60 + ((r() * 180) | 0), quickClean: (r() * 40) | 0, setupChange: pick([0, 15, 30]), overnight: r() < 0.7, now: pick<Line["now"]>(["clean", "unknown", { product: pick(products).id }]), closed: r() < 0.2 ? ["2027-03-03"] : [], ...(r() < 0.2 ? { freeFrom: "2027-03-01T13:30" } : {}) };
  });
  for (const p of products) { for (const l of lines) if (r() < 0.8) p.speed[l.id] = 100 + ((r() * 900) | 0); if (!Object.keys(p.speed).length) p.speed[lines[0].id] = 300; }
  const orders: OrderIn[] = Array.from({ length: size.orders ?? 4 + ((r() * 20) | 0) }, (_, i) => { const p = pick(products), slow = Math.min(...Object.values(p.speed)); return { id: `o${i}`, product: p.id, qty: Math.ceil(slow * (0.3 + r() * 5)), due: `2027-03-0${1 + ((r() * 7) | 0)}`, ...(r() < 0.15 ? { from: `2027-03-0${1 + ((r() * 3) | 0)}` } : {}), rush: r() < 0.1 }; });
  return { start: "2027-03-01", lines, products, orders, pairs: r() < 0.3 ? [{ from: "p0", to: "p1", full: r() < 0.5, minutes: r() < 0.5 ? 45 : null }] : [] };
}
