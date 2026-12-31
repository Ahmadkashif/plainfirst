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
