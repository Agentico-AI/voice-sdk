import type { ReactNode } from "react";
import "./globals.css";

export const metadata = { title: "Voice SDK demo", description: "Voice navigation for any web app" };

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="en-AU">
      <body>{children}</body>
    </html>
  );
}
