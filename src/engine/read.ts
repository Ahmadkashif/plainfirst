/**
 * Suggests allergens from an ingredient list. It never decides: a person confirms each product.
 * An ingredient it doesn't know comes back in "unknown". Silence would read as "no allergens", so nothing is skipped without being shown.
 * "sure" are words that name an allergen or a food made from it. "ask" are words that often hide one, each with the question to settle.
 * What each allergen covers follows FDA's labelling guidance, edition 5 (see rules/us-allergens.json).
 */
import { ALLERGENS, nameOf, ownKey } from "./allergens.ts";
import { FORM, LEAD, PLAIN, SAFE, THINGS } from "./words.ts";
export interface Found { key: string; word: string }
export interface Ask { group: string; word: string; question: string; keys: string[] }
export interface Reading { sure: Found[]; ask: Ask[]; /** Ingredients that the reader doesn't know, or that don't say what they are made of. */ unknown: string[]; /** "may contain" and "free from" text, kept apart: it is not about what is in the recipe. */ may: string; /** How many ingredients were read. */ items: number }

const NOT_MILK = "coconut|almond|oat|soy|soya|rice|cashew|hemp|pea|macadamia|nut|flax|walnut|hazelnut|vegan|plant|non-?dairy|dairy[- ]?free|imitation|pistachio|pecan|sesame|sunflower|chickpea|potato|quinoa|banana";
const NUT: [string, string][] = [["black walnuts?", "nut:black-walnut"], ["california walnuts?", "nut:california-walnut"], ["(?<!black )(?<!california )(?<!japanese )walnuts?", "nut:walnut"], ["almonds?|marzipan|amaretti|frangipane", "nut:almond"], ["brazil ?nuts?", "nut:brazil-nut"], ["cashews?", "nut:cashew"], ["hazel ?nuts?|filberts?|gianduja|gianduia", "nut:hazelnut"], ["heart ?nuts?|japanese walnuts?", "nut:heartnut"], ["macadamias?", "nut:macadamia-nut"], ["pecans?", "nut:pecan"], ["pine ?nuts?|pignolias?|pignolis?|pi[nñ]on(?: nuts?)?|pinyons?", "nut:pine-nut"], ["pistachios?", "nut:pistachio"]];
/** Kinds of fish that FDA's short list doesn't name. Each is kept under its own name. */
const FISH: [string, string][] = [["herrings?|kippers?", "fish:herring"], ["catfish", "fish:catfish"], ["swordfish", "fish:swordfish"], ["snappers?", "fish:snapper"], ["perch", "fish:perch"], ["mahi(?:[- ]?mahi)?", "fish:mahi-mahi"], ["carp", "fish:carp"], ["pike", "fish:pike"], ["sturgeon", "fish:sturgeon"], ["walleye", "fish:walleye"], ["whiting", "fish:whiting"], ["hake", "fish:hake"], ["eels?", "fish:eel"], ["sprats?", "fish:sprat"], ["smelts?", "fish:smelt"], ["monkfish", "fish:monkfish"], ["barramundi", "fish:barramundi"], ["branzino", "fish:branzino"], ["rockfish", "fish:rockfish"], ["turbot", "fish:turbot"], ["croaker", "fish:croaker"], ["hoki", "fish:hoki"], ["pangasius", "fish:pangasius"], ["swai", "fish:swai"], ["basa", "fish:basa"], ["whitefish", "fish:whitefish"], ["mullet", "fish:mullet"], ["escolar", "fish:escolar"], ["wahoo", "fish:wahoo"], ["marlin", "fish:marlin"], ["tilefish", "fish:tilefish"], ["pilchards?", "fish:sardine"], ["sole", "fish:sole"], ["plaice", "fish:plaice"], ["zander", "fish:zander"]];
const SURE: [string, string][] = [
  [`(?<!(?:${NOT_MILK})[- ])(?:butter|skim|condensed |goat(?:'s)? |sheep(?:'s)? )?milk(?: ?fats?| ?solids?| proteins?)?(?! ?thistle| ?weed| of magnesia)`, "milk"],
  ["whey|casein(?:ates?)?|caseinates?|lactose|lactalbumin|lactoglobulin|lactoferrin|yogh?urts?|kefir|ghee|creme fraiche|skyr|labne[hy]?|lebneh|labaneh|clotted cream|milk ?fat|butter ?milk|curds?|quark|dulce de leche|half (?:and|&|n) half|butter ?fat|butter ?oil|butter ?scotch chips|custard|recaldent", "milk"],
  [`(?<!(?:${NOT_MILK})[- ])(?<!bean )(?:cheeses?|cheddar|mozzarella|parmesan|parmigiano|ricotta|romano|provolone|gouda|feta|asiago|gruyere|mascarpone|paneer|queso|halloumi|haloumi|burrata|stracciatella|emment(?:al|haler)|edam|jarlsberg|muenster|munster|limburger|camembert|roquefort|stilton|taleggio|cotija|neufchatel|brie|monterey jack|pepper jack|colby|havarti|gorgonzola|fontina|manchego|pecorino|swiss cheese|blue cheese)`, "milk"],
  [`(?<!(?:peanut|cocoa|coco|shea|almond|cashew|nut|apple|seed|sunflower|mango|soy|kokum|pumpkin|hazelnut|pistachio|walnut|pecan|macadamia|sesame|cookie|vegan|illipe|sal|avocado) ?)butters?(?! ?(?:beans?|nut|cup|lettuce|fly|flavou?r|squash|milk))`, "milk"],
  [`(?<!(?:${NOT_MILK}|butter)[- ])(?:ice |sour |whipping |heavy |light )?creams?(?! of (?:tartar|coconut|wheat|rice|tarter)|ed coconut|ed corn)`, "milk"],
  ["(?:whole |dried |liquid |powdered |hard[- ]boiled )?eggs?(?! ?plant|[- ]free| replacer| substitute| fruit)(?: ?(?:whites?|yolks?))?|egg ?nog|(?<!lact)albumen|ovalbumin|mayonnaise|mayo|meringue|aioli|lysozyme", "egg"],
  ["(?<!buck)(?<!buck )(?:whole ?)?wheat(?:germ|flour|bran|meal|berr(?:y|ies))?(?![- ]free| ?grass)|semolina|durum|spelt|farro|emmer|einkorn|kamut|khorasan|triticale|bulgh?ur|couscous|seitan|graham|farina|panko|freekeh|matzoh?|matzah", "wheat"],
  ["enriched (?:unbleached |bleached |white |bromated )*flour|(?:unbleached|bleached|bromated|all[- ]purpose|self[- ]rising|bread|cake|pastry) (?:\\w+ ){0,2}flour", "wheat"],
  ["soy(?:a ?beans?|a| ?beans?)?(?! ?bean)(?!(?:a|beans?)? (?:oil|shortening|wax|free))(?![- ]free)|tofu|tempeh|miso|edamame|tamari|natto|shoyu|okara|yuba|kinako", "soy"],
  ["sesame(?![- ]free)|tahini|tahina|benne seeds?|gingelly|halva|halvah|gomasio", "sesame"],
  ["(?:pea ?nuts?|ground ?nuts?|monkey nuts?|arachis)(?!s? oil)(?![- ]free)", "peanut"],
  ...NUT,
  ["anchov(?:y|ies)|anchoveta", "fish:anchovy"], ["(?:sea )?bass", "fish:bass"], ["cod(?:fish)?(?! ?liver oil)", "fish:cod"], ["flounders?", "fish:flounder"], ["groupers?", "fish:grouper"], ["haddocks?", "fish:haddock"], ["halibuts?", "fish:halibut"], ["mackerels?", "fish:mackerel"], ["(?:alaska )?pollocks?", "fish:pollock"], ["salmons?|lox", "fish:salmon"], ["sardines?", "fish:sardine"], ["tilapias?", "fish:tilapia"], ["trouts?", "fish:trout"], ["tunas?|bonito|albacore|skipjack|katsuobushi", "fish:tuna"],
  ...FISH,
  ["(?<!imitation )crabs?(?! ?apples?)(?: ?meat)?", "shellfish:crab"], ["cr[ae][yw] ?fish", "shellfish:crayfish"], ["krill", "shellfish:krill"], ["lobsters?|langoustines?|langostinos?", "shellfish:lobster"], ["shrimps?|prawns?", "shellfish:shrimp"],
];
const nuts = ALLERGENS.filter(a => a.key.startsWith("nut:")).map(a => a.key), fish = ALLERGENS.filter(a => a.key.startsWith("fish:")).map(a => a.key), shell = ALLERGENS.filter(a => a.key.startsWith("shellfish:")).map(a => a.key);
const ASK: [string, string, string, string[]][] = [
  ["soya? ?beans? oil|soya? oil|soy ?bean shortening|vegetable (?:oil|shortening)[^.;]{0,40}soy(?:bean)?", "Soy", "Is this oil highly refined? Then it is exempt. If not, it counts as soy.", ["soy"]],
  ["(?:pea ?nuts?|ground ?nuts?|arachis) oil", "Peanut", "Is this oil highly refined? Then it is exempt. If not, it counts as peanut.", ["peanut"]],
  ["satay|sate sauce|pad thai|kung pao|mole sauce|dan dan", "Peanut", "Does this have peanut in it?", ["peanut"]],
  ["(?<!(?:rice|corn|oat|oats|almond|coconut|tapioca|potato|soy|chickpea|garbanzo|bean|lentil|pea|quinoa|sorghum|millet|cassava|teff|amaranth|barley|rye|malted|malt|buckwheat|nut|flax|wheat|bleached|unbleached|white|enriched|purpose|rising|bread|cake|pastry|banana|masa|gram|arrowroot|lupin|fava|hemp|plantain|bromated|besan|mustard|barley malt|graham|durum|semolina|spelt|starch) )flour(?! ?(?:tortilla|corn))", "Wheat", "Which grain is this flour from?", ["wheat"]],
  ["white flour|flour tortillas?|bread ?crumbs?|cracker (?:meal|crumbs?)|croutons?|modified food starch|food starch|(?<!corn )(?<!wheat )gluten(?![- ]free)|noodles?|pasta|macaroni|spaghetti|cookies?|biscuits?|wafers?|pretzels?|hydrolyzed (?:vegetable|plant) protein|malt(?:ed)? (?:flour|blend)|breading|batter(?: mix)?|roux|surimi|phyllo|filo|fillo|udon|ramen|orzo|atta|maida|suji|sooji|soba|somen|lo mein|vermicelli|penne|rigatoni|rotini|fusilli|linguine|fettuccin[ei]|lasagn[ae]|ravioli|tortellini|gnocchi|ziti|tortillas?|naan|chapatis?|roti|pita|breads?|buns?|bagels?|croissants?|brioche|baguettes?|dough|crusts?|crackers?|crumbs?|cakes?|waffles?|pancakes?|dou?gh ?nuts?|donuts?|wontons?|dumplings?|pastry|pie shells?|cereal", "Wheat", "Does this have wheat in it?", ["wheat"]],
  ["textured vegetable protein|tvp|hydrolyzed (?:vegetable|plant) protein|vegetable (?:protein|broth|lecithin)|(?<!soy )(?<!sunflower )(?<!soya )(?<!canola )(?<!rapeseed )lecithins?(?! \\(?(?:soy|sunflower|soya))|teriyaki|hoisin", "Soy", "Is this made from soy?", ["soy"]],
  ["tree ?nuts?|mixed nuts|(?<!tree )(?<!pea)(?<!coco)(?<!pine )(?<!brazil )(?<!ground )(?<!macadamia )(?<!hazel)(?<!dough)(?<!butter)\\bnuts\\b|pralines?|nougat|nut (?:butter|paste|meal|flour|milk)", "Tree nuts", "Which nut?", nuts],
  ["(?:fish|seafood)(?: (?:paste|cakes?|sauce|gelatin|oil|stock|broth|protein))?|worcestershire|isinglass|caviar|roe|surimi|omega[- ]?3[^,;.]{0,20}fish|cod liver oil|dashi|gelatin[e]?|collagen|fish paste|fish cakes?", "Fish", "Which fish, if any?", fish],
  ["crustaceans?|shell ?fish|imitation crab|crab flavou?r|seafood|scampi|shrimp paste|crawdads?", "Crustacean shellfish", "Which shellfish, if any?", shell],
  ["caramel(?! colou?r)|chocolate(?! liquor)|(?:milk|white) chocolate|non[- ]?dairy creamer|creamers?|cremes?|cultures?|starter cultures?|lactic acid (?:starter )?cultures?|probiotics?|ranch|alfredo|natural butter flavou?r|butter flavou?r|margarine|dairy(?![- ]free)|toffee|butterscotch|fudge|pesto|bechamel|caesar", "Milk", "Does this have milk in it?", ["milk"]],
  ["(?<!lact)(?<!ov)albumin|egg substitute|egg replacer|noodles?|marshmallows?|hollandaise|surimi|tartar sauce|caesar|(?:cookies?|cakes?|brownies?)|yolks?|challah|ravioli|tortellini|fettuccin[ei]|waffles?|pancakes?", "Egg", "Does this have egg in it?", ["egg"]],
  ["hummus|houmous|everything (?:bagel )?seasoning|(?:benne|gomashio)|za'?a?'?tar|duk+ah?|everything bagel|baba gh?ann?ou?sh|falafel|furikake|togarashi", "Sesame", "Does this have sesame or tahini in it?", ["sesame"]],
];
const make = (p: string) => new RegExp(`(?<![a-z])(?:${p})(?![a-z])`, "g");
const sureRe = SURE.map(([p, k]) => [make(p), k] as const), askRe = ASK.map(([p, g, q, k]) => [make(p), g, q, k] as const);
// "vegetable oil (corn, soybean)" and "soybean and/or corn oil" both name an oil
const OIL_LIST = /\b(?:oils?|shortening) ?[([]([^()[\]]*\bsoya? ?beans?\b[^()[\]]*)[)\]]/g, OIL_OR = /\bsoya? ?bean(?= ?(?:,|and\/or|or|and|&|\/) ?(?:[a-z]+ ?(?:,|and\/or|or|and|&|\/)? ?){1,6}oils?\b)/g;

