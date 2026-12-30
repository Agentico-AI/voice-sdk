import { expect, test, type Page } from "@playwright/test";

// Smoke tests for the website and the demo app. Commands are typed, so no microphone is needed;
// everything after speech-to-text is the real SDK in Local mode.

async function say(page: Page, text: string) {
  const panel = page.locator("voice-overlay");
  const box = panel.getByRole("textbox", { name: "Type a command" });
  if (!(await box.isVisible().catch(() => false))) await page.getByRole("button", { name: /Type (a command|your own)/ }).click();
  await box.fill(text);
  await box.press("Enter");
}

test("home page renders the promise, the live demo and the credits", async ({ page }) => {
  await page.goto("/");
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Say it, and your web app does it.");
  await expect(page.getByRole("form", { name: "New job booking" })).toBeVisible();
  await expect(page.getByRole("button", { name: "Start talking" })).toBeVisible();
  await expect(page.getByRole("img", { name: /Demo video placeholder/ })).toBeVisible();
  // No paid mode without a server cap: Best accuracy is off and says why.
  await expect(page.getByRole("radio", { name: /Best accuracy/ })).toBeDisabled();
  await expect(page.getByText("Best accuracy is switched off on this server for now.", { exact: false })).toBeVisible();
  await expect(page.getByRole("contentinfo")).toContainText("Created by Rob Lineker, Director. Built by Agentico.");
  await expect(page.getByRole("contentinfo").getByRole("link", { name: "Agentico" })).toHaveAttribute("href", "https://agentico.com.au");
  const og = await page.locator('meta[property="og:image"]').getAttribute("content");
  expect(og).toContain("https://voicesdk.dev/opengraph-image");
});

test("the live demo fills in the form from a typed command, and asks before sending", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("button", { name: "Set the job type to hot water and then set urgency to today" }).click();
  const form = page.getByRole("form", { name: "New job booking" });
  await expect(form.getByRole("combobox", { name: "Job type" })).toHaveValue("Hot water system");
  await expect(form.getByRole("slider", { name: /Urgency/ })).toHaveValue("2");
  await page.getByRole("button", { name: /Type Sam Nguyen/ }).click();
  await expect(form.getByRole("textbox", { name: "Customer name" })).toHaveValue("Sam Nguyen");
  await expect(form.getByRole("checkbox", { name: "After hours OK" })).toBeChecked();
  await expect(page.getByTestId("quote")).toContainText("Quote ready");
  await page.getByRole("button", { name: "Send the quote" }).click();
  const confirm = page.locator("voice-overlay .confirm");
  await expect(confirm).toBeVisible();
  await confirm.getByRole("button", { name: "Confirm" }).click();
  await expect(page.getByTestId("quote")).toContainText("Quote sent to Sam Nguyen");
});

test("docs, install, presets, security and changelog are built from the repo", async ({ page }) => {
  await page.goto("/install");
  await expect(page.getByRole("heading", { name: "Quickstart: no server (1 step)" })).toBeVisible();
  await expect(page.locator("code", { hasText: "voice-button" }).first()).toBeVisible();
  await page.goto("/presets");
  await expect(page.getByRole("cell", { name: "MAI-Transcribe-2.5" }).first()).toBeVisible();
  await page.goto("/security");
  await expect(page.getByRole("heading", { name: "No transcripts stored" })).toBeVisible();
  await page.goto("/changelog");
  await expect(page.getByRole("heading", { name: "0.1.0-beta.19" })).toBeVisible();
  await page.goto("/docs/what-it-does");
  await expect(page.getByRole("heading", { level: 1, name: "What it does" })).toBeVisible();
  await page.goto("/licence");
  await expect(page.getByText("MIT License")).toBeVisible();
  // The launch plan is internal and stays off the site.
  expect((await page.request.get("/docs/launch-plan")).status()).toBe(404);
});

test("demo app renders and is driven by voice in Local mode", async ({ page }) => {
  await page.goto("/demo");
  await expect(page.getByRole("heading", { level: 1, name: "Board" })).toBeVisible();
  await expect(page.getByRole("navigation", { name: "Projects app" })).toBeVisible();
  await expect(page.getByRole("radio", { name: /Local/ })).toBeChecked();

  await say(page, "go to new project");
  await expect(page).toHaveURL(/\/demo\/new$/);
  await say(page, "type Winter menu into project name, set the budget to 15000, choose high and click Generate task list");
  await expect(page.getByRole("textbox", { name: "Project name" })).toHaveValue("Winter menu");
  await expect(page.getByRole("slider", { name: /Budget/ })).toHaveValue("15000");
  await expect(page.getByRole("radio", { name: "High" })).toBeChecked();
  await expect(page.getByTestId("tasks")).toContainText("tasks");
});

test("deleting a demo client asks first", async ({ page }) => {
  await page.goto("/demo/clients");
  await say(page, "delete Hinterland Physio");
  const confirm = page.locator("voice-overlay .confirm");
  await expect(confirm).toBeVisible();
  await confirm.getByRole("button", { name: "Cancel" }).click();
  await expect(page.getByTestId("client-Hinterland Physio")).toBeVisible();
});

test("the voice API refuses paid calls when the daily cap is 0", async ({ request }) => {
  expect(await (await request.get("/api/voice/status")).json()).toMatchObject({ speech: false, plan: false });
  const res = await request.post("/api/voice/plan", { data: { utterance: "hi", page: { title: "x", path: "/" }, controls: "", commands: [] } });
  expect(res.status()).toBe(503);
});
