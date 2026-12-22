import { expect, test } from "@playwright/test";
import { fileURLToPath } from "node:url";

// INCIDENT-16071: the header badge must show pieces (sum of line quantities),
// not lines. The cart API's products_count / cart_items_quantity are line counts.

const storeOrigin = "https://store.test";
const themeBundlePath = fileURLToPath(new URL("../assets/dist/theme.js", import.meta.url));

const pageHtml = `<!doctype html><html lang="ar"><body data-template="home">
  <span data-cart-badge hidden>0</span>
  <button data-add-to-cart="b">add</button>
</body></html>`;

async function openWithCart(page, lines) {
  await page.route(`${storeOrigin}/**`, (route) => route.fulfill({ contentType: "text/html", body: pageHtml }));
  await page.goto(`${storeOrigin}/`);
  await page.evaluate((initial) => {
    // A fake zid SDK: get() returns every line; addProduct() answers with the
    // line count only, like the real add/update responses.
    const cart = { lines: initial };
    const view = () => ({
      products_count: cart.lines.length,
      cart_items_quantity: cart.lines.length,
      products: cart.lines.map((l) => ({ id: `line-${l.product_id}`, product_id: l.product_id, quantity: l.quantity })),
    });
    window.zid = {
      cart: {
        get: () => Promise.resolve(view()),
        addProduct: ({ product_id, quantity }) => {
          const line = cart.lines.find((l) => l.product_id === product_id);
          if (line) line.quantity += quantity;
          else cart.lines.push({ product_id, quantity });
          return Promise.resolve({ products_count: cart.lines.length });
        },
      },
    };
  }, lines);
  await page.addScriptTag({ path: themeBundlePath });
}

const badge = (page) => page.locator("[data-cart-badge]");

test("badge counts pieces across lines, not lines", async ({ page }) => {
  await openWithCart(page, [
    { product_id: "a", quantity: 2 },
    { product_id: "b", quantity: 1 },
  ]);
  await expect(badge(page)).toHaveText("3");
  await expect(badge(page)).toBeVisible();
});

test("badge stays hidden on an empty cart", async ({ page }) => {
  await openWithCart(page, []);
  await expect(badge(page)).toHaveText("0");
  await expect(badge(page)).toBeHidden();
});

test("adding another piece of an existing line bumps the badge", async ({ page }) => {
  await openWithCart(page, [
    { product_id: "a", quantity: 2 },
    { product_id: "b", quantity: 1 },
  ]);
  await expect(badge(page)).toHaveText("3");
  await page.locator("[data-add-to-cart='b']").click();
  await expect(badge(page)).toHaveText("4");
});
