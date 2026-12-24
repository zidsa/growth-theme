import { expect, test } from "@playwright/test";
import { fileURLToPath } from "node:url";

const storeOrigin = "https://store.test";
const productPath = "/products/revolution-reloaded";
const themeBundlePath = fileURLToPath(new URL("../assets/dist/theme.js", import.meta.url));

const optionName = "ريفلوشن ريلوديد بودرة اضاءة";
const initialChoice = "دير جست ماي تايب";
const nextChoice = "دير تو ديفولج";

const productOptionsMarkup = `
  <div id="product-variants-options" class="product-options product-options--list">
    <div class="product-options__group" index="0">
      <label class="product-options__label">${optionName}</label>
      <ul name="${optionName}" index="0" class="product-options__list">
        <li
          value="${initialChoice}"
          onclick="productOptionListItemClicked(event)"
          class="product-options__item product-options__item--color active"
        >
          <span class="product-options__swatch"></span>
          <span class="product-options__item-text product-options__item-text--sr">${initialChoice}</span>
        </li>
        <li
          value="${nextChoice}"
          onclick="productOptionListItemClicked(event)"
          class="product-options__item product-options__item--color"
        >
          <span class="product-options__swatch"></span>
          <span class="product-options__item-text product-options__item-text--sr">${nextChoice}</span>
        </li>
      </ul>
    </div>
  </div>`;

const productPage = `<!doctype html>
<html lang="ar" dir="rtl">
  <head><meta charset="utf-8" /></head>
  <body data-template="product_details">${productOptionsMarkup}</body>
</html>`;

const productListingPage = `<!doctype html>
<html lang="ar" dir="rtl">
  <head><meta charset="utf-8" /></head>
  <body data-template="products"></body>
</html>`;

async function loadTheme(page, html = productPage) {
  await page.addInitScript(() => {
    window.zid = {
      cart: {
        get: async () => ({ products: [] })
      }
    };

    window.productOptionListItemClicked = (event) => {
      const selectedOption = event.currentTarget;
      selectedOption.parentElement.querySelectorAll(".product-options__item").forEach((option) => {
        option.classList.toggle("active", option === selectedOption);
      });

      window.productOptionsChanged({
        id: "variant-2",
        sku: "Z.3207461.81659199999999253757",
        in_stock: true,
        is_infinite: true,
        quantity: 100,
        media: []
      });
    };
  });

  await page.route(`${storeOrigin}/**`, (route) =>
    route.fulfill({
      contentType: "text/html",
      body: html
    })
  );
  await page.goto(`${storeOrigin}${productPath}`);
  await page.addScriptTag({ path: themeBundlePath });
  await expect.poll(() => page.evaluate(() => typeof window.productOptionsChanged)).toBe("function");
}

test("color option label shows the active choice on load and after selection", async ({ page }) => {
  await loadTheme(page);

  const optionLabel = page.locator(".product-options__label");
  await expect(optionLabel).toHaveText(`${optionName}: ${initialChoice}`);

  await page.locator(`.product-options__item[value="${nextChoice}"]`).click();

  await expect(optionLabel).toHaveText(`${optionName}: ${nextChoice}`);
});

const quantityInput = `<div data-qty-input="product-quantity">
  <input id="product-quantity" type="number" min="1" max="10" value="1" data-qty-value>
  <button type="button" data-qty-action="increase">+</button>
</div>`;

const volumePage = (product, productId) => `<body data-template="product_details">
  <form id="product-form">
    <input id="product-id" name="product_id" value="${productId}" type="hidden">
    <div data-quantity-wrapper><div id="volume_discount"></div>${quantityInput}</div>
  </form>
  <div id="quick-view-content"></div>
  <script>
    window.productObj = ${JSON.stringify(product)};
    window.volumeUpdates = [];
    window.addEventListener("vitrin:volume-discount:update", (event) => window.volumeUpdates.push(event.detail.data));
  </script>
</body>`;

const lastVolumeUpdate = (page) => page.evaluate(() => window.volumeUpdates.at(-1));

test("a late volume kit receives the current variant, limit, quantity and price without paid options", async ({
  page
}) => {
  const product = {
    id: "shirt",
    formatted_price: "79.00 SAR",
    variants: [
      { id: "small", formatted_price: "79.00 SAR" },
      { id: "large", formatted_price: "120.00 SAR", formatted_sale_price: "100.00 SAR" }
    ]
  };
  await loadTheme(page, volumePage(product, "small"));
  expect(await lastVolumeUpdate(page)).toEqual({
    variantId: "small",
    quantity: 1,
    maxQuantity: 10,
    singleUnitPrice: "79.00 SAR"
  });

  await page.evaluate(() => {
    window.productOptionsChanged({
      id: "large",
      in_stock: true,
      quantity: 5,
      formatted_price: "140.00 SAR",
      formatted_sale_price: "120.00 SAR",
      media: []
    });
    document.getElementById("product-quantity").value = "3";
    window.volumeUpdates = [];
    window.dispatchEvent(new Event("vitrin:volume-discount:ready"));
  });

  expect(await page.evaluate(() => window.volumeUpdates)).toEqual([
    { variantId: "large", quantity: 3, maxQuantity: 5, singleUnitPrice: "100.00 SAR" }
  ]);
  await page.evaluate(() => window.productOptionsChanged(null));
  await expect(page.locator("[data-quantity-wrapper]")).toHaveClass(/hidden/);
});

