/* Run against a running site with Playwright available on NODE_PATH. */
import assert from "node:assert/strict";
import { createRequire } from "node:module";
const { chromium, webkit } = createRequire(import.meta.url)("playwright");

async function checkWidth(page, width, height) {
  await page.setViewportSize({ width, height });
  const image = page.locator("[data-homepage-hero] picture img");
  await page.waitForFunction(compact => {
    const img = document.querySelector("[data-homepage-hero] picture img");
    return img?.complete && img.naturalWidth && img.currentSrc.includes("/mobile/") === compact;
  }, width < 1024);
  const metrics = await image.evaluate(img => ({
    error: Math.abs(img.clientHeight - img.clientWidth * img.naturalHeight / img.naturalWidth),
    overflow: document.documentElement.scrollWidth - innerWidth,
    width: img.clientWidth,
  }));
  assert.ok(metrics.error < 2, "Distorted hero at " + width);
  assert.ok(metrics.overflow <= 1, "Horizontal overflow at " + width);
  if (width >= 640 && width < 1024) assert.ok(metrics.width <= 640);
}

async function main() {
  const engine = process.env.BROWSER === "webkit" ? webkit : chromium;
  const browser = await engine.launch({
    ...(process.env.BROWSER_PATH ? { executablePath: process.env.BROWSER_PATH } : {}),
  });
  try {
    const page = await browser.newPage();
    await page.goto(process.env.SITE_URL || "http://localhost:3000", {waitUntil:"domcontentloaded"});
    for (const width of [320,360,390,430,600,639,640,767,768,820,1023,1024,1366]) {
      await checkWidth(page, width, width < 640 ? 720 : 820);
    }
    for (const width of [390,820,1366]) {
      await checkWidth(page,width,650);
      if (width < 640) {
        await page.locator("[data-service-tabs]").getByRole("button", { name: "هواپیما", exact: true }).waitFor();
      }
      const buttons = page.locator("[data-service-tabs] button[aria-pressed]");
      assert.equal(await buttons.count(), 6);
      for (let index = 0; index < 6; index++) {
        const image = page.locator("[data-homepage-hero] picture img");
        const button = buttons.nth(index);
        const previous = await image.evaluate(img => img.currentSrc);
        const switching = await button.getAttribute("aria-pressed") !== "true";
        await button.click();
        if (switching) {
          await page.waitForFunction(src => {
            const img = document.querySelector("[data-homepage-hero] picture img");
            return img?.complete && img.naturalWidth && img.currentSrc !== src;
          }, previous);
        }
        await checkWidth(page, width, 650);
      }
    }
  } finally { await browser.close(); }
}

main().catch(error => { console.error(error); process.exitCode = 1; });
