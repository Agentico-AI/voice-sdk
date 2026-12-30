import type { Metadata, Viewport } from "next";
import localFont from "next/font/local";
import type { ReactNode } from "react";
import { SITE_URL } from "@/lib/site";
import "./globals.css";

const sans = localFont({
  src: [{ path: "./fonts/schibsted-grotesk-latin.woff2", weight: "400 900", style: "normal" }],
  variable: "--font-sans",
  display: "swap",
});
const mono = localFont({
  src: [
    { path: "./fonts/ibm-plex-mono-400-latin.woff2", weight: "400", style: "normal" },
    { path: "./fonts/ibm-plex-mono-500-latin.woff2", weight: "500", style: "normal" },
  ],
  variable: "--font-mono",
  display: "swap",
});

const description = "Voice navigation and form filling for any web app. It reads the page like a screen reader, plans the clicks and typing from one sentence, and asks first before risky actions like delete, pay or send. MIT licensed.";

export const metadata: Metadata = {
  metadataBase: new URL(SITE_URL),
  title: { default: "Voice SDK: talk to any web app", template: "%s | Voice SDK" },
  description,
  applicationName: "Voice SDK",
  authors: [{ name: "Rob Lineker" }, { name: "Agentico", url: "https://agentico.com.au" }],
  creator: "Agentico",
  keywords: ["voice control", "voice navigation", "speech to text", "web accessibility", "React", "Next.js", "AI SDK", "Web Component"],
  openGraph: { type: "website", siteName: "Voice SDK", url: SITE_URL, title: "Voice SDK: talk to any web app", description, locale: "en_AU" },
  twitter: { card: "summary_large_image", title: "Voice SDK: talk to any web app", description },
  alternates: { canonical: "/" },
};

export const viewport: Viewport = {
  colorScheme: "dark light",
  themeColor: [
    { media: "(prefers-color-scheme: dark)", color: "#0d0e0b" },
    { media: "(prefers-color-scheme: light)", color: "#f5f3ec" },
  ],
};

// Dark by default. A saved choice is applied before paint, so there's no flash.
const themeScript = `try{var t=localStorage.getItem("theme");if(t==="light")document.documentElement.dataset.theme="light"}catch(e){}`;

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="en-AU" className={`${sans.variable} ${mono.variable}`} suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: themeScript }} />
      </head>
      <body>{children}</body>
    </html>
  );
}
