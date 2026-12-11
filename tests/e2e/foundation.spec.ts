import AxeBuilder from "@axe-core/playwright";
import { expect, test } from "@playwright/test";

const pages = ["/", "/dev", "/dev/design", "/dev/client", "/dev/admin", "/missing"];
const widths = [360, 768, 1280];

for (const path of pages) {
  for (const width of widths) {
    test(`${path} at ${width}px is accessible and does not scroll sideways`, async ({ page }) => {
      const problems: string[] = [];
      page.on("pageerror", (error) => problems.push(error.message));
      page.on("console", (message) => {
        // A 404 page logs its own failed request.
        if (message.type() === "error" && path !== "/missing") problems.push(message.text());
      });

      await page.setViewportSize({ width, height: 800 });
      await page.goto(path);
      await expect(page.getByRole("heading", { level: 1 })).toHaveCount(1);

      const overflow = await page.evaluate(
        () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
      );
      expect(overflow).toBe(0);

      const { violations } = await new AxeBuilder({ page })
        .withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa", "best-practice"])
        .analyze();
      expect(violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.target).join(", ")}`)).toEqual(
        [],
      );
      expect(problems).toEqual([]);
    });
  }
}

test("sends security headers with a fresh nonce each time", async ({ request }) => {
  const first = (await request.get("/")).headers();
  const second = (await request.get("/")).headers();
  expect(first["content-security-policy"]).toContain("frame-ancestors 'none'");
  expect(first["content-security-policy"]).not.toContain("unsafe-eval");
  expect(first["content-security-policy"]).not.toBe(second["content-security-policy"]);
  expect(first["x-content-type-options"]).toBe("nosniff");
  expect(first["x-powered-by"]).toBeUndefined();
});

test("dialog holds keyboard focus, closes on Escape and returns focus", async ({ page }) => {
  await page.goto("/dev/design");
  const trigger = page.getByRole("button", { name: "Open dialog" });
  await trigger.focus();
  await page.keyboard.press("Enter");
  const dialog = page.getByRole("dialog", { name: "Approve this design?" });
  await expect(dialog).toBeVisible();
  for (let i = 0; i < 6; i++) {
    await page.keyboard.press("Tab");
    await expect(dialog.locator(":focus")).toHaveCount(1);
  }
  await page.keyboard.press("Escape");
  await expect(dialog).toBeHidden();
  await expect(trigger).toBeFocused();
});

test("the first Tab stop skips to the content", async ({ page }) => {
  await page.goto("/dev/client");
  await page.keyboard.press("Tab");
  await expect(page.getByRole("link", { name: "Skip to content" })).toBeFocused();
  await page.keyboard.press("Enter");
  await expect(page.locator("#main")).toBeFocused();
});

test("phone menu opens the remaining client pages", async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 740 });
  await page.goto("/dev/client");
  await page.getByRole("button", { name: "More" }).click();
  await expect(page.getByRole("dialog").getByRole("link", { name: "My Bruz team" })).toBeVisible();
});

test("form errors are announced with their field", async ({ page }) => {
  await page.goto("/dev/design");
  const email = page.getByLabel("Email");
  await expect(email).toHaveAttribute("aria-invalid", "true");
  await expect(email).toHaveAccessibleDescription(/full email address/);
});
