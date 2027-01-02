import { readFileSync } from "node:fs";
import { expect, type Page, test } from "@playwright/test";
import { pdfText } from "../pdf";
import { checkPage, lastMail, linkIn, newEmail, openMenu, password, signIn, signUp } from "./helpers";

// Each run has its own address, so the sign-up limit does not stop the tests.
test.beforeEach(async ({ context }, info) => {
  await context.setExtraHTTPHeaders({ "x-forwarded-for": `10.1.${info.workerIndex}.${info.parallelIndex + info.testId.charCodeAt(0) + info.testId.charCodeAt(5)}` });
});

const APP = ["/app", "/app/plans", "/app/orders", "/app/products", "/app/products/new", "/app/lines", "/app/lines/new", "/app/records", "/app/plant", "/app/history", "/app/settings", "/app/account"];
const sample = async (page: Page) => { await page.goto("/"); await page.getByRole("button", { name: "Open the sample plant" }).click(); await page.waitForURL("**/app"); };
const saved = async (page: Page, name: string) => { const d = page.waitForEvent("download"); await page.getByRole("link", { name, exact: true }).click(); return readFileSync(await (await d).path()); };
const day = (n: number) => new Date(Date.now() + n * 86_400_000).toISOString().slice(0, 10);

test("a plant's first week: line, products, orders, plan, floor, a failed clean, records, people", async ({ page, browser }) => {
  test.setTimeout(240_000);
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  page.on("console", (m) => { if (m.type() === "error" && !/409/.test(m.text())) errors.push(m.text()); });
  const email = await signUp(page, "Owner", "Corner Foods");

  // a line that is always open, so that the test runs at any hour
  await expect(page.getByRole("heading", { name: "Set up your plant" })).toBeVisible();
  await page.getByRole("link", { name: "Add your lines" }).click();
  await page.getByLabel("Line name").fill("Line A");
  await page.getByLabel("Full clean, allergens off").fill("60");
  for (const d of ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"]) await expect(page.getByLabel(d, { exact: true })).toBeAttached();
  await page.getByRole("button", { name: "Add a test" }).click();
  await page.getByLabel("Surface").last().fill("Infeed belt"); await page.getByLabel("Test", { exact: true }).last().fill("ATP"); await page.getByLabel("Limit").last().fill("under 30 RLU");
  await page.getByRole("button", { name: /^(Add the line|Save)/ }).click();
  await page.waitForURL("**/app/lines");
  await page.getByRole("link", { name: "Line A" }).click();
  await page.getByLabel("On the line now").selectOption("clean");
  await page.locator("form").filter({ has: page.getByLabel("On the line now") }).getByRole("button", { name: "Save" }).click();
  await expect(page.locator("main")).toContainText("Clean since");

  // products from a pasted list: the reader suggests, a person confirms
  await page.goto("/app/products");
  const paste = page.locator("details").filter({ has: page.getByText("Paste a list", { exact: true }) });
  if (!(await paste.locator("textarea").isVisible())) await paste.locator("summary").click();
  await paste.locator("textarea").fill("Product\tIngredients\tUnits per hour\nPeanut bar\tPeanuts, sugar\t2400\nButter cookie\tWheat flour, butter, sugar\t2400\nRice cake\tRice, salt\t2400\nSpice stick\tRice, zorblat, free from milk, eggs\t2400");
  await page.getByRole("button", { name: "Look at the list" }).click();
  await page.getByRole("button", { name: "Add 4 rows" }).click();
  await expect(page.getByRole("heading", { name: "4 products wait for a person" })).toBeVisible();
  for (const [n, a] of [["Peanut bar", "peanut"], ["Butter cookie", "wheat"], ["Rice cake", "no allergens"]]) { const box = page.getByRole("checkbox", { name: new RegExp(`^${n} contains .*${a}`) }); await box.check(); }
  await page.getByRole("button", { name: "Confirm 3 as shown" }).click();
  // what the reader doesn't know, or can't place, is settled by a person before the product can be ticked
  await expect(page.getByRole("heading", { name: "1 product waits for a person" })).toBeVisible(); await expect(page.getByText("Spice stick has 2 things to settle.")).toBeVisible(); await expect(page.getByRole("checkbox", { name: /Spice stick/ })).toHaveCount(0); await checkPage(page);
  await page.getByLabel(/^zorblat/).selectOption({ label: "No allergen in it" }); await page.getByRole("button", { name: "Save this answer for Spice stick" }).click(); await expect(page.getByText("Spice stick has 1 thing to settle.")).toBeVisible();
  await page.getByRole("link", { name: "Change Spice stick" }).click(); await expect(page.getByText("1 answer on record")).toBeVisible(); await page.getByRole("checkbox", { name: /I have checked these allergens/ }).check(); await page.getByRole("button", { name: "Save changes" }).click(); await expect(page.getByText(/Settle "eggs" first/)).toBeVisible();
  await page.getByLabel(/^eggs/).selectOption({ label: "Yes, egg" }); await expect(page.getByText("Everything is settled")).toBeVisible(); await expect(page.getByRole("checkbox", { name: "Egg", exact: true })).toBeChecked(); await checkPage(page);
  await page.getByRole("button", { name: "Save changes" }).click(); await page.waitForURL("**/app/products");
  await expect(page.getByRole("heading", { name: /waits? for a person/ })).toHaveCount(0);

  // orders
  await page.goto("/app/orders");
  const list = page.locator("details").filter({ has: page.getByText("Paste a list", { exact: true }) });
  if (!(await list.locator("textarea").isVisible())) await list.locator("summary").click();
  await list.locator("textarea").fill(`Order\tProduct\tQty\tDue date\n71\tPeanut bar\t2,400\t${day(12)}\n72\tButter cookie\t1,200\t${day(9)}\n73\tRice cake\t1,200\t${day(8)}\n74\tUnknown thing\t5\t${day(10)}`);
  await page.getByRole("button", { name: "Look at the list" }).click();
  await expect(page.getByText(/Unknown thing/).last()).toBeVisible();
  await page.getByRole("button", { name: "Add 3 rows" }).click();
  await expect(page.getByRole("heading", { name: "Open, 3" })).toBeVisible();

  // the plan: plain first, one full clean instead of two
  await page.goto("/app");
  await page.getByRole("button", { name: "Make the plan" }).click();
  await page.waitForURL("**/app/plans/*", { timeout: 60_000 });
  await expect(page.getByRole("heading", { name: "Plan 1" })).toBeVisible();
  await expect(page.locator(".verdict")).toContainText("1 full clean and no late orders");
  await checkPage(page);
  expect((await pdfText(new Uint8Array(await saved(page, "Running order, PDF")))).join(" ")).toContain("Rice cake");
  expect((await saved(page, "Table, CSV")).toString()).toContain("Butter cookie");

  // changed by hand with the keyboard, then put back to ours by planning again
  await page.getByText("Change the running order by hand").click();
  await page.getByRole("button", { name: "Move Rice cake later" }).focus(); await page.keyboard.press("Enter");
  await page.getByRole("button", { name: "Work out my order" }).click();
  await expect(page.getByRole("heading", { name: "The same orders, 4 ways" })).toBeVisible();
  await page.goto("/app");
  await page.getByRole("button", { name: "Plan again" }).click().catch(() => page.getByRole("button", { name: "Make the plan" }).click());
  await page.waitForURL("**/app/plans/*", { timeout: 60_000 });
  await page.getByRole("button", { name: "Issue to the floor" }).click();
  await page.waitForURL("**/app");
  await expect(page.getByRole("button", { name: "Start this run" })).toBeVisible();

  // a screen at the line, without an account
  await page.goto("/app/lines"); await page.getByRole("link", { name: "Line A" }).click();
  await page.getByRole("button", { name: "Make a link" }).click();
  const url = await page.locator("code").innerText(), other = await browser.newContext(), crew = await other.newPage(), res = await crew.goto(url);
  expect(res!.headers()["x-robots-tag"]).toContain("noindex");
  await expect(crew.getByRole("heading", { name: "Rice cake" })).toBeVisible(); await checkPage(crew);
  await crew.getByLabel("Tell the planner something about this line").fill("Film is running low."); await crew.getByRole("button", { name: "Send to the planner" }).click();
  await expect(crew.getByText("Sent. The planner sees it on the board.")).toBeVisible();

  // the floor: run, take back, run again, up to the full clean
  await page.goto("/app"); await expect(page.getByText("Film is running low.")).toBeVisible();
  await page.getByRole("button", { name: "Start this run" }).click();
  await page.getByRole("button", { name: "Take back the start" }).click();
  const run = async (lot: string) => { await page.getByRole("button", { name: "Start this run" }).click(); await page.getByLabel("Lot code").fill(lot); await page.getByRole("button", { name: "Finish this run" }).click(); await expect(page.getByRole("button", { name: "Finish this run" })).toHaveCount(0); };
  const small = async () => { for (let i = 0; i < 2; i++) { const b = page.getByRole("button", { name: /(Quick clean|Set-up) is done/ }); if (!(await b.count())) return; await b.click(); await page.waitForLoadState("networkidle"); await page.waitForTimeout(300); } };
  await run("A1"); await small(); await run("A2");
  await page.getByRole("button", { name: "Start this clean" }).click();

  // the first swab fails and the line is held; the second one frees it
  const record = async (ok: boolean) => {
    await expect(page.getByRole("group", { name: "Steps done" })).toBeVisible();
    for (const box of await page.getByRole("group", { name: "Steps done" }).getByRole("checkbox").all()) if (!/could not be done/.test(await box.locator("..").innerText())) await box.check();
    await page.getByRole("group", { name: "Did every surface look clean?" }).getByLabel("Yes").check();
    const swab = page.getByRole("group", { name: /ATP, Infeed belt/ }); await swab.getByLabel("Result").fill(ok ? "12 RLU" : "64 RLU"); await swab.getByLabel(ok ? "Good" : "Not good", { exact: true }).check();
    if (!ok) await page.getByLabel("What will you do about it?").fill("Wash the belt again and swab it."); else await checkPage(page);
    await page.getByRole("button", { name: ok ? "Record the clean" : "Record that it did not pass" }).click();
  };
  await record(false);
  await expect(page.getByText("The line stays held until a clean passes.")).toBeVisible(); await expect(page.getByRole("button", { name: "Start this run" })).toHaveCount(0);
  await crew.reload(); await expect(crew.getByText("The line is held until one does.")).toBeVisible(); await other.close();
  await page.getByRole("button", { name: "Start cleaning again" }).click(); await record(true);
  await small(); await run("A3");

  // the record: signed, printed, and in the history
  await page.goto("/app/records"); await expect(page.getByText("2 tries")).toBeVisible(); await page.locator(".log h2 a").first().click();
  await page.getByLabel("Note").fill("Seen both swabs."); await page.getByRole("button", { name: "Sign as reviewed" }).click();
  await expect(page.getByText(/Seen both swabs/)).toBeVisible(); await expect(page.getByRole("button", { name: "Sign as reviewed" })).toHaveCount(0);
  const paper = (await pdfText(new Uint8Array(await saved(page, "This record, PDF")))).join(" "); for (const w of ["64 RLU", "12 RLU", "A2", "Owner"]) expect(paper).toContain(w);
  await page.goto("/app/history"); await expect(page.getByText(/did not pass/).first()).toBeVisible();

  // a colleague joins from the link in the message
  const guest = newEmail("guest");
  await page.goto("/app/settings");
  await page.getByLabel("Email of the person to invite").fill(guest); await page.getByRole("button", { name: "Invite", exact: true }).click(); await expect(page.getByText(guest)).toBeVisible();
  const theirs = await (await browser.newContext()).newPage(); await theirs.goto(linkIn(lastMail(guest)));
  await expect(theirs.getByRole("heading", { name: "Join Corner Foods" })).toBeVisible(); await checkPage(theirs);
  await theirs.getByLabel("Your name").fill("Guest"); await theirs.getByLabel("Password").fill(password); await theirs.getByRole("button", { name: "Create account and join" }).click();
  await theirs.waitForURL("**/app"); await expect(theirs.getByText("Line A").first()).toBeVisible();
  await theirs.goto("/app/settings"); await expect(theirs.getByRole("button", { name: "Delete workspace" })).toHaveCount(0); await theirs.context().close();

  // forget the password, come back, and the work is still there
  await openMenu(page); const more = page.locator("header summary"); if (await more.count()) await more.first().click();
  await page.getByRole("button", { name: "Sign out" }).click(); await page.waitForURL("**/");
  await page.goto("/forgot"); await page.getByLabel("Email").fill(email); await page.getByRole("button", { name: "Send me a link" }).click(); await expect(page.getByText("a link is on its way")).toBeVisible();
  await page.goto(linkIn(lastMail(email))); await page.getByLabel("New password").fill("a brand new password"); await page.getByRole("button", { name: "Save new password" }).click(); await page.waitForURL("**/sign-in?reset=1");
  await signIn(page, email, "a brand new password"); await expect(page.getByRole("heading", { name: "Line A" })).toBeVisible();
  await page.goto("/app/settings"); const zip = page.waitForEvent("download"); await page.getByRole("link", { name: "Download everything" }).click(); expect((await zip).suggestedFilename()).toMatch(/\.zip$/);
  await page.getByRole("button", { name: "Delete workspace" }).click(); await page.getByRole("button", { name: "Yes, delete workspace" }).click(); await page.waitForURL("**/welcome");
  expect(errors).toEqual([]);
});

test("the belt on the home page counts with the real rules, by button, keyboard and drag", async ({ page }, info) => {
  await page.goto("/"); const board = page.locator(".board b"), names = () => page.locator("[data-tub] .name").allInnerTexts();
  await expect(board.first()).toHaveText("3"); await page.locator("[data-tub=almond]").focus(); await page.keyboard.press("ArrowRight"); expect((await names())[1]).toBe("Custard with almonds");
  await page.getByRole("button", { name: "Earlier" }).click(); expect((await names())[0]).toBe("Custard with almonds");
  if (info.project.name === "laptop") { const a = (await page.locator("[data-tub=almond]").boundingBox())!, b = (await page.locator("[data-tub=custard]").boundingBox())!; await page.mouse.move(a.x + 50, a.y + 120); await page.mouse.down(); await page.mouse.move(page.viewportSize()!.width - 15, b.y + 120, { steps: 12 }); await page.mouse.up(); expect((await names()).at(-1)).toBe("Custard with almonds"); }
  await page.getByRole("button", { name: "Let Plainfirst order it" }).click(); await expect(board.first()).toHaveText("1"); await expect(board.last()).toHaveText("0"); await checkPage(page);
  await page.getByRole("textbox", { name: "Ingredients" }).fill("Casein, water"); await expect(page.locator(".reads li").first()).toContainText("Milk");
  await page.goto("/pricing"); await page.getByLabel(/Hours your line stops/).fill("1"); await page.getByLabel(/What an hour/).fill("100"); await expect(page.locator(".worth")).toContainText("One line pays for itself with 2 full cleans fewer");
});

test("on a phone the links are behind one Menu button", async ({ page }, info) => {
  await page.goto("/");
  const button = page.getByRole("button", { name: "Menu", exact: true }), link = page.locator("header").getByRole("link", { name: "Help" });
  if (info.project.name !== "phone") { await expect(button).toBeHidden(); await expect(link).toBeVisible(); return; }
  await expect(link).toBeHidden();
  expect((await page.locator("header").boundingBox())!.height).toBeLessThan(80);
  await button.click(); await checkPage(page);
  await page.keyboard.press("Escape"); await expect(link).toBeHidden(); await expect(button).toBeFocused();
  await button.click(); await link.click();
  await page.waitForURL("**/help");
  await page.goto("/contact");
  await page.getByLabel("Your name").fill("Sam");
  await page.getByLabel("Email").fill("sam@example.com");
  await page.getByLabel("Message").fill("Hello there");
  await page.getByRole("button", { name: "Send message" }).click();
  await expect(page.getByText("Your message is saved")).toBeVisible();
});

test("wrong password says so", async ({ page }) => {
  await page.goto("/sign-in");
  await page.getByLabel("Email").fill("nobody@example.com");
  await page.getByLabel("Password").fill("not the password");
  await page.getByRole("button", { name: "Sign in" }).click();
  await expect(page.getByRole("alert").filter({ hasText: "Invalid email or password" })).toBeVisible();
});

test("every page is accessible and fits the screen", async ({ page }) => {
  for (const path of ["/", "/how-it-works", "/pricing", "/method", "/help", "/contact", "/privacy", "/terms", "/sign-up", "/sign-in", "/forgot", "/reset", "/no-such-page"]) { await page.goto(path); await checkPage(page); }
  await signUp(page);
  for (const path of APP) { await page.goto(path); await checkPage(page); }
});

test("every page of the sample is full, accessible and fits the screen", async ({ page }) => {
  test.setTimeout(180_000);
  await sample(page);
  for (const path of APP) { await page.goto(path); await page.evaluate(() => document.querySelectorAll("main details").forEach(d => { (d as HTMLDetailsElement).open = true; })); await checkPage(page); await expect(page.locator("main .empty")).toHaveCount(path === "/app/plant" ? 1 : 0); }
  for (const [list, link] of [["/app/plans", "table a"], ["/app/products", "table a"], ["/app/lines", "main ul a"], ["/app/records", ".log h2 a"]]) { await page.goto(list); await page.locator(link).first().click(); await page.waitForURL(u => u.pathname.split("/").length > 3); await checkPage(page); }
});
