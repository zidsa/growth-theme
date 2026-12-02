import { expect, test } from "@playwright/test";
import { fileURLToPath } from "node:url";

const storeOrigin = "https://store.test";
const productPath = "/products/ronaq-abaya";
const themeBundlePath = fileURLToPath(new URL("../assets/dist/theme.js", import.meta.url));

const listingPage = `<!doctype html>
<html lang="ar" dir="rtl">
  <head><meta charset="utf-8" /></head>
  <body data-template="home">
    <el-dialog id="quick-view-dialog">
      <dialog id="product-quick-view-modal">
        <div id="quick-view-skeleton"></div>
        <div id="quick-view-content"></div>
        <div id="quick-view-footer"><a id="quick-view-product-link" href="#"></a></div>
      </dialog>
    </el-dialog>
  </body>
</html>`;

// Same shape as vitrin's shared/kit_components.jinja: an empty container, then a module script that mounts it once per id.
const productPage = `<!doctype html>
<html lang="ar" dir="rtl">
  <head><meta charset="utf-8" /></head>
  <body data-template="product_details">
    <div id="product-main-section">
      <div id="custom-choice-dropdown-1"></div>

      <script type="module" defer>
        window.__vitrinInitializedContainers = window.__vitrinInitializedContainers || new Set();
        if (!window.__vitrinInitializedContainers.has("custom-choice-dropdown-1")) {
          window.__vitrinInitializedContainers.add("custom-choice-dropdown-1");
          document.getElementById("custom-choice-dropdown-1").innerHTML = "<label>المقاس *</label>";
        }
      </script>
    </div>
  </body>
</html>`;

async function loadTheme(page) {
  await page.addInitScript(() => {
    window.zid = { cart: { get: async () => ({ products: [] }) } };

    // Stand-in for @tailwindplus/elements el-dialog: show/hide and the native close event.
    customElements.define(
      "el-dialog",
      class extends HTMLElement {
        show() {
          this.setAttribute("open", "");
        }
        hide() {
          this.removeAttribute("open");
          this.querySelector("dialog").dispatchEvent(new Event("close"));
        }
      }
    );
  });

  await page.route(`${storeOrigin}/**`, (route) =>
    route.fulfill({
      contentType: "text/html",
      body: new URL(route.request().url()).pathname === productPath ? productPage : listingPage
    })
  );
  await page.goto(`${storeOrigin}/`);
  await page.addScriptTag({ path: themeBundlePath });
  await expect.poll(() => page.evaluate(() => typeof window.quickViewManager)).toBe("object");
}

test("quick view mounts custom choice fields on first open and on re-open of the cached product", async ({ page }) => {
  await loadTheme(page);
  const field = page.locator("#quick-view-content #custom-choice-dropdown-1");

  await page.evaluate((path) => window.quickViewManager.open("ronaq-abaya", path), productPath);
  await expect(field).toHaveText("المقاس *");

  await page.evaluate(() => window.quickViewManager.close());
  await expect(page.locator("#quick-view-content")).toBeEmpty();

  await page.evaluate((path) => window.quickViewManager.open("ronaq-abaya", path), productPath);
  await expect(field).toHaveText("المقاس *");
});
