import { test, expect } from "@playwright/test";
test("create a segment and simulate a controlled campaign, opt out and verify exclusions", async ({
  page,
}) => {
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  page.on("dialog", (d) => d.accept());
  const click = (name: string) =>
    page.getByRole("button", { name, exact: true }).click();
  await page.goto("/demo");
  await expect(
    page.getByRole("heading", { name: "Overview", exact: true }),
  ).toBeVisible();
  await page.goto("/dashboard/segments/new");
  await page.getByLabel("Segment name").fill("Shopping this week");
  await page.getByLabel("Field", { exact: true }).selectOption("Cart value");
  await page.getByLabel("Operator").selectOption("Greater than");
  await page.getByLabel("Value", { exact: true }).fill("3000");
  await click("Save segment");
  await expect(page.getByText("Shopping this week")).toBeVisible();
  await page.goto("/dashboard/campaigns/new");
  await page.getByLabel("Campaign name").fill("Basket nudge");
  await click("Next");
  await page
    .getByLabel("Existing segment")
    .selectOption({ label: "Shopping this week" });
  await expect(page.getByText(/^\d+ eligible$/)).toBeVisible();
  await click("Next");
  await click("Generate variants");
  await expect(
    page.getByRole("textbox", { name: "Variant A", exact: true }),
  ).toHaveValue(/revisit/);
  await click("Next");
  await page.getByLabel("Control %").fill("20");
  await click("Next");
  await click("Next");
  await click("Run simulation");
  await expect(
    page.getByRole("heading", { name: "Basket nudge" }),
  ).toBeVisible();
  await expect(page.getByText("Sent", { exact: true }).first()).toBeVisible();
  await click("Advance 24h");
  await expect(page.getByText(/Virtual time · 01 Jul/)).toBeVisible();
  await page.goto("/dashboard/analytics");
  await page.getByLabel("Search table").fill("Basket nudge");
  await expect(page.getByRole("link", { name: "Basket nudge" })).toBeVisible();
  await page.goto("/dashboard/customers");
  await page.getByLabel("Channel", { exact: true }).selectOption("WhatsApp");
  await page.locator("tbody a").first().click();
  await click("Opt out · WhatsApp");
  await expect(
    page.getByText("Opt in · WhatsApp", { exact: true }),
  ).toBeVisible();
  await page.goto("/dashboard/segments/new");
  await expect(page.getByText(/Opted out: [1-9]/)).toBeVisible();
  expect(errors).toEqual([]);
});
test("copilot proposals and visual journeys", async ({ page }) => {
  page.on("dialog", (d) => d.accept());
  await page.goto("/dashboard/copilot");
  await page.getByText("Generate proposal").click();
  await expect(page.getByText("Audience preview")).toBeVisible();
  await expect(page.getByLabel("Campaign name")).toHaveValue(
    "Bring shoppers back to checkout",
  );
  await page.goto("/dashboard/automations");
  await page.getByText("Open canvas").first().click();
  await expect(page.locator(".react-flow__node").first()).toBeVisible();
  await page.getByText("Validate & activate").click();
  await expect(
    page.getByLabel("Enroll customer").locator("option").nth(1),
  ).toBeAttached();
  await page.getByLabel("Enroll customer").selectOption({ index: 1 });
  await page.getByText("Simulate journey").click();
  await expect(page.getByText(/Wait hours · 2/)).toBeVisible();
  await page.getByLabel("Hours", { exact: true }).fill("2");
  await page.getByText("Advance 2h").click();
  await expect(page.getByText(/Customer purchased\? ·/)).toBeVisible();
});
test("mobile navigation and isolated reset", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/");
  await page.getByText("Try Live Demo").first().click();
  await expect(
    page.getByRole("heading", { name: "Overview", exact: true }),
  ).toBeVisible();
  await page.getByLabel("Toggle navigation").click();
  await page.getByRole("link", { name: "Settings" }).click();
  await page.getByLabel("Workspace name").fill("Temporary store");
  await page.getByText("Save settings").click();
  await expect(page.getByText("Settings saved")).toBeVisible();
  page.on("dialog", (d) => d.accept());
  await page.getByText("Reset demo workspace").click();
  await expect(
    page.getByRole("heading", { name: "Overview", exact: true }),
  ).toBeVisible();
  expect(
    await page.evaluate(() => document.documentElement.scrollWidth),
  ).toBeLessThanOrEqual(390);
});
test("save a draft, schedule it, pause and cancel before dispatch", async ({
  page,
}) => {
  page.on("dialog", (dialog) => dialog.accept());
  const button = (name: string) =>
    page.getByRole("button", { name, exact: true });
  await page.goto("/dashboard/campaigns/new");
  await page.getByLabel("Campaign name").fill("Scheduled reminder");
  await button("Save draft").click();
  await page.getByRole("link", { name: "Scheduled reminder" }).click();
  await button("5. Schedule").click();
  await page.getByLabel("Schedule simulation").fill("2026-07-01T14:00");
  await button("Next").click();
  await button("Approve and schedule").click();
  await expect(
    page.getByRole("heading", { name: "Scheduled", exact: true }),
  ).toBeVisible();
  await button("Pause").click();
  await expect(button("Resume")).toBeVisible();
  await button("Advance 24h").click();
  await expect(page.getByText(/Virtual time · 01 Jul/)).toBeVisible();
  await button("Cancel").click();
  await expect(button("Archive")).toBeVisible();
  await page.reload();
  await expect(
    page.getByRole("heading", { name: "Cancelled", exact: true }),
  ).toBeVisible();
  await expect(page.getByText("Sent", { exact: true })).toHaveCount(0);
});
test("demo server keeps auth and account APIs offline", async ({
  request,
  page,
}) => {
  expect((await request.get("/api/auth/get-session")).status()).toBe(503);
  expect((await request.get("/api/workspace")).status()).toBe(403);
  await page.goto("/login");
  await expect(page.getByRole("button", { name: "Sign in" })).toBeDisabled();
});
