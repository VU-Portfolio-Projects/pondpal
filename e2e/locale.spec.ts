import { expect, test, type Page } from "@playwright/test";

/** English by default, Telugu available and remembered. Each language shows only itself. */
const seen = (page: Page, testId: string) => page.locator(`[data-testid="${testId}"]:visible`);

/** Telugu characters on screen, ignoring elements marked lang="te" (the language switch's own name). */
function teluguOnScreen(page: Page) {
  return page.evaluate(() => {
    const found: string[] = [];
    const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
    for (let node = walker.nextNode(); node; node = walker.nextNode()) {
      const parent = node.parentElement;
      if (!parent || parent.closest('[lang="te"], script, style, template, [hidden]')) continue;
      if (/[ఀ-౿]/.test(node.textContent ?? "") && parent.checkVisibility()) found.push(node.textContent!.trim());
    }
    return found;
  });
}

async function signIn(page: Page, locale: "en" | "te") {
  await page.goto(`/${locale}`);
  await page.getByTestId("demo-technician").click();
  await page.waitForURL(`**/${locale}/ponds`);
  await expect(seen(page, "pond-card-pond-3")).toBeVisible();
  await expect(seen(page, "sync-chip")).toHaveAttribute("data-state", "synced");
}

async function waitForSaved(page: Page, path: string) {
  await page.waitForFunction(() => navigator.serviceWorker?.controller != null, undefined, { timeout: 60_000 });
  await expect
    .poll(
      () =>
        page.evaluate(async (p) => {
          const cache = await caches.open("pp-pages-v1");
          return (await cache.match(p, { ignoreVary: true })) !== undefined;
        }, path),
      { timeout: 90_000, intervals: [500] },
    )
    .toBe(true);
}

test("first visit is English, with no Telugu text on English pages", async ({ page }) => {
  await page.goto("/");
  await page.waitForURL(/\/en$/);
  await expect(page.locator("html")).toHaveAttribute("lang", "en");
  expect(await teluguOnScreen(page)).toEqual([]);
  // The Telugu font is not set up on English pages.
  const teluguFont = await page.evaluate(() => getComputedStyle(document.documentElement).getPropertyValue("--font-telugu").trim());
  expect(teluguFont).toBe("");

  await page.getByTestId("demo-technician").click();
  await page.waitForURL("**/en/ponds");
  await expect(seen(page, "pond-card-pond-3")).toBeVisible();
  expect(await teluguOnScreen(page)).toEqual([]);
  await page.goto("/en/ponds/pond-3/log");
  await expect(seen(page, "save-reading")).toBeVisible();
  expect(await teluguOnScreen(page)).toEqual([]);
});

test("choosing Telugu is remembered across reloads and on the next visit to /", async ({ page }) => {
  await page.goto("/");
  await page.waitForURL(/\/en$/);
  await page.getByTestId("lang-te").click();
  await page.waitForURL(/\/te$/);
  await expect(page.locator("html")).toHaveAttribute("lang", "te");

  await page.reload();
  await expect(page.locator("html")).toHaveAttribute("lang", "te");
  await page.goto("/");
  await page.waitForURL(/\/te$/);

  // Switching back from the menu is remembered too.
  await page.getByTestId("demo-technician").click();
  await page.waitForURL("**/te/ponds");
  await seen(page, "menu-button").click();
  await seen(page, "lang-en").click();
  await page.waitForURL("**/en/ponds");
  await page.goto("/");
  await page.waitForURL(/\/en$/);
});

test("/te works offline, and the app opens from / offline in Telugu", async ({ page, context }) => {
  await signIn(page, "te");
  await waitForSaved(page, "/te/ponds/pond-3/log");
  await waitForSaved(page, "/te/ponds");
  await page.close();

  await context.setOffline(true);
  const cold = await context.newPage();
  await cold.goto("/");
  await cold.waitForURL("**/te/ponds");
  await expect(cold.locator("html")).toHaveAttribute("lang", "te");
  await expect(seen(cold, "pond-card-pond-3")).toBeVisible();
  await seen(cold, "log-pond-3").click();
  await expect(seen(cold, "save-reading")).toBeVisible();
  await context.setOffline(false);
});

test("/en works offline from a cold start", async ({ page, context }) => {
  await signIn(page, "en");
  await waitForSaved(page, "/en/ponds/pond-3/log");
  await waitForSaved(page, "/en/ponds");
  await page.close();

  await context.setOffline(true);
  const cold = await context.newPage();
  await cold.goto("/");
  await cold.waitForURL("**/en/ponds");
  await expect(cold.locator("html")).toHaveAttribute("lang", "en");
  await expect(seen(cold, "pond-card-pond-3")).toBeVisible();
  await cold.goto("/en/ponds/pond-3/log");
  await expect(seen(cold, "save-reading")).toBeVisible();
  await context.setOffline(false);
});
