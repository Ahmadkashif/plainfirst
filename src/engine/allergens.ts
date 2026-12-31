import rules from "../../rules/us-allergens.json" with { type: "json" };
/**
 * An allergen is a short key: "milk", "nut:almond", "fish:cod", or "own:mustard" for one that the plant adds itself.
 * Tree nuts, fish and shellfish are kept by kind, because the law names them by kind and almond is no cover for walnut.
 */
export { rules };
export interface Allergen { key: string; name: string; group: string }
const slug = (s: string) => s.toLowerCase().normalize("NFKD").replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
export const ALLERGENS: Allergen[] = [
  ...rules.allergens.map(a => ({ key: a.id, name: a.name, group: "" })),
  ...rules.groups.flatMap(g => g.kinds.map(k => ({ key: `${g.id}:${slug(k)}`, name: k, group: g.name }))),
];
const names = new Map(ALLERGENS.map(a => [a.key, a.name]));
/** "mustard" becomes the plant's own allergen. A kind of nut, fish or shellfish that isn't in the list keeps its group. */
export const ownKey = (name: string, group = "own") => { const s = slug(name).slice(0, 40); if (!s) throw new Error("Write the name of the allergen."); return ALLERGENS.find(a => a.name.toLowerCase() === name.trim().toLowerCase())?.key ?? `${group}:${s}`; };
export const isKey = (k: string) => names.has(k) || /^(own|fish|shellfish):[a-z0-9-]{1,40}$/.test(k);
export const nameOf = (k: string) => names.get(k) ?? (s => s.charAt(0).toUpperCase() + s.slice(1))(k.slice(k.indexOf(":") + 1).replaceAll("-", " "));
export const listNames = (ks: Iterable<string>) => { const n = [...ks].map(nameOf).map((s, i) => (i ? s.toLowerCase() : s)); return n.length < 3 ? n.join(" and ") : `${n.slice(0, -1).join(", ")} and ${n.at(-1)}`; };

/** What the line may still carry from the last product and the next one must not contain. If this isn't empty, the line needs a full clean. */
export const leaving = (last: readonly string[], next: readonly string[]) => last.filter(a => !next.includes(a));
