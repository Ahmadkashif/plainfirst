import type { Metadata } from "next";
import { ContactForm } from "@/client/contact";
export const metadata: Metadata = { title: "Contact", description: "Ask about your plant, a fault, or an allergen we read wrongly." };
export default function Page() { return <div className="wrap contact"><div><h1>Contact</h1><p className="lead">A question about your plant, a fault, or an ingredient we read wrongly: write it here.</p><p>For an ingredient, paste the words as they are on the label. Please don&apos;t send recipes or customer names.</p></div><ContactForm /></div>; }
