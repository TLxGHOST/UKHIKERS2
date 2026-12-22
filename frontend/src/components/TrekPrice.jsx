export default function TrekPrice({ trek }) {
  const { unitPrice = trek.price, discountPercent = 0 } = trek.pricing || {};
  const money = value => "₹" + Number(value || 0).toLocaleString("en-IN");
  return <>{discountPercent > 0 && <><del>{money(trek.price)}</del>{" "}</>}
    {money(unitPrice)} {discountPercent > 0 && <small>{discountPercent}% off</small>}</>;
}
