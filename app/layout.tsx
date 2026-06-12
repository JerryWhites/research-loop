/**
 * Root layout: global styles, page metadata, and the persistent top nav
 * (Home / Sessions / Ask). Server component — no interactivity needed here.
 */

import type { Metadata, Viewport } from "next";
import type { ReactNode } from "react";
import Link from "next/link";
import "./globals.css";

export const metadata: Metadata = {
  title: "research-loop",
  description:
    "AI-moderated interviews → auto-analysis → a searchable research " +
    "repository with cited answers, exposed over MCP.",
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
};

export default function RootLayout({
  children,
}: {
  children: ReactNode;
}) {
  return (
    <html lang="en">
      <body>
        <nav className="nav">
          <div className="nav-inner">
            <Link href="/" className="nav-brand">
              research-loop
            </Link>
            <span className="nav-links">
              <Link href="/">Home</Link>
              <Link href="/sessions">Sessions</Link>
              <Link href="/ask">Ask</Link>
            </span>
          </div>
        </nav>
        <main className="container">{children}</main>
      </body>
    </html>
  );
}
