import { expect, test, type Page } from "@playwright/test";

/**
 * Next.js keeps the previous screen mounted but hidden after a navigation, so
 * every lookup is limited to what is actually on screen.
 */
const seen = (page: Page, testId: string) => page.locator(`[data-testid="${testId}"]:visible`);

async function signIn(page: Page, role: "technician" | "owner", locale = "te") {
  await page.goto(`/${locale}`);
  await page.getByTestId(`demo-${role}`).click();
  await page.waitForURL(`**/${locale}/ponds`);
  await expect(seen(page, "pond-card-pond-3")).toBeVisible();
  await expect(seen(page, "sync-chip")).toHaveAttribute("data-state", "synced");
}

/** Waits until the service worker controls the page and has saved the log form. */
async function waitForOfflineReady(page: Page, path: string) {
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

test.describe.configure({ mode: "serial" });

test("60-second demo: log offline, see 1 waiting, reconnect, all synced, point on the trend", async ({ page, context }) => {
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));

  // 1. Open the demo farm: 4 ponds, and pond 3 already shows its oxygen alert.
  await signIn(page, "technician");
  for (const id of ["pond-1", "pond-2", "pond-3", "pond-4"]) {
    await expect(seen(page, `pond-card-${id}`)).toBeVisible();
  }
  await expect(seen(page, "pond-card-pond-3").getByTestId("pond-alert")).toBeVisible();
  await waitForOfflineReady(page, "/te/ponds/pond-3/log");

  // 2. Airplane mode.
  await context.setOffline(true);
  expect(await page.evaluate(() => navigator.onLine)).toBe(false);

  // 3. Log a reading. The form opens from the phone, prefilled from the last
  //    reading, and the out-of-limit oxygen is red before anything is saved.
  await seen(page, "log-pond-3").click();
  await expect(seen(page, "save-reading")).toBeVisible();
  await expect(seen(page, "field-do")).toHaveAttribute("data-state", "low");
  await expect(seen(page, "field-do-warning")).toBeVisible();

  const before = Number(await seen(page, "in-do-value").inputValue());
  await seen(page, "in-do-minus").click();
  const logged = Math.round((before - 0.1) * 10) / 10;
  await expect(seen(page, "in-do-value")).toHaveValue(logged.toFixed(1));

  await seen(page, "save-reading").click();
  await expect(seen(page, "saved-panel")).toBeVisible();
  await expect(seen(page, "sync-chip")).toHaveAttribute("data-state", "waiting");
  await expect(seen(page, "sync-chip")).toHaveAttribute("data-waiting", "1");
  await expect(seen(page, "sync-chip")).toContainText("1");

  // Still offline: a full reload comes from the service worker, and the entry
  // is still waiting on the phone.
  await page.reload();
  await expect(seen(page, "sync-chip")).toHaveAttribute("data-waiting", "1");

  // 4. Network back: the chip flips to All synced on its own.
  await context.setOffline(false);
  await expect(seen(page, "sync-chip")).toHaveAttribute("data-state", "synced");
  await expect(seen(page, "sync-chip")).toHaveAttribute("data-waiting", "0");

  // 5. Open the trend: the new point is the latest one, under the limit line,
  //    and the alert is shown.
  await page.goto("/te/ponds/pond-3");
  await expect(seen(page, "chart-do")).toBeVisible();
  await expect(seen(page, "chart-do-limit")).toBeVisible();
  await expect(seen(page, "chart-do-band")).toBeVisible();
  const latest = seen(page, "chart-do-latest");
  await expect(latest).toHaveAttribute("data-value", String(logged));
  await expect(latest).toHaveAttribute("data-out", "true");
  await expect(latest).toHaveAttribute("data-pending", "false");
  await expect(seen(page, "pond-alert")).toBeVisible();
  await expect(seen(page, "latest-value")).toHaveText(logged.toFixed(1));

  // The server has it too: the owner overview is rendered from the database.
  await page.goto("/te/ponds");
  await expect(seen(page, "pond-card-pond-3")).toContainText(logged.toFixed(1));

  expect(errors).toEqual([]);
});

