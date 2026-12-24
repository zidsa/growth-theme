import { expect, test } from "@playwright/test";
import { fileURLToPath } from "node:url";

const storeOrigin = "https://store.test";
const themeBundlePath = fileURLToPath(new URL("../assets/dist/theme.js", import.meta.url));

async function openStore(page, from) {
  await page.route(`${storeOrigin}/**`, (route) =>
    route.fulfill({ contentType: "text/html", body: '<!doctype html><html lang="ar"><body></body></html>' })
  );
  await page.goto(`${storeOrigin}/`);
  await page.evaluate((label) => (window.productTranslations = { from: label }), from);
  await page.addScriptTag({ path: themeBundlePath });
}

const priceText = (page, product) =>
  page.evaluate((p) => {
    const el = document.createElement("div");
    el.innerHTML = window.searchManager.renderPrice(p);
    return el.textContent.replace(/\s+/g, " ").trim();
  }, product);

test("instant search shows the store-language From label on products with options", async ({ page }) => {
  await openStore(page, "من");
  expect(await priceText(page, { hasOptions: true, price: "149.00 ر.س" })).toBe("من 149.00 ر.س");
});

test("instant search shows no From label on products without options", async ({ page }) => {
  await openStore(page, "من");
  expect(await priceText(page, { hasOptions: false, price: "149.00 ر.س" })).toBe("149.00 ر.س");
});
