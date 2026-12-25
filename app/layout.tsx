import type { Metadata, Viewport } from "next";
import { SiteNavigation } from "@/components/site-navigation";
import { SiteFooter } from "@/components/site-footer";
import "./globals.css";

export const viewport: Viewport = {
  themeColor: "#171717",
  width: "device-width",
  initialScale: 1,
};

export const metadata: Metadata = {
  title: "JinoX AI — Data Operations Platform",
  description: "A governed workspace for collecting, curating, annotating, reviewing and preparing oral and craniofacial health datasets.",
  authors: [{ name: "JinoX AI Project Team" }],
  keywords: ["JinoX AI", "AI data operations", "Oral-health datasets", "Craniofacial data", "Data annotation", "Dataset quality"],
  openGraph: {
    title: "JinoX AI — Data Operations Platform",
    description: "Collect, curate, annotate and prepare trusted oral and craniofacial health datasets.",
    type: "website",
    locale: "en_KE",
  },
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <head>\n        <link rel="preconnect" href="https://fonts.googleapis.com" />\n        <link rel="preconnect" href="https://fonts.gstatic.com" crossOrigin="anonymous" />\n        <link href="https://fonts.googleapis.com/css2?family=DM+Serif+Display&family=IBM+Plex+Mono:wght@400;500;600&family=Inter:wght@400;500;600;700&family=Syne:wght@500;600;700;800&display=swap" rel="stylesheet" />\n      </head>\n      <body className="min-h-screen bg-[#f7f7f7] text-neutral-900 antialiased">
        <a href="#main-content" className="sr-only z-[100] rounded-md bg-white px-4 py-3 text-sm font-semibold text-[#111111] focus:not-sr-only focus:fixed focus:left-4 focus:top-4">Skip to main content</a>
        <SiteNavigation />
        <div id="main-content" tabIndex={-1} className="app-content flex min-h-screen min-w-0 flex-col">
          <div className="flex-1">{children}</div>
          <SiteFooter />
        </div>
      </body>
    </html>
  );
}
