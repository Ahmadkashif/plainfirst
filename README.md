# Plainfirst

Plainfirst puts a food plant's orders in a running order that needs few allergen cleans and still meets the due dates. Each clean becomes a record that the crew fills in and a named person signs. It is a web app for US plants with one to six shared lines.

1. Add your lines: opening hours, how long a clean takes, the cleaning steps and the swabs.
2. Paste your products with their ingredients. The reader suggests the allergens, and a person settles what it doesn't know and confirms each product.
3. Paste the week's orders and make the plan. See your orders by due date, by the whiteboard rule and in our order, side by side.
4. Issue the plan. The crew starts and finishes runs on the board. A tablet at the line can show the order by a link, without an account.
5. After a clean the crew records steps, look and swabs. The next run can't start until the clean has passed.
6. A named reviewer signs. The log prints as a PDF or a table.

**The rule:** if the last product has an allergen that the next one doesn't, there is a full clean between them. A due date never changes that. Sources are in `rules/us-allergens.json` and on the Method page.

## Run it
With Docker: `docker compose up --build`, then open http://127.0.0.1:5229.

Without Docker, on Node 24:

```sh
npm ci
npm run build
npm start          # http://127.0.0.1:5229
```

Press "Open the sample plant" for a made-up snack packer with five days behind it. `npm run seed` makes a sample account and prints how to sign in. Settings are in `.env.example`, and none is needed on your own computer.

- **Usage data:** none is sent. The scripts switch off the web framework's own reporting.
- **Health check:** `GET /api/health`.
- **Database:** one SQLite file in `DATA_DIR`. Migrations run at start, or with `npm run migrate`.
- **Email:** without `SMTP_URL`, messages wait in the outbox. Read them with `npm run outbox`.
- **Payment:** without the Stripe settings no money can be taken, and free trials don't end.

### Backup and restore
`npm run backup` writes a copy of the database while the app runs. To restore, stop the app, put the copy's contents in an empty `DATA_DIR`, and start it again. Keep copies on another machine, and try a restore before you need one. US rules ask for food safety records to be kept for two years.

## Tests
```sh
npm test                                # engine and API
npx playwright install chromium         # once
npm run test:e2e                        # full journey, laptop and phone, with axe
```
`PW_CHANNEL=chrome npm run test:e2e` uses an installed Chrome instead.

## How well it works
All figures come from the programs in `bench/`. The raw output is in `docs/results/`.

### Does the order save cleans?
120 made-up weeks for made-up bakery, snack and sauce plants, 2,937 orders. We found no plant that publishes its order book. These weeks were set aside and scored once.

| Way of planning | Full cleans a week | Hours of cleaning and set-up a week | Orders late, all weeks |
|---|---|---|---|
| By due date | 14.6 | 41.3 | 595 |
| Plain to complex, day by day | 13.1 | 37.3 | 486 |
| Best of seven ways by hand, week by week | 7.5 | 22.1 | 188 |
| **Plainfirst** | **4.2** | **12.5** | **17** |

One way by hand, blocks of five days, needs only 4.5 full cleans a week but leaves 549 orders late. A separate checker went through every plan and found no fault. **These are our own weeks. A real plant will give other numbers**, so the plan page always counts the visitor's own orders both ways.

### Does the search find good answers?
Half of a public set of 120 hard cases, 60 jobs each on one machine, scored once. The best answers are proven.

| | Total cost | Against the best |
|---|---|---|
| Proven best | 9,730,735 | |
| **Plainfirst**, 5 s a case | **9,907,999** | **1.8% more** |
| Cheapest next step | 23,215,527 | 2.4 times |
| By due date | 39,984,410 | 4.1 times |

It found the best answer in 10 of 60. The average gap per case is 10%, because in the easier cases a small difference is a large share. While reading the file format we had seen the best values of cases 1 to 11 and the header of case 120. On 60 small weeks the plan equals a search of every possible order.

### Does the reader find the allergens?
2,196 real US labels from USDA FoodData Central, set aside. The reader sees the ingredients only. The answer is the label's own "Contains" statement.

| | Allergens missed, of 4,933 | Labels with a miss |
|---|---|---|
| Looking for the nine names | 335 (6.8%) | 320 |
| **Plainfirst** | **20 (0.4%)** | **18** |

It asked about 32 more. It also asks about soybean oil on many labels where the statement has no soy, because a label doesn't say how the oil was refined. A miss is possible, so a product can't be planned until a person has confirmed it.

The reader shows every ingredient it doesn't know, and every one that a claim like "free from" or "may contain" makes unclear. A product can't be confirmed while one of these has no answer, and the button for several products leaves it out. Of the 20 missed allergens, 3 were on a label with nothing to settle. 89% of the labels had something to settle, 2 things each on average, most often "natural flavor".

These labels were scored twice: once before and once after the rules for claims and unknown words were added. The rules were tuned on the other set of labels. The counts in the table were the same both times.

## What it doesn't do
It doesn't validate cleaning, and it doesn't write a food safety plan. It knows what ran on a line, not what is in the air, on tools or in rework. It covers US allergen rules only. One cleaning crew shared between lines isn't planned for. On the two nights a year when the clock changes, planned times can be off by an hour.

## How it is built
- `src/engine/`: plain TypeScript with no web code. `plan` counts runs, cleans and hours, `search` looks for a better order, `check` is a separate program that tests every plan, `read` finds allergens in ingredient text.
- `src/product/`: lines, products, orders, the floor, records, PDFs.
- `src/server/`: accounts, workspaces, billing and mail.
- `src/app/`, `src/client/`, `src/ui/`: website and app screens.

Data and licences are in `DATA_LICENSES.md`.

## Licence

Copyright (c) 2026 Ahmad Kashif. AGPL-3.0, see `LICENSE`: if you host a changed version for others, you must share your changes. Fonts, data and packages by others keep their own licences, listed in `DATA_LICENSES.md`.
