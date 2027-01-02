# Status

Version 0.1, 2027-01-02. Each acceptance criterion in `docs/PRODUCT.md`, with its proof.

| # | What must be true | Proof |
|---|---|---|
| 1 | No plan puts a product over an allergen it doesn't have without a full clean | `tests/unit/plan.test.ts`, "on 300 odd plants the checker finds nothing" and "the checker catches plans that are wrong"; `src/engine/check.ts` runs on every plan before it is shown |
| 2 | FDA's own example comes out in FDA's order | `tests/unit/plan.test.ts`, the first two tests |
| 3 | Fewer stops than running by hand | `docs/results/weeks-held.txt`: 4.2 full cleans a week against 14.6 by due date and 7.5 for the best way by hand, with 17 late orders against 595 and 188. Made-up weeks. `docs/results/wtsds-held.txt`: 1.8% above the proven best on a public set |
| 4 | The best answer on small weeks | `tests/unit/plan.test.ts`, "with up to six orders it finds the true best" |
| 5 | Shifts, nights, closed days, sanitation, several lines | `tests/unit/plan.test.ts`, "clock times"; `tests/api/choices.test.ts`, every day and every time zone on the list |
| 6 | The reader suggests and a person decides | `docs/results/read-held.txt`: 20 of 4,933 missed; `tests/api/floor.test.ts`, "what stops a plan is said in plain words"; `tests/unit/read.test.ts`, claims like "no added" and "may contain", and unknown words; `tests/api/settle.test.ts`, nothing unsettled can be confirmed or planned; the browser journey settles two words |
| 7 | The gate holds, and failed tries stay | `tests/api/floor.test.ts`, "a failed swab holds the line" and "skipping a run can't let an allergen through"; the browser journey |
| 8 | A record with plant, time, values, person and lot, signed by a named person | `tests/api/paper.test.ts` reads the words in the PDF; the browser journey reads a failed and a passed swab in it |
| 9 | Plan again from what is on the line | `tests/api/floor.test.ts`, "plan again from now" |
| 10 | PDF, CSV and a screen by link | `tests/api/paper.test.ts`, `tests/api/share.test.ts`, the browser journey |
| 11 | A stranger can use it, on phone and laptop, by keyboard | `tests/e2e/journey.spec.ts` at 360 px and 1280 px, with axe on every page and with every form open |
| 12 | One plant never sees another's data | `tests/api/isolation.test.ts`, every address with an id |

## Test results
Run on 2027-01-02. The Lighthouse figures are from 2026-12-31.

| Test | Result |
|---|---|
| Engine and API, `npm test` | 144 passed in 17 files |
| Browser, `npm run test:e2e` | 12 passed: 6 on a laptop, 6 on a 360 px phone |
| Accessibility, axe WCAG 2.1 AA | nothing found, on every page and with every form open |
| `npm audit` | 0 known problems |
| Lighthouse, phone, home page | performance 99 to 100 in five runs in a row, accessibility 100. One earlier run on a busy computer gave 77 |
| Lighthouse, phone, five other pages | performance 93 to 98, accessibility 100 |
| Home page weight | 212 KB, no pictures |

`tests/api/choices.test.ts` goes through what a person can pick: every time zone, every allergen on the list and one of their own, every state of a line, and each day with day and night hours.

## Limits

- No plant has used it yet, and no food safety specialist has reviewed it.
- The planning figures come from made-up weeks. We found no plant that publishes its order book.
- The reader missed an allergen on 18 of 2,196 labels. On 3 of the 20 misses nothing was left for a person to settle. It works on US words in English.
- It asks a lot on real labels: 89% had something to settle, 2 things each on average. A factory's own short lists ask less.
- One answer names one allergen. If a word has several, the person ticks the others in the product's form.
- On the public set it found the best answer in 10 of 60 cases, with an average gap of 10% per case.
- US rules only. One cleaning crew shared between lines is not planned for.
- Holidays are not known: the "sign by" date counts Monday to Friday.
- On the two nights a year when the clock changes, planned times can be off by an hour.
- Stripe and outgoing mail were tested with stand-ins, not with live accounts.
- The Docker file has not been built for this product.

## Before launch, for the owner

- [ ] Lawyer's review of `/privacy` and `/terms`. Both are drafts.
- [ ] An hour with a preventive controls qualified individual, on the rule page and the cleaning record.
- [ ] Trademark search for "Plainfirst". It is a working name.
- [ ] `AUTH_SECRET`, `APP_URL`, `CONTACT_EMAIL`, `SMTP_URL`, `MAIL_FROM`, and the Stripe keys and two prices. Without the Stripe keys no money can be taken, and free trials don't end.
- [ ] One plant's real week, planned both ways.
- [ ] A server with daily backups.
