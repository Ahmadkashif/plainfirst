# Market for Plainfirst

Seen on 2026-12-31 unless a line says otherwise. Prices are what the sites showed that day. "Our estimate" means nobody measured it.

## Who buys
The plant or production manager of a food plant with 10 to 249 people where products with different allergens share a line. The sanitation lead and the food safety lead use it too.

US establishments, from [County Business Patterns 2023, US Census Bureau](https://www.census.gov/programs-surveys/cbp.html):

| Trade | NAICS | 10 to 249 staff | All sizes |
|---|---|---|---|
| Bakeries and tortillas, without retail bakeries | 3118 less 311811 | 2,033 | 4,358 |
| Other food: snacks, nuts, sauces, seasonings, prepared food | 3119 | 2,026 | 4,836 |
| Fruit and vegetable preserving, frozen meals | 3114 | 997 | 1,981 |
| Sweets and chocolate | 3113 | 818 | 1,913 |
| Ice cream and frozen dessert | 311520 | 185 | 514 |
| **Together** | | **6,059** | **13,602** |

Not every plant shares a line between different allergens, and some have one product. If half do, that is about 3,000 plants (our estimate). At 5% of them and $200 a month on average, that is 150 plants and about $360,000 a year. Retail bakeries (9,219) are left out, because few plan by the line.

## What they do now
A whiteboard or a spreadsheet, and the rule "fewest allergens first". Cleaning goes on paper forms. FDA's draft guidance itself describes that running order, and the University of Kentucky and the UK Food Standards Agency give similar advice.

## Rivals

| Product | Price | Allergens and running order | Source |
|---|---|---|---|
| MRPeasy | $49, $69, $99 or $149 per user a month | General planning for small makers. We found no order by allergen on its price page. | [mrpeasy.com/pricing](https://www.mrpeasy.com/pricing/) |
| ASCloud | R2,100 a site a month for traceability with production planning, on top of an ASCloud plan (South African rand) | Allergen-aware run order, tied to its food safety system | [ascfoodsafety.com](https://ascfoodsafety.com) |
| iFactory | not public | Sells allergen sequencing | its website |
| Fabrico | quote only | Has an allergen matrix article. It says it does not set cleans or plan the run order. | [fabrico.io](https://www.fabrico.io) |
| PlanetTogether, SkyPlanner, Aptean, Eyelit | quote only | Planning suites for larger plants, some with changeover rules | their websites |

**Where we are better, for one group.** A plant with one to six shared lines and no planning system:
1. A public price, no call, and running the same afternoon from a pasted list.
2. The plan shows its proof: your orders by due date, by the whiteboard rule and our way, counted side by side.
3. The clean is part of the plan. The next run can't start until the swab is good, and the signed record is the one an inspector asks for.
4. The allergens are read from the label text, down to the kind of nut, and a person confirms them.

**Where they are better.** Suites plan stock, purchasing, people and many plants, and connect to the systems a plant has. ASCloud covers a whole food safety system. We do neither.

## Price
![Our estimate of revenue at five prices](demand.svg)

| Price a month | Of 100 plants that finish a first plan, how many stay | Revenue a month | Why |
|---|---|---|---|
| $49 | 30 | $1,470 | Cheap for a plant, and support costs the same |
| $99 | 24 | $2,376 | A manager can put it on a card |
| **$149** | **19** | **$2,831** | About one short stop of a line. Same as one top seat of MRPeasy |
| $249 | 11 | $2,739 | Needs the owner's yes |
| $399 | 5 | $1,995 | Needs a sales call and links to other systems |

All of these shares are our estimate. Nothing here was measured with buyers.

**Chosen:** One line at $149, Plant with up to six lines at $299. By the line, because the value is in the line's hours and the whole crew should be able to use it. 30 days free, because a plant wants to see two or three real weeks.

**What a clean is worth** differs from plant to plant, so the website asks for the visitor's own numbers and gives no saving of ours.

## Cost to serve one plant (our estimate)
| | a month |
|---|---|
| Computing: a plan uses one processor core for about 5 seconds, so 60 plans are 5 minutes | $0.05 |
| Storage and backup | $0.10 |
| Email | $0.05 |
| Card fees on $149, at about 3% plus $0.30 (check Stripe's current price) | $4.80 |
| Support, 30 minutes at $40 an hour | $20.00 |
| **Together** | **about $25** |

One server with 4 cores can carry several hundred plants. Monday morning is the peak. Two plans are made at a time and the rest wait for seconds.

## The first 100 customers
**Where they gather:** state manufacturing extension centers, university food safety extension courses (every plant needs a trained preventive controls person), the Food Safety Tech and IFSQN forums, regional bakers' and snack makers' associations, co-packer directories, and the makers of allergen swabs, whose customers all have this problem. Read each forum's rule on self-promotion first.

**First 10:** co-packers and bakeries within a two-hour drive. They run other people's recipes, so they have the most allergens on the fewest lines. Take last week's whiteboard, enter it, and compare.

**Message to a plant, for the owner to send:**

> Hi, I made a small program for food plants that share a line between recipes. It takes the week's orders and finds the running order with the fewest allergen cleans that still meets the due dates. The crew records each clean in it, with the swab results.
>
> Could you send me last week's running order, with product names changed if you like? I'll send back the same orders in our sequence, with the cleans counted both ways. If yours was already the best, I'll tell you that.

**Post for a forum, for the owner to send:**

> How do you handle it when a due date breaks the "fewest allergens first" order? I made a planner that counts the full cleans for the week in different orders. There is a sample plant you can open without an account. I'd like to hear which rules of your plant it doesn't know.

**Then:** 10 plants from visits, 40 through extension courses and food safety consultants, 50 from forums and swab suppliers. These numbers are a plan, not a forecast.

## What the owner must supply
- A domain, hosting with a disk and backups, and an email sender.
- A Stripe account, its keys and two prices.
- A lawyer's look at the privacy page and the terms. They are drafts.
- A trademark search for "Plainfirst".
- An hour with a preventive controls qualified individual, to go through the cleaning record and the rule page.
- One plant's real week, to compare with. All planning figures so far come from made-up weeks.
