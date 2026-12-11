import type { Metadata, Viewport } from "next";
import { Hanken_Grotesk } from "next/font/google";
import { connection } from "next/server";
import "./globals.css";

const font = Hanken_Grotesk({ subsets: ["latin"], variable: "--font-app" });

export const metadata: Metadata = {
  title: { default: "Bruz Digital Client Portal", template: "%s · Bruz Digital" },
  robots: { index: false, follow: false },
};

export const viewport: Viewport = { themeColor: "#f3f7fb" };

export default async function RootLayout({ children }: { children: React.ReactNode }) {
  // The CSP nonce changes per request, so no page may be prerendered.
  await connection();
  return (
    <html lang="en" className={font.variable}>
      <body className="font-sans text-body">{children}</body>
    </html>
  );
}
