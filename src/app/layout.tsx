import type { Metadata, Viewport } from "next";
import { Geist_Mono, Inter_Tight } from "next/font/google";
import { connection } from "next/server";
import { SwRegister } from "@/components/SwRegister";
import "./globals.css";

const ui = Inter_Tight({ subsets: ["latin"], variable: "--font-ui", display: "swap" });
const num = Geist_Mono({ subsets: ["latin"], variable: "--font-num", display: "swap" });

export const metadata: Metadata = {
  title: "KL Transit Map · LRT, MRT & Monorail trip planner",
  description: "A schematic map of Kuala Lumpur's Rapid KL rail network. Plan a trip between any two stations and watch the trains run, simulated from the official timetable.",
  applicationName: "KL Transit Map",
  appleWebApp: { capable: true, title: "KL Transit", statusBarStyle: "default" },
  icons: { icon: "/icons/icon-192.png", apple: "/icons/apple-touch-icon.png" },
  formatDetection: { telephone: false },
};

export const viewport: Viewport = { themeColor: "#f4f1ea", width: "device-width", initialScale: 1, maximumScale: 1 };

/** Every page renders per request so it gets that request's CSP nonce (see src/proxy.ts). */
export default async function RootLayout({ children }: { children: React.ReactNode }) {
  await connection();
  return (
    <html lang="en" className={`${ui.variable} ${num.variable}`} suppressHydrationWarning>
      <body className="bg-paper font-sans text-ink dark:bg-night dark:text-paper">
        {children}
        <SwRegister />
      </body>
    </html>
  );
}
