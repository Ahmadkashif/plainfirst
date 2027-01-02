/** What a person still has to settle about a product before its allergens can be confirmed. */
import { nameOf } from "../engine/allergens.ts";
import { readIngredients } from "../engine/read.ts";

export interface Question { /** The same question keeps the same id, so an answer stays with its words. */ id: string; word: string; question: string; /** The likely answers. Empty means any allergen. */ keys: string[] }
export type Answer = { key: string; by: string; at: string };
type Given = { ingredients: string; allergens: string[]; given?: string[]; settled?: Record<string, { key: string }> };

export function questions({ ingredients, allergens, given = [], settled = {} }: Given): Question[] {
  const r = readIngredients(ingredients), has = new Set(allergens), out: Question[] = [];
  for (const u of r.unknown) out.push({ id: `unknown|${u}`, word: u, question: "We don't know what this is made of. Does it have an allergen in it?", keys: [] });
  // a single allergen that is ticked already needs no answer
  for (const a of r.ask) if (a.keys.length > 1 || !has.has(a.keys[0])) out.push({ id: `${a.group}|${a.word}`, word: a.word, question: a.question, keys: a.keys });
  for (const s of r.sure) if (!has.has(s.key)) out.push({ id: `left out|${s.key}`, word: s.word, question: `The ingredients name it, but ${nameOf(s.key).toLowerCase()} is not ticked. Is it in the product?`, keys: [s.key] });
  for (const w of given) out.push({ id: `column|${w}`, word: w, question: "This is in the allergen column, and we don't know it. Which allergen is it?", keys: [] });
  if (!r.items && !has.size) out.push({ id: "nothing|", word: "No ingredients", question: "There is no ingredient to read. Does this product have an allergen in it?", keys: [] });
  // an answer counts while the allergen it names is still ticked
  return out.filter(q => { const a = Object.hasOwn(settled, q.id) ? settled[q.id] : undefined; return !a || (a.key !== "" && !has.has(a.key)); });
}
type Row = { ingredients: string; allergens: string; given: string; settled: string };
export const openOf = (p: Row) => questions({ ingredients: p.ingredients, allergens: JSON.parse(p.allergens), given: JSON.parse(p.given), settled: JSON.parse(p.settled) });
/** A named person has checked the allergens, and no word is left open. Only then can a product be planned or read "no allergens". */
export const checked = (p: Row & { confirmed_at: string | null }) => !!p.confirmed_at && !openOf(p).length;
