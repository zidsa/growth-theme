/**
 * Sticky CTA Module
 *
 * Shows a fixed bottom bar with product info and add-to-cart button
 * when user scrolls past the main add-to-cart section.
 *
 * Quantity handling is delegated to qty-input.js
 */

import { maxQuantity } from "../utils/quantity.js";

// ─────────────────────────────────────────────────────────────
// State
// ─────────────────────────────────────────────────────────────

let stickyCta = null;
let productActions = null;
let mainAddToCartBtn = null;
let stickyAddToCartBtn = null;
let stickyPriceEl = null;
let stickyOptionsEl = null;
let stickyImageEl = null;
let btnDefault = null;
let btnLoading = null;
let btnSuccess = null;
let inStockSection = null;
let quantitySection = null;
let outOfStockSection = null;
let footer = null;
let isVisible = false;
let isAddingToCart = false;
let observer = null;

// ─────────────────────────────────────────────────────────────
// Show/Hide
// ─────────────────────────────────────────────────────────────

function show() {
  if (isVisible || !stickyCta) return;
  isVisible = true;
  stickyCta.classList.remove("hidden");
  stickyCta.setAttribute("aria-hidden", "false");
  if (footer) {
    footer.style.paddingBottom = `${stickyCta.offsetHeight}px`;
  }
}

function hide() {
  if (!isVisible || !stickyCta) return;
  isVisible = false;
  stickyCta.setAttribute("aria-hidden", "true");
  stickyCta.classList.add("translate-y-full");
  if (footer) {
    footer.style.paddingBottom = "";
  }
  setTimeout(() => {
    if (!isVisible && stickyCta) {
      stickyCta.classList.add("hidden");
      stickyCta.classList.remove("translate-y-full");
    }
  }, 300);
}

// ─────────────────────────────────────────────────────────────
// Button States
// ─────────────────────────────────────────────────────────────

function setButtonState(state) {
  if (!btnDefault || !btnLoading || !btnSuccess) return;

  btnDefault.classList.toggle("hidden", state !== "default");
  btnDefault.classList.toggle("inline-flex", state === "default");
  btnLoading.classList.toggle("hidden", state !== "loading");
  btnLoading.classList.toggle("inline-flex", state === "loading");
  btnSuccess.classList.toggle("hidden", state !== "success");
  btnSuccess.classList.toggle("inline-flex", state === "success");

  if (stickyAddToCartBtn) stickyAddToCartBtn.disabled = state === "loading";
}

function updateStockState(inStock) {
  inStockSection?.classList.toggle("hidden", !inStock);
  outOfStockSection?.classList.toggle("hidden", inStock);
}

// ─────────────────────────────────────────────────────────────
// Event Handlers
// ─────────────────────────────────────────────────────────────

function handleAddToCart() {
  if (isAddingToCart) return;
  isAddingToCart = true;
  setButtonState("loading");
  if (mainAddToCartBtn) mainAddToCartBtn.click();
}

function handleCartUpdated() {
  if (!isAddingToCart) return;
  setButtonState("success");
  setTimeout(() => {
    setButtonState("default");
    isAddingToCart = false;
  }, 1500);
}

function handleCartError() {
  if (!isAddingToCart) return;
  setButtonState("default");
  isAddingToCart = false;
}

function handleVariantChange(event) {
  var canPreorder = document.querySelector("[data-can-preorder]")?.getAttribute("data-can-preorder") === "true";
  const selectedProduct = event.detail?.selectedProduct;

  if (!selectedProduct) {
    updateStockState(false);
    return;
  }
  console.log({
    selectedProductInStock: selectedProduct.in_stock,
    canPreorder,
    passedValue: selectedProduct.in_stock ? true : canPreorder,
  });
  updateStockState(selectedProduct.in_stock ? true : canPreorder);

  if (selectedProduct.in_stock && selectedProduct.quantity > 0) {
    quantitySection?.classList.remove("hidden");
    quantitySection?.classList.add("sm:block");
  } else if (canPreorder) {
    quantitySection?.classList.add("hidden");
    quantitySection?.classList.remove("sm:block");
  } else {
    quantitySection?.classList.add("hidden");
    quantitySection?.classList.remove("sm:block");
  }

  if (stickyPriceEl) {
    stickyPriceEl.textContent = selectedProduct.formatted_sale_price || selectedProduct.formatted_price;
    document.querySelector("[data-sticky-cta-price-old]")?.classList.add("hidden");
  }

  if (stickyOptionsEl && selectedProduct.attributes) {
    stickyOptionsEl.textContent = selectedProduct.attributes
      .map((a) => a.value)
      .filter(Boolean)
      .join(" • ");
  }

  if (stickyImageEl && selectedProduct.media?.[0]?.image) {
    const img = selectedProduct.media[0].image;
    const src = img.thumbnail || img.medium;
    if (src && stickyImageEl.dataset.mediaSrc !== src) {
      stickyImageEl.src = src;
      stickyImageEl.dataset.mediaSrc = src;
    }
  }

  // Update max quantity via qty-input.js
  if (selectedProduct.in_stock && window.updateQtyMax) {
    const maxQty = maxQuantity(selectedProduct);
    window.updateQtyMax("product-quantity", maxQty);
    window.updateQtyMax("sticky-qty", maxQty);
  }
}

// ─────────────────────────────────────────────────────────────
// Initialization
// ─────────────────────────────────────────────────────────────

export function init() {
  stickyCta = document.querySelector("[data-sticky-cta]");
  if (!stickyCta) return;

  // Cache elements
  footer = document.getElementById("footer");
  productActions = document.querySelector("[data-product-actions]");
  mainAddToCartBtn = document.querySelector("[data-add-to-cart-form]");
  stickyAddToCartBtn = document.querySelector("[data-sticky-cta-add-to-cart]");
  stickyPriceEl = document.querySelector("[data-sticky-cta-price]");
  stickyOptionsEl = document.querySelector("[data-sticky-cta-options]");
  stickyImageEl = document.querySelector("[data-sticky-cta-image]");
  btnDefault = document.querySelector("[data-sticky-cta-btn-default]");
  btnLoading = document.querySelector("[data-sticky-cta-btn-loading]");
  btnSuccess = document.querySelector("[data-sticky-cta-btn-success]");
  inStockSection = document.querySelector("[data-sticky-cta-in-stock]");
  quantitySection = document.querySelector("[data-sticky-quantity-wrapper]");
  outOfStockSection = document.querySelector("[data-sticky-cta-out-of-stock]");

  // Intersection Observer for show/hide
  if (productActions) {
    observer = new IntersectionObserver(([entry]) => (entry.isIntersecting ? hide() : show()), {
      threshold: 0
    });
    observer.observe(productActions);
  }

  // Add to cart button
  stickyAddToCartBtn?.addEventListener("click", handleAddToCart);

  // Event listeners
  window.addEventListener("product:variant-changed", handleVariantChange);
  window.addEventListener("cart:updated", handleCartUpdated);
  window.addEventListener("cart:error", handleCartError);
}

if (document.readyState === "loading") {
  document.addEventListener("DOMContentLoaded", init);
} else {
  init();
}

export { show, hide };
