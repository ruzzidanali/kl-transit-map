import type { Metadata } from "next";
import { CanDo } from "@/components/CanDo";

export const metadata: Metadata = { title: "What this app can and can't do · KL Transit Map" };

export default function CanDoPage() {
  return <CanDo />;
}
