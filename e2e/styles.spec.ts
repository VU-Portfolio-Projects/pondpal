import { expect, test } from "@playwright/test";

/**
 * Guards against an unstyled build: a webpack production build once shipped
 * without Tailwind while every behaviour test still passed. Checks one
 * Tailwind utility and one rule from globals.css.
 */
test("the production build is styled", async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 900 });
  await page.goto("/en");
  const h1 = page.getByRole("heading", { level: 1 });
  await expect(h1).toBeVisible();
  // text-[clamp(32px,7vw,54px)] is 54px at this width; unstyled it would be 32px.
  const size = await h1.evaluate((el) => parseFloat(getComputedStyle(el).fontSize));
  expect(size).toBeGreaterThan(40);
});

/**
 * At 360px the sticky Save button must be the thing under the finger: nothing
 * the host adds (a badge, a toolbar) may sit on top of it.
 */
test("nothing covers the sticky Save button at 360px", async ({ page }) => {
  await page.goto("/en");
  await page.getByTestId("demo-technician").click();
  await page.waitForURL("**/en/ponds");
  await page.goto("/en/ponds/pond-3/log");
  const save = page.locator('[data-testid="save-reading"]:visible');
  await expect(save).toBeVisible();
  // Give anything injected after load a moment to appear.
  await page.waitForTimeout(1500);

  const savebar = await save.evaluate((el) => getComputedStyle(el.closest(".savebar")!).position);
  expect(savebar).toBe("sticky");

  const box = await save.boundingBox();
  expect(box).not.toBeNull();
  const { x, y, width, height } = box!;
  expect(x + width).toBeLessThanOrEqual(360);
  const points: [number, number][] = [
    [x + width / 2, y + height / 2],
    [x + 6, y + 6],
    [x + width - 6, y + 6],
    [x + 6, y + height - 6],
    [x + width - 6, y + height - 6],
  ];
  const covered = await save.evaluate(
    (el, pts) =>
      pts.filter(([px, py]) => {
        const hit = document.elementFromPoint(px, py);
        return !(hit && (hit === el || el.contains(hit)));
      }),
    points,
  );
  expect(covered).toEqual([]);
});
