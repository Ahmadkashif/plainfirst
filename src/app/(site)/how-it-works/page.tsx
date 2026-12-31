import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import { Do } from "@/client/account-forms";
export const metadata: Metadata = { title: "How it works", description: "From a pasted order list to a running order, a line that is held until it is clean, and a signed cleaning log." };
const STAGES: [string, string, string, string, number, number, string][] = [
  ["Once", "Say what each product contains", "Paste your product list. Plainfirst reads the ingredients and suggests the allergens. Someone who knows the recipes checks each one. Tree nuts, fish and shellfish are kept by kind, so almond never covers for walnut.", "products", 1200, 760, "A product list with allergens, speeds and who checked them"],
  ["Monday, 7:00 AM", "Paste the week's orders", "Product, quantity and due date are enough. Rush orders and late ingredients can be marked. Rows we don't understand are named, not dropped.", "orders", 1200, 760, "Open orders with due dates and planned finish"],
  ["7:05 AM", "Compare the plans", "In a few seconds you see your orders by due date, by the whiteboard rule and in our order, with every full clean and every late order counted. Move runs by hand if you know better. The cleans follow the allergens either way.", "plan", 1200, 900, "Three plans of the same orders side by side, with cleans in yellow"],
  ["All day", "Work down the list", "The board shows each line's next step. A run can't start over an allergen it doesn't have. A full clean is done when every step is ticked, it looks clean and the tests are good. A tablet at the line can show the order without signing in.", "board", 1200, 900, "The board with one card for each line and its next step"],
  ["When something changes", "Plan again from now", "A rush order comes in or a run goes over. The plan starts from what is really on each line. Finished work stays as it is.", "days", 1200, 620, "The days ahead with runs, cleans and the time now"],
  ["Friday", "Sign and file the cleans", "The log has who, when, which steps, which results and which lots. A named reviewer signs. Print the week as a PDF or take the table.", "record", 1200, 900, "A cleaning record with a failed and a passed try"],
];
export default function Page() {
  return <><div className="wrap page-head"><h1>A week with Plainfirst</h1><p className="lead">Six moments, from a pasted list to a signed record. The pictures are the real screens with the sample plant.</p></div><ol className="stages wrap">{STAGES.map(([when, t, p, img, w, h, alt]) => <li key={t}><div><p className="stamp">{when}</p><h2>{t}</h2><p>{p}</p></div><Image src={`/shots/${img}.webp`} width={w} height={h} alt={alt} sizes="(max-width: 62rem) 92vw, 44rem" unoptimized /></li>)}</ol><section className="cta"><div className="wrap"><h2>The sample plant has all six filled in.</h2><Do path="/api/sample" then="/app">Open the sample plant</Do></div></section></>;
}
