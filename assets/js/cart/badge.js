/**
 * Cart Badge Module
 *
 * Updates cart count badge in header/nav
 *
 * The badge shows the number of pieces in the cart: the sum of every line's
 * quantity. The cart's `products_count` / `cart_items_quantity` fields carry the
 * number of distinct lines, so 2 x A + 1 x B would read 2 instead of 3
 * (INCIDENT-16071).
 *
 * Cart reads are coalesced: at most one `zid.cart.get()` is in flight, and calls
 * made while it runs share a single follow-up read (it starts after them, so it
 * sees their changes). A burst of N refreshes costs at most two requests. Every
 * update carries a sequence number, so a slow read never overwrites a cart that
 * was applied after it started.
 */

let seq = 0; // bumped by every update; orders them
let appliedSeq = 0; // sequence of the cart the badge currently shows
let reading = null; // the read in flight
let queued = null; // the single read queued behind it

/**
 * Total pieces in a cart, or null when the cart carries no `products` list
 * (e.g. an add/update response that only reports the line count).
 * @param {Object} cart
 * @returns {number|null}
 */
export function cartPieces(cart) {
  if (!Array.isArray(cart?.products)) return null;
  let sum = 0;
  for (const line of cart.products) {
    const qty = Number(line?.quantity);
    if (qty > 0) sum += qty;
  }
  return sum;
}

function render(count) {
  const text = String(count);
  const hide = count === 0;
  for (const el of document.querySelectorAll("[data-cart-badge]")) {
    if (el.textContent !== text) el.textContent = text;
    if (el.hidden !== hide) el.hidden = hide;
  }
}

function apply(cart, at) {
  if (at < appliedSeq) return; // a newer cart is already shown
  appliedSeq = at;
  render(cartPieces(cart) ?? cart?.cart_items_quantity ?? cart?.products_count ?? 0);
}

async function readAndApply() {
  const at = ++seq;
  try {
    apply(await window.zid.cart.get(), at);
  } catch (err) {
    // Leave the badge as it is rather than blanking it.
    console.error("[Cart] Refresh badge failed:", err);
  }
}

function read() {
  if (!reading) {
    reading = readAndApply().finally(() => {
      reading = null;
    });
    return reading;
  }
  if (!queued) {
    queued = reading.then(() => {
      queued = null;
      return read();
    });
  }
  return queued;
}

/**
 * Update all cart badges on the page
 * @param {Object} cart - Optional cart data. A cart with its `products` list is
 *   used as is; otherwise (none, or a line-count-only response) the cart is read.
 * @returns {Promise<void>} resolves once the badge reflects a cart read after the call
 */
export function refreshBadge(cart) {
  if (!window.zid) return Promise.resolve();
  if (Array.isArray(cart?.products)) {
    apply(cart, ++seq);
    return Promise.resolve();
  }
  return read();
}
