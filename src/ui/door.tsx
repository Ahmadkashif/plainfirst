import Link from "next/link";
import type { ReactNode } from "react";
import { Logo } from "./logo";
/** The frame of the sign-in pages: a form beside a short belt that shows the idea. */
export function Door({ children }: { children: ReactNode }) {
  return <div className="door"><div className="side"><Link href="/" aria-label="Plainfirst, home page"><Logo /></Link><svg viewBox="0 0 420 200" aria-hidden="true"><g><circle cx="60" cy="110" r="31" fill="none" stroke="#fff" strokeWidth="11" /><circle cx="150" cy="110" r="36" fill="#cfe3f7" /><circle cx="240" cy="110" r="36" fill="#ffe08a" /><circle cx="330" cy="110" r="36" fill="#ffcb2e" /><path d="M318 96l24 28M342 96l-24 28" stroke="#0f2440" strokeWidth="5" strokeLinecap="round" /></g><path d="M0 162h420" stroke="#fff" strokeWidth="14" /><g fill="#fff"><circle cx="40" cy="184" r="9" /><circle cx="125" cy="184" r="9" /><circle cx="210" cy="184" r="9" /><circle cx="295" cy="184" r="9" /><circle cx="380" cy="184" r="9" /></g></svg><p>Plain first, then milk, then egg. One clean at the end instead of one after each.</p></div><main>{children}</main></div>;
}
