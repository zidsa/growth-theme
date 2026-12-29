import { expect, test } from "@playwright/test";
import { fileURLToPath } from "node:url";

// REQUEST-274: the product page stepper stops only at stock (when not infinite)
// and at the product's max_quantity_per_cart, or 100 when the product sets none.

const storeOrigin = "https://store.test";
const themeBundlePath = fileURLToPath(new URL("../assets/dist/theme.js", import.meta.url));

const qtyInput = (id) => `
  <div data-qty-input="${id}">
    <button type="button" data-qty-action="decrease">-</button>
    <input id="${id}" type="number" min="1" value="1" data-qty-value>
    <button type="button" data-qty-action="increase">+</button>
  </div>`;

const pageHtml = `<!doctype html><html lang="ar"><body data-template="product_details">
  <div data-quantity-wrapper>${qtyInput("product-quantity")}</div>
  <div data-sticky-cta>${qtyInput("sticky-qty")}</div>
</body></html>`;

async function openWithProduct(page, product) {
  await page.route(`${storeOrigin}/**`, (route) => route.fulfill({ contentType: "text/html", body: pageHtml }));
  await page.goto(`${storeOrigin}/products/donation`);
  await page.evaluate(() => {
    window.zid = { cart: { get: async () => ({ products: [] }) } };
  });
  await page.addScriptTag({ path: themeBundlePath });
  await page.evaluate(
    (selected) => window.productOptionsChanged({ id: "p1", in_stock: true, media: [], ...selected }),
    product
  );
}

async function stepTo(page, id, start, clicks) {
  const wrapper = page.locator(`[data-qty-input="${id}"]`);
  await wrapper.locator("[data-qty-value]").evaluate((input, value) => (input.value = value), start);
  for (let i = 0; i < clicks; i++) await wrapper.locator("[data-qty-action=increase]").click();
  return wrapper.locator("[data-qty-value]");
}

const cases = [
  {
    name: "an infinite product with max_quantity_per_cart 1000000 goes past 100",
    product: { is_infinite: true, quantity: 0, purchase_restrictions: { max_quantity_per_cart: 1000000 } },
    start: 100,
    expected: "106"
  },
  {
    name: "a product with stock 10000000000 and max_quantity_per_cart 1000000 goes past 100",
    product: { is_infinite: false, quantity: 10000000000, purchase_restrictions: { max_quantity_per_cart: 1000000 } },
    start: 100,
    expected: "106"
  },
  {
    name: "an infinite product with no per-cart max stops at 100",
    product: { is_infinite: true, quantity: 2, purchase_restrictions: { max_quantity_per_cart: null } },
    start: 98,
    expected: "100"
  },
  {
    name: "stock 10000000000 with no per-cart max stops at 100",
    product: { is_infinite: false, quantity: 10000000000, purchase_restrictions: { max_quantity_per_cart: null } },
    start: 98,
    expected: "100"
  },
  {
    name: "max_quantity_per_cart 3 stops the stepper at 3",
    product: { is_infinite: false, quantity: 50, purchase_restrictions: { max_quantity_per_cart: 3 } },
    start: 1,
    expected: "3"
  },
  {
    name: "an infinite product with max_quantity_per_cart 3 stops at 3",
    product: { is_infinite: true, quantity: 0, purchase_restrictions: { max_quantity_per_cart: 3 } },
    start: 1,
    expected: "3"
  },
  {
    name: "stock 5 stops the stepper at 5",
    product: { is_infinite: false, quantity: 5, purchase_restrictions: { max_quantity_per_cart: null } },
    start: 1,
    expected: "5"
  }
];

for (const { name, product, start, expected } of cases) {
  for (const id of ["product-quantity", "sticky-qty"]) {
    test(`${id}: ${name}`, async ({ page }) => {
      await openWithProduct(page, product);
      await expect(await stepTo(page, id, start, 6)).toHaveValue(expected);
    });
  }
}

for (const [maxPerCart, options] of [
  [1000000, 100],
  [3, 3]
]) {
  test(`a quantity select lists ${options} options for max_quantity_per_cart ${maxPerCart}`, async ({ page }) => {
    await page.route(`${storeOrigin}/**`, (route) =>
      route.fulfill({
        contentType: "text/html",
        body: `<!doctype html><body data-template="product_details"><select id="product-quantity"></select></body>`
      })
    );
    await page.goto(`${storeOrigin}/products/donation`);
    await page.addScriptTag({ path: themeBundlePath });
    await page.evaluate(
      (max) =>
        window.productOptionsChanged({
          id: "p1",
          in_stock: true,
          is_infinite: true,
          media: [],
          purchase_restrictions: { max_quantity_per_cart: max }
        }),
      maxPerCart
    );
    await expect(page.locator("#product-quantity option")).toHaveCount(options);
  });
}
