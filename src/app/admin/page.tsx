import type { Metadata } from "next";
import { AdminPanel } from "@/components/AdminPanel";

export const metadata: Metadata = { title: "Moderation", robots: { index: false, follow: false } };

export default function AdminPage() {
  return <AdminPanel />;
}