// What a claim covers. "May contain", "free from" and "no added" belong to the words right after them and to no others.
const FILL = "(?:that|which|also|process(?:es)?|handles?|uses?|contains?|with|where|are|is|may be present|the|following|one or more|small amounts|traces?|of|any|added|other|ingredients?|products?|proteins?|derivatives?|allergens?|present|from)";
const NAME = `(?:milk|dairy|lactose|casein|eggs?|pea ?nuts?|wheat|gluten|soy(?:a|beans?)?|sesame(?: seeds?)?|tree ?nuts?|nuts?|shell ?fish|crustaceans?(?: shell ?fish)?|fish|mustard|celery|sulphites|sulfites|${ALLERGENS.filter(a => a.group).map(a => `${a.name.toLowerCase().replace(/y$/, "(?:y|ies)")}s?`).join("|")})`;
const ONE = `(?:${FILL} )*${NAME}(?: ${FILL})*`, JOIN = "(?:and\\/or|and|or|nor|&|\\/)";
const single = new RegExp(`^${ONE}$`), pure = new RegExp(`^(?:${JOIN} )?${ONE}(?: ${JOIN} ${ONE})*$`), either = new RegExp(`^${ONE}(?: (?:or|nor) ${ONE})*$`);
const CLAIM = new RegExp([
  "(?<may>may (?:also )?contains?|(?:made|produced|manufactured|processed|packaged|packed|prepared)[^.;,()]{0,40}(?:in|on) (?:a |an |the |our |shared )*(?:facility|plant|equipment|line|bakery|kitchen|machinery)|shared (?:equipment|facility|lines?))",
  "(?<strong>free (?:from|of)|(?:does|do) not contain|doesn't contain|contains? no|containing no|not? contain(?:s|ing)?|(?:made )?without|excluding|excludes?)(?! more than| less than)",
  "(?<added>no added|zero|no(?! (?:more|less|greater|fewer) than| ?\\d))",
].map(p => `(?<![a-z])${p}(?![a-z])`).join("|"), "g");
const FREE = /\b(?:milk|egg|wheat|soy|nut|peanut|sesame|gluten|dairy|lactose|casein|tree nut|fish|shellfish|allergen)s?[- ]free\b/g;
// words that turn a name round inside one ingredient: "vegan mayonnaise", "not milk", "instead of butter"
const TURNS = /(?<![a-z])(?:vegan|plant[- ]based|imitation|eggless|mock|meatless|alternative|substitutes?|replacers?|replaces|instead of|except|other than|not|never|non[- ]dairy|(?:dairy|milk|egg|fish|shellfish|lactose|casein|soy|nut|peanut|wheat|sesame)s?[- ]free)(?![a-z])(?! (?:more|less) than| from concentrate| pasteurized)/;
const FIRM = 0, DOUBT = 1, OUT = 2, safeRe = make(SAFE), LETTER = /\p{L}[\p{L}\p{M}\p{N}']*/gu, CUT = /[,;:.()[\]{}|•·]/;
interface Leaf { start: number; end: number; text: string; up: number; kids: number[] }

/** The ingredients one by one, with what stands in brackets after each. */
function leavesOf(t: string): { leaves: Leaf[]; at: Int32Array } {
  const leaves: Leaf[] = [], at = new Int32Array(t.length + 1).fill(-1), stack: number[] = []; let a = 0, up = -1;
  const close = (b: number) => { const text = t.slice(a, b); if (text.trim()) { at.fill(leaves.length, a, b); if (up >= 0) leaves[up].kids.push(leaves.length); leaves.push({ start: a, end: b, text: text.trim(), up, kids: [] }); return true; } return false; };
  for (let i = 0; i <= t.length; i++) { const c = t[i] ?? ","; if (!CUT.test(c)) continue; const had = close(i); a = i + 1; if ("([{".includes(c)) { stack.push(up); up = had ? leaves.length - 1 : up; } else if (")]}".includes(c)) up = stack.pop() ?? -1; }
  return { leaves, at };
}
/** Marks the text that a claim surely covers, and the text after it that a person has to look at. */
function claims(t: string): { mark: Uint8Array; after: string[]; label: Int32Array; may: string[] } {
  const n = t.length, mark = new Uint8Array(n + 1), label = new Int32Array(n + 1).fill(-1), after: string[] = [], may: string[] = [], ends = new Int32Array(n + 1), stack: number[] = []; let end = n;
  for (let i = n - 1; i >= 0; i--) { const c = t[i]; if (")]}".includes(c)) { stack.push(end); end = i; } else if ("([{".includes(c)) end = stack.pop() ?? end; else if (c === ".") end = i; ends[i] = end; }
  const out = (a: number, b: number) => mark.fill(OUT, a, b), found = [...t.matchAll(CLAIM)]; let doubtTo = 0;
  const doubt = (a: number, b: number, why: string) => { const from = Math.max(a, doubtTo); if (from < b) { after.push(why); for (let i = from; i < b; i++) if (mark[i] !== OUT) { mark[i] = DOUBT; label[i] = after.length - 1; } doubtTo = b; } };
  for (const m of found) {
    const at = m.index, lead = at + m[0].length, stop = at < n ? ends[at] : n; let a = lead; while (a < stop && /[\s:]/.test(t[a])) a++; let b = a; while (b < stop && !CUT.test(t[b])) b++;
    const first = t.slice(a, b).trim().replace(/\s+/g, " "), before = t.slice(Math.max(0, at - 80), at).trimEnd(), own = !before || /[.([{]$/.test(before), said = `${m[0]} ${first}`.trim(), inBrackets = /[([{]$/.test(before);
    const rest = own && stop - b < 600 ? t.slice(b, stop).split(/[,;:()[\]{}|•·]/).map(x => x.trim().replace(/\s+/g, " ")).filter(Boolean) : [], isMay = !!m.groups!.may;
    const whole = own && (at > 0 || stop < n - 1) && stop - b < 600 && pure.test(first) && rest.every(x => pure.test(x)) && (isMay || inBrackets || !rest.length || /(?:^| )(?:and|or|nor|&)(?: |$)/.test(rest.at(-1)!));
    if (sureIn(m[0])) doubt(at, lead, said);
    if (whole) { out(a, stop); if (isMay) may.push(t.slice(at, stop).trim()); else may.push(t.slice(at, stop).trim()); continue; }
    if (single.test(first) || either.test(first)) { out(a, b); may.push(said); doubt(b, stop, said); continue; }
    const two = pure.test(first) ? first.search(/ (?:and|&|\/|and\/or) /) : -1; if (two > 0) { out(a, a + two); may.push(`${m[0]} ${first.slice(0, two)}`); doubt(a + two, stop, `${m[0]} ${first.slice(0, two)}`); continue; }
    if (isMay) may.push(said);
    // "no added sugar, wheat flour": the claim is over at the comma
    if (m.groups!.added && first && !sureIn(first) && !askIn(first)) { doubt(a, b, said); continue; }
    doubt(a, stop, said);
  }
  for (const m of t.matchAll(FREE)) out(m.index, m.index + m[0].length);
  return { mark, after, label, may };
}
const sureIn = (s: string) => sureRe.some(([re]) => { re.lastIndex = 0; return re.test(s); }), askIn = (s: string) => askRe.some(([re]) => { re.lastIndex = 0; return re.test(s); });
const KINDS = new Set(["Tree nuts", "Fish", "Crustacean shellfish"]), groupName = (key: string) => (k => ({ nut: "Tree nuts", fish: "Fish", shellfish: "Crustacean shellfish" })[k] ?? nameOf(key))(key.split(":")[0]);

export function readIngredients(text: string): Reading {
  let t = text.normalize("NFKD").replace(/\p{M}/gu, "").normalize("NFKC").toLowerCase().replace(/[’`‘]/g, "'").replace(/[–—]/g, "-");
  t = t.replace(/_x000d_|[*†‡®™]/g, " ").replace(/(\d)[.,](?=\d)/g, "$1_").replace(/\bno\. ?(?=\d)/g, "number ").replace(/\s+/g, " ").replace(OIL_LIST, (_, list: string) => ` soybean oil, ${list.replace(/soya? ?beans?/g, "")}, `).replace(OIL_OR, "soybean oil, ").replace(/\s+/g, " ");
  const { mark, after, label, may } = claims(t), { leaves, at } = leavesOf(t), firm = new Map<string, string>(), maybe = new Map<string, { word: string; why: string }>(), ask: Ask[] = [], known = new Uint8Array(t.length + 1), hit = new Uint8Array(leaves.length), groups = leaves.map(() => new Set<string>());
  const turns = leaves.map(l => TURNS.exec(l.text)?.[0]), note = (m: RegExpMatchArray) => { known.fill(1, m.index!, m.index! + m[0].length); const l = at[m.index!]; if (l >= 0) hit[l] = 1; return l; };
  for (const m of t.matchAll(safeRe)) note(m);
  for (const [re, key] of sureRe) for (const m of t.matchAll(re)) {
    const l = note(m), word = m[0].trim(), state = mark[m.index!]; if (state === OUT) continue; if (l >= 0) groups[l].add(groupName(key));
    const turn = l >= 0 ? turns[l] : undefined; if (state === FIRM && !turn) { if (!firm.has(key)) firm.set(key, word); }
    else if (!maybe.has(key)) maybe.set(key, { word, why: state === DOUBT ? `It comes after "${after[label[m.index!]]}". Is it in the recipe?` : `The text says "${leaves[l].text}". Is it in the recipe?` });
  }
  for (const [re, group, question, keys] of askRe) for (const m of t.matchAll(re)) {
    const l = note(m), word = m[0].trim(); if (mark[m.index!] === OUT || ask.some(a => a.group === group && a.word === word)) continue;
    if (KINDS.has(group) ? l >= 0 && (groups[l].has(group) || leaves[l].kids.some(k => groups[k].has(group))) : keys.some(k => firm.has(k))) continue;
    ask.push({ group, word, question, keys: [...keys] });
  }
  for (const [key, { word, why }] of maybe) if (!firm.has(key)) ask.push({ group: groupName(key), word, question: why, keys: [key] });
  for (const m of t.matchAll(CLAIM)) known.fill(1, m.index, m.index + m[0].length); for (const m of t.matchAll(FREE)) known.fill(1, m.index, m.index + m[0].length);

  // what is left over in each ingredient: "fine", "about" (only describes), "form" (made of something it doesn't name) or "odd" (not known)
  const state = leaves.map((l, i) => {
    let thing = hit[i] === 1, form = false, odd = false, words = 0, lead = true; const raw = t.slice(l.start, l.end);
    for (const m of raw.matchAll(LETTER)) { const p = l.start + m.index; if (known[p] || mark[p] === OUT) { lead = false; continue; } words++; const w = m[0].replace(/'s?$/, ""); if (!LEAD.has(w)) lead = false; if (THINGS.has(w) || /^[abdk]\d+$/.test(w)) thing = true; else if (FORM.has(w)) form = true; else if (!PLAIN.has(w) && !LEAD.has(w) && !(hit[i] && /^(?:milks?|butters?|creams?|cheeses?|sauces?|flavou?r(?:s|ed|ing)?|beverages?|gluten|lecithins?|derivatives?|seasonings?|style|nuts|sausage)$/.test(w))) odd = true; }
    return odd ? "odd" : thing ? "fine" : !words || lead ? "none" : form ? "form" : "about";
  });
  const unknown: string[] = []; let items = 0;
  leaves.forEach((l, i) => {
    if (state[i] === "fine" || state[i] === "odd" || state[i] === "form") items++; if (state[i] !== "odd" && state[i] !== "form") return;
    const inside = l.kids.filter(k => state[k] !== "about" && state[k] !== "none").length; if (inside >= (state[i] === "form" ? 1 : 2)) return;
    const word = l.text.replace(/_/g, ".").replace(/\s+/g, " ").slice(0, 120); if (!unknown.includes(word)) unknown.push(word);
  });
  return { sure: [...firm].map(([key, word]) => ({ key, word })), ask, unknown, may: may.join(". "), items };
}
/** The allergens in a "Contains" statement or in a cell of a list: "milk, soy, almonds". Words it doesn't know come back as they are. */
export function readList(text: string): { keys: string[]; unknown: string[] } {
  const keys = new Set<string>(), unknown: string[] = [];
  for (const raw of text.split(/[,;/&+\n|()]|\band\b/i)) {
    const w = raw.trim().replace(/^contains?:?\s*/i, "").replace(/\.$/, ""); if (!w || /^(none|no|n\/a|nil|-|no allergens?|free)$/i.test(w)) continue;
    const r = readIngredients(w); if (r.sure.length) r.sure.forEach(s => keys.add(s.key)); else if (/^soya? ?beans? ?oil$/i.test(w)) unknown.push(w); else { const k = ALLERGENS.find(a => a.key === ownKeySafe(w)); if (k) keys.add(k.key); else if (!/^(tree ?nuts?|fish|crustacean shellfish|shellfish|crustaceans?)$/i.test(w) || !/\(/.test(text)) unknown.push(w); }
  }
  return { keys: [...keys], unknown };
}
const ownKeySafe = (w: string) => { try { return ownKey(w); } catch { return ""; } };
