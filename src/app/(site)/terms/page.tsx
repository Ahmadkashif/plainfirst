import type { Metadata } from "next";
export const metadata: Metadata = { title: "Terms", description: "The terms for using Plainfirst." };
export default function Page() {
  return <div className="wrap legal"><h1>Terms</h1><p className="lead">Plain terms for using Plainfirst.</p>
    <h2>What it does</h2><p>Plainfirst suggests a running order and keeps your records. It doesn&apos;t replace your food safety plan, your cleaning validation or the judgement of a qualified person.</p>
    <h2>What you do</h2><p>You check the allergens of each product, the plan before it goes to the floor, and each clean before the next run. You keep your data right and your passwords safe. You are responsible for the food you make and for following the law.</p>
    <h2>Paying</h2><p>The first 30 days are free. After that you pay by the month, in advance. You can stop at the end of any month. If prices change, you hear it at least 30 days before.</p>
    <h2>Your data</h2><p>It stays yours. We use it only to run the service for you. You can export it at any time, also after a trial or a plan has ended.</p>
    <h2>Fair use</h2><p>Don&apos;t try to break in, overload the service or see another plant&apos;s data.</p>
    <h2>If something goes wrong</h2><p>We fix faults as fast as we can and tell you about any that touch your records. As far as the law allows, we are not liable for lost production, recalls or lost profit, and in any case for no more than what you paid in the last 12 months.</p>
    <h2>Ending</h2><p>You can delete your workspace at any time. We may close an account that breaks these terms, after telling you why.</p></div>;
}