test("sync is idempotent: the same entry sent twice is stored once", async ({ page }) => {
  await signIn(page, "technician");
  const clientId = crypto.randomUUID();
  const entry = {
    clientId,
    pondId: "pond-1",
    meal: 8,
    kg: 1.5,
    trayResult: "empty",
    recordedAt: new Date().toISOString(),
  };
  const send = () =>
    page.request.post("/api/sync", {
      data: { cursor: { epoch: null, readings: 0, feeds: 0 }, readings: [], feeds: [entry] },
    });
  const first = await (await send()).json();
  const second = await (await send()).json();
  expect(first.accepted).toEqual([clientId]);
  expect(second.accepted).toEqual([clientId]);
  expect(second.feeds.filter((f: { clientId: string }) => f.clientId === clientId)).toHaveLength(1);

  // Bad input is refused, and so is a caller with no session.
  const bad = await page.request.post("/api/sync", { data: { cursor: {}, readings: [{ ph: 99 }] } });
  expect(bad.status()).toBe(400);
});

test("/api/sync needs a session", async ({ request }) => {
  const res = await request.post("/api/sync", {
    data: { cursor: { epoch: null, readings: 0, feeds: 0 }, readings: [], feeds: [] },
  });
  expect(res.status()).toBe(401);
});

test("signing out with unsent entries warns first", async ({ page, context }) => {
  await signIn(page, "technician");
  await waitForOfflineReady(page, "/te/ponds/pond-2/log");
  await context.setOffline(true);
  await seen(page, "log-pond-2").click();
  await seen(page, "mode-feed").click();
  await seen(page, "tray-empty").click();
  await seen(page, "save-feed").click();
  await expect(seen(page, "sync-chip")).toHaveAttribute("data-waiting", "1");

  // Offline, sign-out is not offered at all.
  await seen(page, "menu-button").click();
  await expect(seen(page, "signout")).toBeDisabled();
  await page.keyboard.press("Escape");

  // Online but before the entry is sent: hold the sync request back, then ask.
  await page.route("**/api/sync", (route) => route.abort());
  await context.setOffline(false);
  await seen(page, "menu-button").click();
  await seen(page, "signout").click();
  await expect(seen(page, "signout-warning")).toBeVisible();
  await page.keyboard.press("Escape");
  await page.unroute("**/api/sync");
  await page.evaluate(() => window.dispatchEvent(new Event("online")));
  await expect(seen(page, "sync-chip")).toHaveAttribute("data-state", "synced");
});

test("owner sees limits as their own settings; English works; unknown pages get a real 404", async ({ page }) => {
  await signIn(page, "owner", "en");
  await expect(seen(page, "farm-totals")).toBeVisible();
  await seen(page, "trend-pond-3").click();
  await expect(seen(page, "limits")).toContainText("Your limits for this pond");
  await expect(seen(page, "limit-do")).toHaveText("4.0 or more");
  await expect(seen(page, "limits-edit")).toBeEnabled();
  await expect(seen(page, "chart-caption")).toContainText("your limit, 4.0 mg/L");

  const missing = await page.goto("/en/nothing-here");
  expect(missing?.status()).toBe(404);
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("This page does not exist");

  // No sideways scroll at 360px.
  await page.goto("/en/ponds/pond-3/log");
  await expect(seen(page, "save-reading")).toBeVisible();
  const [scrollWidth, innerWidth] = await page.evaluate(() => [document.documentElement.scrollWidth, window.innerWidth]);
  expect(scrollWidth).toBeLessThanOrEqual(innerWidth);
});

test("signed-out visitors are sent to the start page", async ({ page }) => {
  await page.goto("/te/ponds");
  await page.waitForURL("**/te?signin=1");
  await expect(page.getByTestId("demo-technician")).toBeVisible();
});

test("the demo farm can be started over, which also cleans up after these tests", async ({ page }) => {
  await signIn(page, "technician");
  // The reset is limited to once a minute; wait out an earlier one if needed.
  await expect
    .poll(
      async () => {
        await page.goto("/te/ponds");
        await seen(page, "menu-button").click();
        await seen(page, "restart-demo").click();
        await page.waitForURL("**/te/ponds");
        await expect(seen(page, "pond-card-pond-3")).toBeVisible();
        return seen(page, "pond-card-pond-3").getByTestId("pond-alert").textContent();
      },
      { timeout: 110_000, intervals: [15_000] },
    )
    .toContain("3.9");
});
