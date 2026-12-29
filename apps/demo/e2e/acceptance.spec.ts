import { expect, test, type Page } from "@playwright/test";

// The acceptance script on a copy of the Launcha screens, typed into the voice panel so it
// runs without a microphone. Speech-to-text is the only part skipped; everything after it is real.

const OPEN_BRAND = "Hey, can you open the brand?";
const BRAND_SCRIPT = "Okay, go to brand concepts, set the creativity to wild, and then let's steer it sporty, funky, and black and red, and then click Generate.";

async function say(page: Page, text: string) {
  const panel = page.locator("voice-overlay");
  const box = panel.getByRole("textbox", { name: "Type a command" });
  if (!(await box.isVisible().catch(() => false))) await page.getByRole("button", { name: "Type a command" }).click();
  await box.fill(text);
  await box.press("Enter");
}

const message = (page: Page) => page.locator("voice-overlay .msg");

test("open the brand, then the whole Brand concepts sentence, with no confirm", async ({ page }) => {
  await page.goto("/ventures/harbour-kite/mission-brief");
  await expect(page.getByRole("heading", { name: "Mission brief", level: 2 })).toBeVisible();

  await say(page, OPEN_BRAND);
  await expect(page).toHaveURL(/\/brand$/);
  await expect(page.getByRole("heading", { name: "Brand", level: 2 })).toBeVisible();
  await expect(message(page)).toHaveText("Opened Brand.");

  await say(page, BRAND_SCRIPT);
  await expect(page.getByTestId("concepts")).toBeVisible();
  await expect(page.getByTestId("concepts")).toHaveAttribute("data-creativity", "wild");
  await expect(page.getByTestId("concepts")).toHaveAttribute("data-steer", "sporty, funky, black and red");
  await expect(page.getByRole("slider", { name: "Creativity" })).toHaveAttribute("aria-valuetext", "Wild");
  await expect(page.getByTestId("concept-direction")).toHaveValue("sporty, funky, black and red");
  await expect(page.locator("voice-overlay .confirm")).toBeHidden();
  await expect(message(page)).toHaveText('Went to Brand concepts, set Creativity to Wild, typed "sporty, funky, black and red" in Steer it and clicked Generate concepts.');
  // Brand concepts was scrolled into view.
  expect(await page.getByRole("heading", { name: "Brand concepts" }).evaluate((h) => h.getBoundingClientRect().top < window.innerHeight)).toBe(true);
});

test("a risky action waits for a confirm, and Cancel leaves it alone", async ({ page }) => {
  await page.goto("/ventures/harbour-kite/brand");
  await say(page, "delete the venture");
  const confirm = page.locator("voice-overlay .confirm");
  await expect(confirm).toBeVisible();
  await expect(message(page)).toHaveText('Click "Delete venture"?');
  await expect(page.getByTestId("deleted")).toHaveCount(0);
  await confirm.getByRole("button", { name: "Cancel" }).click();
  await expect(message(page)).toHaveText("OK, I didn't do that.");
  await expect(page.getByTestId("deleted")).toHaveCount(0);

  await say(page, "delete the venture");
  await expect(confirm).toBeVisible();
  await confirm.getByRole("button", { name: "Confirm" }).click();
  await expect(page.getByTestId("deleted")).toBeVisible();
});

test("falls back to the browser when the Gateway isn't set up", async ({ page }) => {
  const status = await page.request.get("/api/voice/status");
  expect(await status.json()).toMatchObject({ speech: false });
  await page.goto("/ventures/harbour-kite/mission-brief");
  await say(page, "what's due");
  await expect(message(page)).toHaveText("Two things: finish the name check and upload brand files.");
});

test("script tag and <voice-button> work in plain HTML", async ({ page }) => {
  await page.goto("/plain.html");
  await expect(page.locator("voice-button").getByRole("button", { name: "Start voice control" })).toBeVisible();
  // Headless Chromium has no working recogniser, so type into the same panel the mic uses.
  await page.evaluate(() => (document.querySelector("voice-button") as unknown as { openPanel(): void }).openPanel());
  await say(page, "set seats to 20 and then go to contact");
  await expect(page.locator("#seats")).toHaveValue("20");
  await expect(page.locator("#seats-out")).toHaveText("20");
  await say(page, "type see you at the beach into your message and click send message");
  await expect(page.locator("voice-overlay .confirm")).toBeVisible();
  await expect(page.locator("#msg")).toHaveValue("see you at the beach");
  await page.locator("voice-overlay").getByRole("button", { name: "Confirm" }).click();
  await expect(page.locator("#sent")).toHaveText("Sent!");
});

test("the voice panel works while a modal dialog is open", async ({ page }) => {
  await page.goto("/dialog");
  await page.getByRole("button", { name: "Add domain" }).click();
  const dialog = page.getByRole("dialog", { name: "Add a domain" });
  await expect(dialog).toBeVisible();
  await dialog.getByRole("button", { name: "Type a command" }).click();
  const panelInput = page.locator("voice-overlay").getByRole("textbox");
  await panelInput.click();
  await page.keyboard.type("hello");
  await expect(dialog).toBeVisible(); // a click in the panel didn't close it
  await expect(panelInput).toHaveValue("hello"); // and focus stayed in the panel's text box
});
