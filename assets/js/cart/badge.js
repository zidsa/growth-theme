/**
 * Cart Badge Module
 *
 * Updates cart count badge in header/nav
 *
 * The badge shows the number of pieces in the cart: the sum of every line's
 * quantity. The cart's `products_count` / `cart_items_quantity` fields carry the
 * number of distinct lines, so 2 x A + 1 x B would read 2 instead of 3
 * (INCIDENT-16071).
 */

/**
 * Total pieces in a cart, or null when the cart carries no `products` list
 * (e.g. an add/update response that only reports the line count).
 * @param {Object} cart
 * @returns {number|null}
 */
export function cartPieces(cart) {
  if (!Array.isArray(cart?.products)) return null;
  return cart.products.reduce((sum, line) => {
    const qty = Number(line?.quantity);
    return sum + (Number.isFinite(qty) && qty > 0 ? qty : 0);
  }, 0);
}

/**
 * Update all cart badges on the page
 * @param {Object} cart - Optional cart data (if not provided, or it has no
 *   `products` list, the full cart is fetched)
 */
export async function refreshBadge(cart) {
  try {
    if (!window.zid) return;

    let cartData = cart;
    if (!Array.isArray(cartData?.products)) cartData = await window.zid.cart.get();

    const count = cartPieces(cartData) ?? cartData?.cart_items_quantity ?? cartData?.products_count ?? 0;

    document.querySelectorAll("[data-cart-badge]").forEach((el) => {
      el.textContent = count;
      el.hidden = count === 0;
    });
  } catch (err) {
    console.error("[Cart] Refresh badge failed:", err);
  }
}
