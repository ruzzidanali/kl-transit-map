import type { Metadata, Viewport } from "next";
import { Geist_Mono, Inter_Tight } from "next/font/google";
import "./globals.css";

const ui = Inter_Tight({ subsets: ["latin"], variable: "--font-ui", display: "swap" });
const num = Geist_Mono({ subsets: ["latin"], variable: "--font-num", display: "swap" });

export const metadata: Metadata = {
  title: "KL Transit Map · LRT, MRT & Monorail trip planner",
  description: "A schematic map of Kuala Lumpur's Rapid KL rail network. Plan a trip between any two stations and watch the trains run, simulated from the official timetable.",
};

export const viewport: Viewport = { themeColor: "#f4f1ea", width: "device-width", initialScale: 1, maximumScale: 1 };

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className={`${ui.variable} ${num.variable}`} suppressHydrationWarning>
      <body className="bg-paper font-sans text-ink dark:bg-night dark:text-paper">{children}</body>
    </html>
  );
}