for (const [name, product, productId, price] of [
  ["a product without variants", { id: "mug", formatted_price: "100.00 SAR", variants: null }, "mug", "100.00 SAR"],
  [
    "the selected variant",
    {
      id: "shirt",
      formatted_price: "79.00 SAR",
      variants: [{ id: "large", formatted_price: "150.00 SAR", formatted_sale_price: "120.00 SAR" }]
    },
    "large",
    "120.00 SAR"
  ]
]) {
  test(`the volume kit keeps the page price of ${name} while a quick view is open`, async ({ page }) => {
    await loadTheme(page, volumePage(product, productId));

    await page.evaluate((markup) => {
      window.productObj = { id: "related", formatted_price: "50.00 SAR", variants: null };
      document.getElementById("quick-view-content").innerHTML = markup;
      window.dispatchEvent(new CustomEvent("content:loaded"));
    }, quantityInput);
    await page.locator("#quick-view-content [data-qty-action=increase]").click();
    await expect(page.locator("#quick-view-content [data-qty-value]")).toHaveValue("2");

    const update = { variantId: productId, quantity: 1, maxQuantity: 10, singleUnitPrice: price };
    expect(await lastVolumeUpdate(page)).toEqual(update);

    await page.evaluate(() => {
      window.volumeUpdates = [];
      window.dispatchEvent(new Event("vitrin:volume-discount:ready"));
    });
    expect(await page.evaluate(() => window.volumeUpdates)).toEqual([update]);
  });
}

test("the volume kit leaves a paid option out of the price of a product without variants", async ({ page }) => {
  await loadTheme(page, volumePage({ id: "mug", formatted_price: "100.00 SAR", variants: null }, "mug"));

  await page.evaluate(() =>
    window.productOptionsChanged({
      id: "mug",
      in_stock: true,
      quantity: 10,
      formatted_price: "120.00 SAR",
      media: []
    })
  );

  expect((await lastVolumeUpdate(page)).singleUnitPrice).toBe("100.00 SAR");
});

test("the volume offer hides with the quantity for an out of stock variant and returns for an unlimited one", async ({
  page
}) => {
  const variants = [
    { id: "small", formatted_price: "79.00 SAR" },
    { id: "large", formatted_price: "120.00 SAR" }
  ];
  await loadTheme(page, volumePage({ id: "shirt", formatted_price: "79.00 SAR", variants }, "small"));
  const wrapper = page.locator("[data-quantity-wrapper]");

  await page.evaluate(() =>
    window.productOptionsChanged({
      id: "large",
      in_stock: false,
      quantity: 0,
      formatted_price: "120.00 SAR",
      media: []
    })
  );
  await expect(wrapper).toHaveClass(/hidden/);

  await page.evaluate(() =>
    window.productOptionsChanged({
      id: "small",
      in_stock: true,
      is_infinite: true,
      quantity: 0,
      formatted_price: "79.00 SAR",
      media: []
    })
  );
  await expect(wrapper).not.toHaveClass(/hidden/);
  expect(await lastVolumeUpdate(page)).toEqual({
    variantId: "small",
    quantity: 1,
    maxQuantity: 100,
    singleUnitPrice: "79.00 SAR"
  });
});

test("the sticky bar shows the prices sent by the volume box", async ({ page }) => {
  const product = { id: "mug", formatted_price: "100.00 SAR", variants: null };
  await loadTheme(
    page,
    volumePage(product, "mug").replace(
      "</body>",
      `<style>.hidden { display: none }</style>
       <div data-sticky-cta>
         <span data-sticky-cta-price>${product.formatted_price}</span>
         <span class="hidden" data-sticky-cta-price-old></span>
       </div></body>`
    )
  );
  const sendPrice = (data) =>
    page.evaluate(
      (detail) => {
        window.dispatchEvent(new CustomEvent("vitrin:volume-discount:price", { detail }));
      },
      { data }
    );
  const price = page.locator("[data-sticky-cta-price]");
  const oldPrice = page.locator("[data-sticky-cta-price-old]");

  await sendPrice({ price: "255.00 SAR", priceBefore: "300.00 SAR" });
  await expect(price).toHaveText("255.00 SAR");
  await expect(oldPrice).toBeVisible();
  await expect(oldPrice).toHaveText("300.00 SAR");

  await sendPrice({ price: "100.00 SAR" });
  await expect(price).toHaveText("100.00 SAR");
  await expect(oldPrice).toBeHidden();

  // A variant without an offer sends no price, so the old one must not stay
  await sendPrice({ price: "255.00 SAR", priceBefore: "300.00 SAR" });
  await page.evaluate(() => {
    const selectedProduct = { formatted_price: "90.00 SAR", in_stock: true };
    window.dispatchEvent(new CustomEvent("product:variant-changed", { detail: { selectedProduct } }));
  });
  await expect(price).toHaveText("90.00 SAR");
  await expect(oldPrice).toBeHidden();
});

test("color option label shows the active choice in dynamically loaded product content", async ({ page }) => {
  await loadTheme(page, productListingPage);

  await page.evaluate((markup) => {
    document.body.insertAdjacentHTML("beforeend", markup);
    window.dispatchEvent(new CustomEvent("content:loaded"));
  }, productOptionsMarkup);

  await expect(page.locator(".product-options__label")).toHaveText(`${optionName}: ${initialChoice}`);
});
