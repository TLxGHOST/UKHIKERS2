export function readDetails(body, expectedTotal) {
  const details = {};
  for (const key of ["address", "dueDate", "travelEnd", "duration", "vehicle", "inclusions", "exclusions", "notes"]) {
    const value = body[key] ?? "";
    if (typeof value !== "string" || value.length > 3000) throw Error("Invoice text is too long or invalid.");
    details[key] = value.trim();
  }
  if (details.dueDate && !/^\d{4}-\d{2}-\d{2}$/.test(details.dueDate)) throw Error("Enter a valid due date.");
  if (!Array.isArray(body.items) || !body.items.length || body.items.length > 60) throw Error("Include between 1 and 60 invoice items.");
  let cents = 0;
  details.items = body.items.map(item => {
    const { description, qty, rate } = item || {};
    if (typeof description !== "string" || !description.trim() || description.length > 250 ||
      !Number.isSafeInteger(qty) || qty < 1 || typeof rate !== "number" || !Number.isFinite(rate) ||
      rate < 0 || Math.abs(rate * 100 - Math.round(rate * 100)) > 0.00001) throw Error("Check item description, quantity and rate.");
    cents += qty * Math.round(rate * 100);
    return { description: description.trim(), qty, rate };
  });
  if (!Number.isSafeInteger(cents)) throw Error("Invoice amount is too large.");
  const percent = body.discountPercent ?? 0;
  if (!Number.isInteger(percent) || percent < 0 || percent > 99 || (expectedTotal !== undefined && percent !== 0))
    throw Error("Choose a manual invoice discount from 0 to 99 percent.");
  details.discountPercent = percent;
  const net = Math.round(cents * (100-percent) / 100);
  details.billDiscount = (cents-net)/100;
  if (expectedTotal !== undefined && cents !== Math.round(expectedTotal * 100)) throw Error("Item total must match the booking total.");
  return { details, total: net / 100 };
}
