import type { Metadata } from "next";
import Link from "next/link";
export const metadata: Metadata = { title: "Privacy", description: "What Plainfirst keeps, why, and how to remove it." };
export default function Page() {
  return <div className="wrap legal"><h1>Privacy</h1><p className="lead">We keep what your plant needs to plan and to show its records. Nothing is sold, and there are no trackers on these pages.</p>
    <h2>What we keep</h2><p>Your name, email and a scrambled form of your password. What your plant enters: lines, products, ingredients, orders, plans, runs, lots, cleaning records and messages from the line. Who changed what, and when. Short-lived technical data such as the address a request came from, to stop abuse.</p>
    <h2>Why</h2><p>To run the service you signed up for. Records carry the names of the people who did the work because food safety rules ask for that.</p>
    <h2>Who else sees it</h2><p>People in your workspace. Anyone you give a line link to sees that line&apos;s order until you switch the link off. If you pay, Stripe handles the card. We never see the card number. If mail is sent, our mail provider delivers it.</p>
    <h2>The label reader on the home page</h2><p>It runs in your browser. What you paste there isn&apos;t sent to us.</p>
    <h2>How long</h2><p>Until you delete it. A sample plant is deleted after 24 hours. When an owner deletes a workspace, its data goes at once from the live system and from backups as they expire. US rules may ask you to keep food safety records for two years, so export them first.</p>
    <h2>Your choices</h2><p>Download your data or delete your account under Your account. Owners can export or delete the whole workspace. For anything else, <Link href="/contact" prefetch={false}>write to us</Link>.</p>
    <h2>Cookies</h2><p>One kind: the cookie that keeps you signed in.</p></div>;
}
