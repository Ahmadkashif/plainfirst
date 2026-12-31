import type { Metadata } from "next";
import type { ReactNode } from "react";
import { preload } from "react-dom";
import { product } from "@config";
import { env } from "@/server/env";
import "./globals.css";
import "./site.css";

export function generateMetadata(): Metadata {
  const description = "Plainfirst puts a food plant's runs in the order that needs the fewest allergen cleans and still meets the due dates. The line stays held until each clean is recorded.";
  return { metadataBase: new URL(env.appUrl), title: { default: `${product.name}: running orders with fewer allergen cleans`, template: `%s | ${product.name}` }, description, openGraph: { siteName: product.name, type: "website", images: [{ url: "/share.png", width: 1200, height: 630, alt: "Tubs of frozen dessert on a blue belt, with yellow wash stations between some of them" }] }, twitter: { card: "summary_large_image" } };
}
export default function Layout({ children }: { children: ReactNode }) {
  preload("/fonts/libre-franklin.woff2", { as: "font", type: "font/woff2", crossOrigin: "anonymous" });
  return <html lang="en"><body>{children}</body></html>;
}
