/** The co-brand lockup: DSU × NVIDIA AI Factory, NVIDIA in its green. */
export function FactoryLockup({ className = '' }: { className?: string }) {
  return <span className={`fx-lockup ${className}`} aria-label="DSU and NVIDIA AI Factory">
    <span aria-hidden="true">DSU</span>
    <span className="fx-lockup-x" aria-hidden="true">×</span>
    <b aria-hidden="true">NVIDIA</b>
    <span className="fx-lockup-tail" aria-hidden="true">AI Factory</span>
  </span>;
}
