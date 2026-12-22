export function trekPricing(trek) {
  const basePrice = Number(trek.price);
  const discountPercent = trek.discountPercent ?? 0;
  const unitPrice = Math.round(Math.round(basePrice * 100) * (100 - discountPercent) / 100) / 100;
  return { basePrice, discountPercent, unitPrice };
}
