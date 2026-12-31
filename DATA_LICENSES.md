# Data and licences

The files below were used only to measure the program. None of them, and no part of them, is in the repository or in the product. `docs/results/` holds only the scores.

| What | Where | Licence | Used for |
|---|---|---|---|
| U.S. Department of Agriculture, Agricultural Research Service. FoodData Central, branded foods, 29 October 2026 | https://fdc.nal.usda.gov/ | Public domain, CC0 1.0 | Measuring the ingredient reader, `bench/read.ts` |
| Weighted tardiness scheduling with sequence-dependent setups, 120 cases, by Vincent A. Cicirello | https://www.cicirello.org/datasets/wtsds/ | MIT | Measuring the search, `bench/wtsds.ts` |
| Proven best values for those cases, by Shunji Tanaka | https://sites.google.com/site/shunjitanaka/smtwtss | Apache 2.0 | The same |

The plant weeks in `bench/weeks.ts` are made up by that program.

## Rules
`rules/us-allergens.json` is our own short table. It was written from the official texts named inside it, with a link to each and the date they were read. US federal texts are in the public domain.

## Shipped with the product
| What | Licence |
|---|---|
| Libre Franklin typeface | SIL Open Font License 1.1, `public/fonts/OFL.txt` |
| Packages | See `package-lock.json` |

The sample plant, its products, people, lots and results are made up in `src/product/seed.ts`. The desserts on the home page follow an example in FDA's draft guidance, with amounts and dates we made up. Drawings and logo were made for this product.

Plant counts in `docs/MARKET.md` come from County Business Patterns 2023, US Census Bureau.
