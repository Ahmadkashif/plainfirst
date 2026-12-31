import type { Metadata } from "next";
import Link from "next/link";
import type { ReactNode } from "react";
import { Do } from "@/client/account-forms";
import { Menu } from "@/client/menu";
import { Nav } from "@/client/nav";
import { day } from "@/product/clock";
import { pageWorkspace } from "@/server/page";
import { standing } from "@/server/plans";
import { Logo } from "@/ui/logo";

export const metadata: Metadata = { robots: "noindex" };
export default async function AppLayout({ children }: { children: ReactNode }) {
  const ws = await pageWorkspace(), { state, trialEndsAt, billing } = standing(ws.id);
  return (
    <div className="app">
      <a href="#main" className="skip">Skip to content</a>
      <header className="bar">
        <Link href="/app" aria-label="Plainfirst, today's board"><Logo /></Link>
        <Menu><Nav links={[["/app", "Board"], ["/app/plans", "Plans"], ["/app/orders", "Orders"], ["/app/products", "Products"], ["/app/lines", "Lines"], ["/app/records", "Cleaning log"]]} />
          <details className="more"><summary>{ws.name.length > 22 ? `${ws.name.slice(0, 21)}...` : ws.name}</summary><div><Link href="/app/plant">Plant and rules</Link><Link href="/app/history">History</Link><Link href="/app/settings">Workspace and people</Link>{!ws.sample && <Link href="/app/account">Your account</Link>}<Link href="/help">Help</Link>{!ws.sample && <Do path="/api/auth/sign-out" then="/">Sign out</Do>}</div></details>
        </Menu>
      </header>
      {state === "sample" && <p role="note" className="notice">This is a made-up sample plant. It is deleted after 24 hours. <Link href="/sign-up">Create an account for your own plant</Link></p>}
      {state === "trial" && billing && <p role="note" className="notice">Free trial until {day(trialEndsAt)}. <Link href="/app/settings#plan">See plans</Link></p>}
      {state === "ended" && <p role="note" className="notice stop">Your free trial has ended. You can read and export everything. <Link href="/app/settings#plan">Choose a plan to make changes</Link></p>}
      <main id="main">{children}</main>
    </div>
  );
}
