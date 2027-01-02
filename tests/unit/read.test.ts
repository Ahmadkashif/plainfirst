import { expect, test } from "vitest";
import { readIngredients, readList } from "../../src/engine/read.ts";
const sure = (t: string) => readIngredients(t).sure.map(s => s.key).sort(), asks = (t: string) => readIngredients(t).ask.map(a => a.group);

test("reads allergens from the words on a label", () => {
  expect(sure("Enriched flour (wheat flour, niacin), butter (cream, salt), egg whites, soy lecithin, tahini")).toEqual(["egg", "milk", "sesame", "soy", "wheat"]);
  expect(sure("Sodium caseinate, whey powder")).toEqual(["milk"]); expect(sure("Anchovies, shrimp")).toEqual(["fish:anchovy", "shellfish:shrimp"]);
  expect(sure("Almonds, black walnuts")).toEqual(["nut:almond", "nut:black-walnut"]);
});
test.each(["Coconut milk, cocoa butter, cream of tartar", "Oat milk, peanut-free sunflower butter", "Rice flour, corn starch, buckwheat flour", "Eggplant, butternut squash, butter beans", "Vegan cheese (coconut oil, potato starch)", "Milk-free, egg-free, soy free chips (potato, salt)", "Sunflower lecithin, coconut cream, nutmeg"])("does not invent an allergen: %s", t => expect(sure(t)).toEqual([]));
test("asks instead of guessing", () => {
  expect(asks("Soybean oil, salt")).toContain("Soy"); expect(sure("Soybean oil, salt")).toEqual([]);
  expect(asks("Vegetable oil (corn, soybean), salt")).toContain("Soy"); expect(asks("Flour, water")).toContain("Wheat"); expect(asks("Mixed nuts, salt")).toContain("Tree nuts"); expect(asks("Fish sauce")).toContain("Fish");
});
test("a 'may contain' line is kept apart and does not hide what follows it", () => {
  const r = readIngredients("Crackermeal [wheat flour, may contain guar gum], whey, soy protein. May contain peanuts.");
  expect(r.sure.map(s => s.key).sort()).toEqual(["milk", "soy", "wheat"]); expect(r.may).toContain("peanuts");
});
test("reads a typed list and hands back what it doesn't know", () => {
  expect(readList("Contains: Milk, Soy and Almonds.").keys.sort()).toEqual(["milk", "nut:almond", "soy"]); expect(readList("none")).toEqual({ keys: [], unknown: [] }); expect(readList("milk, celery").unknown).toEqual(["celery"]);
});
test("long or hostile text is quick", () => { const t = performance.now(); readIngredients("soybean, corn, ".repeat(5000)); readIngredients("may contain (".repeat(4000)); readIngredients("vegetable oil (".repeat(4000)); expect(performance.now() - t).toBeLessThan(2000); });

const unknown = (t: string) => readIngredients(t).unknown, asked = (t: string) => readIngredients(t).ask.flatMap(a => a.keys);
test("a claim covers its own words, not the ingredients after it", () => {
  expect(sure("Oats, no added sugar, wheat flour, milk powder")).toEqual(["milk", "wheat"]);
  expect(asked("Dates, rice, may contain tree nuts, peanut butter, salt")).toEqual(["peanut"]); expect(sure("Dates, rice, may contain tree nuts, peanut butter, salt")).toEqual([]);
  expect(asked("Rice, free from milk, eggs, wheat")).toEqual(["egg", "wheat"]); expect(asked("Oats, without salt, wheat flour, butter").sort()).toEqual(["milk", "wheat"]); expect(asked("Rice, contains no milk, soy flour")).toContain("soy");
  expect(sure("Rice, no preservatives, wheat flour")).toEqual(["wheat"]); expect(asked("no added sugar milk chocolate")).toContain("milk");
  expect(asked("Mustard, free from milk and wheat flour")).toContain("wheat"); expect(asked("Rice, packed in a plant that handles nuts, sesame paste")).toContain("sesame");
  // in brackets the claim ends with the bracket
  expect(sure("Crackers (rice, free from milk), butter")).toEqual(["milk"]);
});
test("a claim in a sentence of its own covers its whole list", () => {
  for (const t of ["Rice, salt. May contain milk, wheat and soy.", "Rice, salt. Contains no milk, eggs or nuts.", "Rice, salt. Made in a facility that also processes peanuts, tree nuts, milk."]) { const r = readIngredients(t); expect([r.sure, r.ask, r.unknown], t).toEqual([[], [], []]); expect(r.may, t).not.toBe(""); }
  expect(asked("Rice, salt. May contain milk, peanut butter")).toContain("peanut"); expect(sure("Rice. May contain nuts. Butter")).toEqual(["milk"]); expect(sure("Contains no more than 2% milk, salt")).toEqual(["milk"]);
  expect(asked("Rice, vegan mayonnaise")).toContain("egg"); expect(sure("Rice, vegan mayonnaise")).toEqual([]);
});
test.each(["wheatgerm", "wholewheat", "phyllo", "udon", "ramen", "orzo", "atta", "soyabean flour", "halloumi", "burrata", "labneh", "skyr", "creme fraiche", "crème fraîche", "za'atar", "dukkah", "everything bagel seasoning", "arachis oil", "satay sauce", "herring", "catfish", "swordfish", "snapper", "perch"])("%s is read or asked about", w => { const r = readIngredients(`Rice, ${w}, salt`); expect(r.sure.length + r.ask.length).toBeGreaterThan(0); });
test.each(["zorblat", "leche", "牛奶", "seasoning", "natural flavor", "starch", "vegetable oil", "E322", "mystery powder", "wheet flour"])("what it doesn't know is shown, never skipped: %s", w => { const r = readIngredients(`Rice, ${w}, salt`); expect([...r.unknown, ...r.ask.map(a => a.word)].join()).not.toBe(""); });
test("plain lists leave nothing open", () => {
  for (const t of ["Rice, salt", "Corn, sunflower oil, sea salt", "Corn meal, canola oil, salt", "Peanuts, sugar", "Wheat flour, butter, sugar", "Rice, cheddar cheese (milk, salt, cultures, enzymes)", "Sesame seeds, rice syrup, salt", "Vegetable oil (palm, canola), corn starch", "Almonds, roasted, salted"]) { const r = readIngredients(t); expect([r.unknown, r.ask], t).toEqual([[], []]); }
  expect(unknown("Seasoning (salt, onion powder, spices)")).toEqual([]); expect(unknown("Seasoning (salt, zorblat)")).toEqual(["zorblat"]);
});
test("every doubtful word is asked about, not only the first of its kind", () => { expect(readIngredients("Rice, pasta, bread crumbs").ask.filter(a => a.group === "Wheat").map(a => a.word)).toEqual(["pasta", "bread crumbs"]); });
test("mahi-mahi is one fish, however it is written", () => { for (const w of ["mahi-mahi", "mahi mahi", "mahimahi", "mahi"]) expect(sure(`${w}, salt`), w).toEqual(["fish:mahi-mahi"]); });
