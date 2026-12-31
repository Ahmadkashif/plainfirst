/** A plain ring goes ahead of a filled disc on one belt: the plain product runs first. */
export function Mark({ size = 32, one }: { size?: number; one?: boolean }) {
  return <svg width={size} height={size} viewBox="0 0 32 32" aria-hidden="true"><rect width="32" height="32" rx="6" fill={one ? "currentColor" : "#1557ae"} /><circle cx="10" cy="14.2" r="4.9" fill={one ? "#fff" : "#ffcb2e"} /><circle cx="22.2" cy="14.2" r="3.7" fill="none" stroke="#fff" strokeWidth="2.6" /><path d="M4 23.6h24" stroke="#fff" strokeWidth="3" strokeLinecap="round" /></svg>;
}
export const Logo = () => <span className="logo"><Mark /><span>Plainfirst</span></span>;
