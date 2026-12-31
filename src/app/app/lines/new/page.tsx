import type { Metadata } from "next";
import Link from "next/link";
import { LineForm } from "@/client/lines";
import { DEFAULT_STEPS } from "@/product/store";
import { pageWorkspace } from "@/server/page";
export const metadata: Metadata = { title: "Add a line" };
export default async function Page() { await pageWorkspace(); return <><p className="back"><Link href="/app/lines">Lines</Link></p><h1>Add a line</h1><LineForm steps={DEFAULT_STEPS} /></>; }
