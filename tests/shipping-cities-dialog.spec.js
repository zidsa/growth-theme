import { expect, test } from "@playwright/test";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

const scriptSource = readFileSync(fileURLToPath(new URL("../assets/js/shipping-payment.js", import.meta.url)), "utf8");
const arabicLabels = 'data-other-label="أخرى" data-cities-count-pattern="(عدد المدن: {count})"';
const defaultCities = ["ابو عريش", "جازان", "روان"].map((name, i) => ({ id: i + 1, name }));

async function openDialog(page, labels = "", cities = defaultCities) {
  const shippingPage = `<!doctype html><html lang="ar" dir="rtl"><head><meta charset="utf-8" /></head>
<body data-template="shipping_payment">
  <script type="application/json" id="shipping-methods-data">${JSON.stringify([{ id: 855355, delivery_option_cities: cities }])}</script>
  <button type="button" data-cities-trigger data-method-id="855355" data-method-name="مندوب المتجر">2 أخرى</button>
  <dialog id="cities-dialog"><h2 data-cities-dialog-title></h2><input data-cities-search />
    <div data-cities-list-container ${labels}><div data-cities-empty>لا توجد مناطق</div></div></dialog>
</body></html>`;

  await page.route("https://store.test/**", (route) => route.fulfill({ contentType: "text/html", body: shippingPage }));
  await page.goto("https://store.test/shipping-and-payment");
  await page.addScriptTag({ content: scriptSource });
  await page.evaluate(() => document.dispatchEvent(new Event("DOMContentLoaded")));
  await page.click("[data-cities-trigger]");
  const dialog = page.locator("#cities-dialog");
  await expect(dialog).toContainText("روان");
  return dialog;
}

test("Arabic cities dialog translates the group and filtered count", async ({ page }) => {
  const dialog = await openDialog(page, arabicLabels);
  await expect(dialog).toContainText("أخرى (عدد المدن: 3)");
  await dialog.locator("[data-cities-search]").fill("جازان");
  await expect(dialog).toContainText("أخرى (عدد المدن: 1)");
});

test("missing labels keep the English fallback", async ({ page }) => {
  const dialog = await openDialog(page);
  await expect(dialog).toContainText("Other (3 cities)");
});
test("Arabic cities dialog translates both country buttons before filtering", async ({ page }) => {
  const dialog = await openDialog(page, arabicLabels, [
    ...defaultCities,
    { id: 4, name: "الرياض", country: { name: "السعودية" } }
  ]);
  await expect(dialog.getByRole("button", { name: "أخرى (عدد المدن: 3)", exact: true })).toBeVisible();
  await expect(dialog.getByRole("button", { name: "السعودية (عدد المدن: 1)", exact: true })).toBeVisible();
});
