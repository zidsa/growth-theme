// The merchant's max_quantity_per_cart (100 when unset), capped by stock unless infinite
export function maxQuantity(product) {
  const cap = product.purchase_restrictions?.max_quantity_per_cart ?? 100;
  return product.is_infinite ? cap : Math.min(cap, product.quantity);
}
