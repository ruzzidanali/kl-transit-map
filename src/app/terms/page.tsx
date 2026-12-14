import type { Metadata } from "next";
import { Terms } from "@/components/Terms";

export const metadata: Metadata = { title: "Terms · KL Transit Map" };

export default function TermsPage() {
  return <Terms />;
}
