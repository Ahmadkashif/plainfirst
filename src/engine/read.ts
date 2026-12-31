/**
 * Suggests allergens from an ingredient list. It never decides: a person confirms each product.
 * "sure" are words that name an allergen or a food made from it. "ask" are words that often hide one, each with the question to settle.
 * What each allergen covers follows FDA's labelling guidance, edition 5 (see rules/us-allergens.json).
 */
import { ALLERGENS, ownKey } from "./allergens.ts";
export interface Found { key: string; word: string }
export interface Ask { group: string; word: string; question: string; keys: string[] }
export interface Reading { sure: Found[]; ask: Ask[]; /** "may contain" text, kept apart: it is about the plant, not the recipe. */ may: string }

const NOT_MILK = "coconut|almond|oat|soy|soya|rice|cashew|hemp|pea|macadamia|nut|flax|walnut|hazelnut|vegan|plant|non-?dairy|dairy[- ]?free|imitation";
const NUT: [string, string][] = [["black walnuts?", "nut:black-walnut"], ["california walnuts?", "nut:california-walnut"], ["(?<!black )(?<!california )(?<!japanese )walnuts?", "nut:walnut"], ["almonds?|marzipan|amaretti|frangipane", "nut:almond"], ["brazil ?nuts?", "nut:brazil-nut"], ["cashews?", "nut:cashew"], ["hazel ?nuts?|filberts?|gianduja|gianduia", "nut:hazelnut"], ["heart ?nuts?|japanese walnuts?", "nut:heartnut"], ["macadamias?", "nut:macadamia-nut"], ["pecans?", "nut:pecan"], ["pine ?nuts?|pignolias?|pignolis?|pi[nñ]on(?: nuts?)?|pinyons?", "nut:pine-nut"], ["pistachios?", "nut:pistachio"]];
const SURE: [string, string][] = [
  [`(?<!(?:${NOT_MILK})[- ])(?:butter|skim|condensed |goat(?:'s)? |sheep(?:'s)? )?milk(?: ?fats?| ?solids?| proteins?)?(?! ?thistle| ?weed| of magnesia)`, "milk"],
  ["whey|casein(?:ates?)?|caseinates?|lactose|lactalbumin|lactoglobulin|lactoferrin|yogh?urts?|kefir|ghee|curds?|quark|dulce de leche|half (?:and|&|n) half|butter ?fat|butter ?oil|butter ?scotch chips|custard|recaldent", "milk"],
  [`(?<!(?:${NOT_MILK})[- ])(?<!bean )(?:cheeses?|cheddar|mozzarella|parmesan|parmigiano|ricotta|romano|provolone|gouda|feta|asiago|gruyere|mascarpone|paneer|queso|brie|monterey jack|pepper jack|colby|havarti|gorgonzola|fontina|manchego|pecorino|swiss cheese|blue cheese)`, "milk"],
  [`(?<!(?:peanut|cocoa|coco|shea|almond|cashew|nut|apple|seed|sunflower|mango|soy|kokum|pumpkin|hazelnut|pistachio|walnut|pecan|macadamia|sesame|cookie|vegan|illipe|sal|avocado) ?)butters?(?! ?(?:beans?|nut|cup|lettuce|fly|flavou?r|squash|milk))`, "milk"],
  [`(?<!(?:${NOT_MILK}|butter)[- ])(?:ice |sour |whipping |heavy |light )?creams?(?! of (?:tartar|coconut|wheat|rice|tarter)|ed coconut|ed corn)`, "milk"],
  ["(?:whole |dried |liquid |powdered |hard[- ]boiled )?eggs?(?! ?plant|[- ]free| replacer| substitute| fruit)(?: ?(?:whites?|yolks?))?|egg ?nog|(?<!lact)albumen|ovalbumin|mayonnaise|mayo|meringue|aioli|lysozyme", "egg"],
  ["(?<!buck)(?<!buck )wheat(?![- ]free| ?grass)|semolina|durum|spelt|farro|emmer|einkorn|kamut|khorasan|triticale|bulgh?ur|couscous|seitan|graham|farina|panko|freekeh|matzoh?|matzah", "wheat"],
  ["enriched (?:unbleached |bleached |white |bromated )*flour|(?:unbleached|bleached|bromated|all[- ]purpose|self[- ]rising|bread|cake|pastry) (?:\\w+ ){0,2}flour", "wheat"],
  ["soy(?:a|beans?)?(?! ?bean)(?!(?:a|beans?)? (?:oil|shortening|wax|free))(?![- ]free)|tofu|tempeh|miso|edamame|tamari|natto|shoyu|okara|yuba", "soy"],
  ["sesame(?![- ]free)|tahini|tahina|benne seeds?|gingelly|halva|halvah|gomasio", "sesame"],
  ["(?:pea ?nuts?|ground ?nuts?|monkey nuts?|arachis)(?!s? oil)(?![- ]free)", "peanut"],
  ...NUT,
  ["anchov(?:y|ies)|anchoveta", "fish:anchovy"], ["(?:sea )?bass", "fish:bass"], ["cod(?:fish)?(?! ?liver oil)", "fish:cod"], ["flounders?", "fish:flounder"], ["groupers?", "fish:grouper"], ["haddocks?", "fish:haddock"], ["halibuts?", "fish:halibut"], ["mackerels?", "fish:mackerel"], ["(?:alaska )?pollocks?", "fish:pollock"], ["salmons?|lox", "fish:salmon"], ["sardines?", "fish:sardine"], ["tilapias?", "fish:tilapia"], ["trouts?", "fish:trout"], ["tunas?|bonito|albacore|skipjack|katsuobushi", "fish:tuna"],
  ["(?<!imitation )crabs?(?! ?apples?)(?: ?meat)?", "shellfish:crab"], ["cr[ae][yw] ?fish", "shellfish:crayfish"], ["krill", "shellfish:krill"], ["lobsters?|langoustines?|langostinos?", "shellfish:lobster"], ["shrimps?|prawns?", "shellfish:shrimp"],
];
const nuts = ALLERGENS.filter(a => a.key.startsWith("nut:")).map(a => a.key), fish = ALLERGENS.filter(a => a.key.startsWith("fish:")).map(a => a.key), shell = ALLERGENS.filter(a => a.key.startsWith("shellfish:")).map(a => a.key);
const ASK: [string, string, string, string[]][] = [
  ["soy ?beans? oil|soya? oil|soy ?bean shortening|vegetable (?:oil|shortening)[^.;]{0,40}soy(?:bean)?", "Soy", "Is this oil highly refined? Then it is exempt. If not, it counts as soy.", ["soy"]],
  ["pea ?nuts? oil", "Peanut", "Is this oil highly refined? Then it is exempt. If not, it counts as peanut.", ["peanut"]],
  ["(?<!(?:rice|corn|oat|oats|almond|coconut|tapioca|potato|soy|chickpea|garbanzo|bean|lentil|pea|quinoa|sorghum|millet|cassava|teff|amaranth|barley|rye|malted|malt|buckwheat|nut|flax|wheat|bleached|unbleached|white|enriched|purpose|rising|bread|cake|pastry|banana|masa|gram|arrowroot|lupin|fava|hemp|plantain|bromated|besan|mustard|barley malt|graham|durum|semolina|spelt|starch) )flour(?! ?(?:tortilla|corn))", "Wheat", "Which grain is this flour from?", ["wheat"]],
  ["white flour|flour tortillas?|bread ?crumbs?|cracker (?:meal|crumbs?)|croutons?|modified food starch|food starch|(?<!corn )(?<!wheat )gluten(?![- ]free)|noodles?|pasta|macaroni|spaghetti|cookies?|biscuits?|wafers?|pretzels?|hydrolyzed (?:vegetable|plant) protein|malt(?:ed)? (?:flour|blend)|breading|batter(?: mix)?|roux|surimi", "Wheat", "Does this have wheat in it?", ["wheat"]],
  ["textured vegetable protein|tvp|hydrolyzed (?:vegetable|plant) protein|vegetable (?:protein|broth|lecithin)|(?<!soy )(?<!sunflower )(?<!soya )(?<!canola )(?<!rapeseed )lecithins?(?! \\(?(?:soy|sunflower|soya))|teriyaki|hoisin", "Soy", "Is this made from soy?", ["soy"]],
  ["tree ?nuts?|mixed nuts|(?<!tree )(?<!pea)(?<!coco)(?<!pine )(?<!brazil )(?<!ground )(?<!macadamia )(?<!hazel)(?<!dough)(?<!butter)\\bnuts\\b|pralines?|nougat|nut (?:butter|paste|meal|flour|milk)", "Tree nuts", "Which nut?", nuts],
  ["(?:fish|seafood)(?: (?:sauce|gelatin|oil|stock|broth|protein))?|worcestershire|isinglass|caviar|roe|surimi|omega[- ]?3[^,;.]{0,20}fish|cod liver oil|dashi", "Fish", "Which fish, if any?", fish],
  ["crustaceans?|shell ?fish|imitation crab|crab flavou?r|seafood", "Crustacean shellfish", "Which shellfish, if any?", shell],
  ["caramel(?! colou?r)|chocolate(?! liquor)|(?:milk|white) chocolate|non[- ]?dairy creamer|creamers?|ranch|alfredo|natural butter flavou?r|butter flavou?r|margarine|dairy(?![- ]free)|toffee|butterscotch|fudge|pesto|bechamel|caesar", "Milk", "Does this have milk in it?", ["milk"]],
  ["(?<!lact)(?<!ov)albumin|egg substitute|egg replacer|noodles?|marshmallows?|hollandaise|surimi|tartar sauce|caesar|(?:cookies?|cakes?|brownies?)", "Egg", "Does this have egg in it?", ["egg"]],
  ["hummus|houmous|everything seasoning|(?:benne|gomashio)", "Sesame", "Does this have sesame or tahini in it?", ["sesame"]],
];
const make = (p: string) => new RegExp(`(?<![a-z])(?:${p})(?![a-z])`, "g");
const sureRe = SURE.map(([p, k]) => [make(p), k] as const), askRe = ASK.map(([p, g, q, k]) => [make(p), g, q, k] as const);
const MAY = /(?:may (?:also )?contains?|(?:made|produced|manufactured|processed|packaged|packed|prepared)[^.;]{0,40}(?:in|on) (?:a |an |the |our |shared )*(?:facility|plant|equipment|line|bakery|kitchen|machinery)|shared (?:equipment|facility|lines?))[^.()[\]{}]*(?:\([^()]*\)[^.()[\]{}]*)*\.?/g;
// "vegetable oil (corn, soybean)" and "soybean and/or corn oil" both name an oil
const OIL_LIST = /\b(?:oils?|shortening) ?[([]([^()[\]]*\bsoy ?beans?\b[^()[\]]*)[)\]]/g, OIL_OR = /\bsoy ?bean(?= ?(?:,|and\/or|or|and|&|\/) ?(?:[a-z]+ ?(?:,|and\/or|or|and|&|\/)? ?){1,6}oils?\b)/g;
const FREE = /(?:free (?:from|of)|does not contain|contains? no|no added|not? contain(?:s|ing)?|without)[^.;)]*|\b(?:milk|egg|wheat|soy|nut|peanut|sesame|gluten|dairy|lactose|casein|tree nut|fish|shellfish|allergen)s?[- ]free\b/g;

