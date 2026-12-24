import { expect, test } from "@playwright/test";
import { fileURLToPath } from "node:url";

// An offer can split one product into several cart lines (discounted and full
// price units). The card must show and change the product's total, not one line.

const storeOrigin = "https://store.test";
const themeBundlePath = fileURLToPath(new URL("../assets/dist/theme.js", import.meta.url));

const pageHtml = `<!doctype html><html lang="ar"><body data-template="home">
  <span data-cart-badge hidden>0</span>
  <div data-product-card="afnan">
    <button data-add-to-cart="afnan">add</button>
    <div data-quantity-section hidden>
      <div data-qty-input="card-qty-afnan" data-product-id="afnan">
        <button data-qty-action="remove">remove</button>
        <button data-qty-action="decrease" hidden>-</button>
        <input type="number" min="1" value="1" data-qty-value>
        <button data-qty-action="increase">+</button>
      </div>
    </div>
  </div>
</body></html>`;

async function openWithCart(page, lines) {
  await page.route(`${storeOrigin}/**`, (route) => route.fulfill({ contentType: "text/html", body: pageHtml }));
  await page.goto(`${storeOrigin}/`);
  await page.evaluate((initial) => {
    window.cartLines = initial;
    window.zid = {
      cart: {
        get: async () => ({ products: structuredClone(window.cartLines) }),
        updateProduct: async ({ product_id, quantity }) => {
          window.cartLines.find(({ id }) => id === product_id).quantity = quantity;
        },
        removeProduct: async ({ product_id }) => {
          window.cartLines = window.cartLines.filter(({ id }) => id !== product_id);
        }
      }
    };
  }, lines);
  await page.addScriptTag({ path: themeBundlePath });
}

const splitCart = [
  { id: "line-1", product_id: "afnan", quantity: 1 },
  { id: "line-2", product_id: "other", quantity: 5 },
  { id: "line-3", product_id: "afnan", quantity: 2 }
];

const cartQuantity = (page, productId) =>
  page.evaluate(
    (id) => window.cartLines.filter((line) => line.product_id === id).reduce((sum, line) => sum + line.quantity, 0),
    productId
  );

test("the card shows the total of a product split into several cart lines", async ({ page }) => {
  await openWithCart(page, splitCart);
  await expect(page.locator("[data-qty-value]")).toHaveValue("3");
});

test("increasing a split product adds one unit", async ({ page }) => {
  await openWithCart(page, splitCart);
  await expect(page.locator("[data-qty-value]")).toHaveValue("3");

  await page.locator("[data-qty-action=increase]").click();

  await expect(page.locator("[data-cart-badge]")).toHaveText("9");
  await expect(page.locator("[data-qty-value]")).toHaveValue("4");
  expect(await cartQuantity(page, "afnan")).toBe(4);
  expect(await cartQuantity(page, "other")).toBe(5);
});

for (const quantity of [2, 1]) {
  test(`typing ${quantity} for a split product leaves ${quantity} in the cart`, async ({ page }) => {
    await openWithCart(page, splitCart);
    await expect(page.locator("[data-qty-value]")).toHaveValue("3");

    await page.evaluate((value) => {
      const input = document.querySelector("[data-qty-value]");
      input.value = value;
      input.dispatchEvent(new Event("change", { bubbles: true }));
    }, quantity);

    await expect(page.locator("[data-cart-badge]")).toHaveText(String(5 + quantity));
    expect(await cartQuantity(page, "afnan")).toBe(quantity);
  });
}

test("removing a split product removes all its lines", async ({ page }) => {
  await openWithCart(page, splitCart);
  await expect(page.locator("[data-qty-value]")).toHaveValue("3");

  await page.locator("[data-qty-action=remove]").click();

  await expect(page.locator("[data-add-to-cart]")).toBeVisible();
  expect(await cartQuantity(page, "afnan")).toBe(0);
  expect(await cartQuantity(page, "other")).toBe(5);
});
