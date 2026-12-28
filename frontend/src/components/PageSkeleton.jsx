export default function PageSkeleton({ variant = "cards", label }) {
  const count = variant === "detail" ? 1 : variant === "account" ? 2 : 6;
  return <section className={"page-skeleton skeleton-" + variant} role="status" aria-label={label}>
    {Array.from({ length: count }, (_, i) => <div className="skeleton-item" key={i} aria-hidden="true">
      <div className="skeleton-photo"/><div className="skeleton-copy"><i/><i/><i/></div>
    </div>)}
  </section>;
}
