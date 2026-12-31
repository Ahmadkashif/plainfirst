"use client";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect } from "react";
export function Nav({ links }: { links: [string, string][] }) {
  const at = usePathname();
  return <nav aria-label="Main">{links.map(([p, t]) => <Link key={p} href={p} prefetch={false} aria-current={(p === "/app" ? at === p : at.startsWith(p)) ? "page" : undefined}>{t}</Link>)}</nav>;
}
/** Asks the server for a fresh page now and then, while it is in view. */
export function Fresh({ seconds }: { seconds: number }) {
  const r = useRouter(); useEffect(() => { const t = setInterval(() => { if (document.visibilityState === "visible") r.refresh(); }, seconds * 1000); return () => clearInterval(t); }, [r, seconds]); return null;
}