export function readIngredients(text: string): Reading {
  let t = text.normalize("NFKC").toLowerCase().replace(/[’`]/g, "'").replace(/\s+/g, " "); let may = "";
  t = t.replace(/_x000d_|\*/g, " ").replace(OIL_LIST, (_, list: string) => ` soybean oil, ${list.replace(/soy ?beans?/g, "")} `).replace(OIL_OR, "soybean oil, ").replace(/\s+/g, " ");
  t = t.replace(MAY, m => { may += `${m.trim()} `; return " . "; }).replace(FREE, " , ");
  const sure = new Map<string, string>(), ask: Ask[] = [];
  for (const [re, key] of sureRe) { const m = t.match(re); if (m) sure.set(key, m[0].trim()); }
  for (const [re, group, question, keys] of askRe) {
    if (keys.some(k => sure.has(k)) && (group !== "Tree nuts" && group !== "Fish" && group !== "Crustacean shellfish")) continue;
    if (group === "Tree nuts" && keys.some(k => sure.has(k)) && !/mixed nuts|tree nuts?/.test(t)) continue; if ((group === "Fish" || group === "Crustacean shellfish") && keys.some(k => sure.has(k))) continue;
    const m = t.match(re); if (m && !ask.some(a => a.group === group)) ask.push({ group, word: m[0].trim(), question, keys: [...keys] });
  }
  return { sure: [...sure].map(([key, word]) => ({ key, word })), ask, may: may.trim() };
}
/** The allergens in a "Contains" statement or in a cell of a list: "milk, soy, almonds". Words it doesn't know come back as they are. */
export function readList(text: string): { keys: string[]; unknown: string[] } {
  const keys = new Set<string>(), unknown: string[] = [];
  for (const raw of text.split(/[,;/&+\n|()]|\band\b/i)) {
    const w = raw.trim().replace(/^contains?:?\s*/i, "").replace(/\.$/, ""); if (!w || /^(none|no|n\/a|nil|-|no allergens?|free)$/i.test(w)) continue;
    const r = readIngredients(w); if (r.sure.length) r.sure.forEach(s => keys.add(s.key)); else if (/^soy ?beans? ?oil$/i.test(w)) unknown.push(w); else { const k = ALLERGENS.find(a => a.key === ownKeySafe(w)); if (k) keys.add(k.key); else if (!/^(tree ?nuts?|fish|crustacean shellfish|shellfish|crustaceans?)$/i.test(w) || !/\(/.test(text)) unknown.push(w); }
  }
  return { keys: [...keys], unknown };
}
const ownKeySafe = (w: string) => { try { return ownKey(w); } catch { return ""; } };
