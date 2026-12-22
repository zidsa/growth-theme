/**
 * Cart Badge Module
 *
 * Updates cart count badge in header/nav
 */

/**
 * Update all cart badges on the page
 * @param {Object} cart - Optional cart data (if not provided, will fetch)
 */
export async function refreshBadge(cart) {
  try {
    if (!window.zid) return;

    // cart_items_quantity and products_count count lines, not pieces, so sum products[].quantity
    const cartData = Array.isArray(cart?.products) ? cart : await window.zid.cart.get();
    const count = (cartData?.products ?? []).reduce((sum, p) => sum + (Number(p.quantity) || 0), 0);

    document.querySelectorAll("[data-cart-badge]").forEach((el) => {
      el.textContent = count;
      el.hidden = count === 0;
    });
  } catch (err) {
    console.error("[Cart] Refresh badge failed:", err);
  }
}
