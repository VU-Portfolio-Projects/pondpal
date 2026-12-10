import { expect, test, type Page } from "@playwright/test";

/**
 * The app menu opens next to the button that opened it: a dropdown under the
 * button on wide screens, a full-width sheet under the app bar on phones.
 * (It once opened detached in the top-left corner of a 1920px window.)
 */
const seen = (page: Page, testId: string) => page.locator(`[data-testid="${testId}"]:visible`);

const SIZES = [
  { width: 360, height: 760, phone: true },
  { width: 768, height: 1024, phone: false },
  { width: 1280, height: 800, phone: false },
  { width: 1920, height: 1080, phone: false },
];

for (const size of SIZES) {
  test.describe(`menu at ${size.width}px`, () => {
    test.use({
      viewport: { width: size.width, height: size.height },
      isMobile: size.phone,
      hasTouch: size.phone,
      colorScheme: size.width === 1920 ? "dark" : "light",
    });

    test(`opens anchored and inside the viewport`, async ({ page }, info) => {
      const locale = size.width === 1280 ? "en" : "te";
      await page.goto(`/${locale}`);
      await page.getByTestId("demo-technician").click();
      await page.waitForURL(`**/${locale}/ponds`);
      await expect(seen(page, "pond-card-pond-3")).toBeVisible();

      const button = seen(page, "menu-button");
      await expect(button).toHaveAttribute("aria-expanded", "false");
      await expect(button).toHaveAttribute("aria-controls", "app-menu");
      await button.click();

      const panel = page.locator("#app-menu");
      await expect(panel).toBeVisible();
      await expect(button).toHaveAttribute("aria-expanded", "true");
      // Let the opening animation finish before measuring.
      await page.waitForTimeout(300);

      const p = (await panel.boundingBox())!;
      const b = (await button.boundingBox())!;
      const barBottom = await page.evaluate(() => document.querySelector("header.bar")!.getBoundingClientRect().bottom);
      const vw = await page.evaluate(() => document.documentElement.clientWidth);
      const vh = await page.evaluate(() => window.innerHeight);

      // Fully inside the viewport.
      expect(p.x).toBeGreaterThanOrEqual(0);
      expect(p.y).toBeGreaterThanOrEqual(0);
      expect(p.x + p.width).toBeLessThanOrEqual(vw + 0.5);
      expect(p.y + p.height).toBeLessThanOrEqual(vh + 0.5);
      // Below the app bar: never over the sync chip or the menu button.
      expect(p.y).toBeGreaterThanOrEqual(barBottom - 1);

      if (size.phone) {
        expect(Math.abs(p.width - vw)).toBeLessThanOrEqual(1);
        const overflow = await page.evaluate(() => getComputedStyle(document.documentElement).overflow);
        expect(overflow).toBe("hidden");
      } else {
        expect(Math.abs(p.x + p.width - (b.x + b.width))).toBeLessThanOrEqual(3);
        expect(p.width).toBeGreaterThan(280);
        expect(p.width).toBeLessThanOrEqual(322);
      }

      // Focus moved into the panel.
      expect(await panel.evaluate((el) => el.contains(document.activeElement))).toBe(true);
      await expect(seen(page, "signout")).toBeVisible();

      await page.screenshot({ path: info.outputPath(`menu-${size.width}.png`) });
      await page.screenshot({ path: `test-results/menu-${size.width}.png` });

      // Escape closes it and gives focus back to the button.
      await page.keyboard.press("Escape");
      await expect(panel).toBeHidden();
      await expect(button).toHaveAttribute("aria-expanded", "false");
      await expect(button).toBeFocused();

      // A click outside closes it too.
      await button.click();
      await expect(panel).toBeVisible();
      const q = (await panel.boundingBox())!;
      const outside = size.phone ? { x: vw / 2, y: Math.min(vh - 8, q.y + q.height + 20) } : { x: 40, y: vh - 40 };
      if (size.phone && q.y + q.height + 20 > vh - 8) {
        await page.keyboard.press("Escape");
      } else {
        await page.mouse.click(outside.x, outside.y);
      }
      await expect(panel).toBeHidden();
      await expect(button).toHaveAttribute("aria-expanded", "false");
    });
  });
}

test.describe("other dialogs", () => {
  test.use({ viewport: { width: 1920, height: 1080 }, isMobile: false, hasTouch: false });

  test("the add-pond dialog is centred, not pinned to the corner", async ({ page }) => {
    await page.goto("/en");
    await page.getByTestId("demo-owner").click();
    await page.waitForURL("**/en/ponds");
    await seen(page, "add-pond").click();
    const dialog = page.locator("dialog[open]");
    await expect(dialog).toBeVisible();
    const d = (await dialog.boundingBox())!;
    expect(Math.abs(d.x + d.width / 2 - 960)).toBeLessThanOrEqual(4);
    await page.keyboard.press("Escape");
  });
});
