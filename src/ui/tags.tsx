import { nameOf } from "@/engine/allergens";
const SHORT: Record<string, string> = { milk: "Mi", egg: "Eg", peanut: "Pn", wheat: "Wh", soy: "So", sesame: "Se", nut: "Tn", fish: "Fi", shellfish: "Sh", own: "+" };
export const groupOf = (key: string) => key.split(":")[0];
/** Two letters and a colour for each allergen, always with its name for a reader. */
export function Tags({ keys, names, none = "No allergens" }: { keys: string[]; names?: boolean; none?: string }) {
  if (!keys.length) return <span className="tags"><span className="free">{none}</span></span>;
  return <span className="tags">{keys.map(k => <span key={k} className="tag" data-a={groupOf(k)} title={nameOf(k)}><b aria-hidden="true">{SHORT[groupOf(k)] ?? "+"}</b><span className={names ? undefined : "sr"}>{nameOf(k)}{names ? "" : " "}</span></span>)}</span>;
}
