import type { Metadata } from "next";
import { Guide } from "@/components/Guide";
import { firstLastTrains } from "@/lib/firstLast";
import { serverLoad } from "@/server/request";
export const metadata: Metadata = {
  title: "First time on the train? · KL Transit Map",
  description: "How to pay, which pass to buy and how to ride Rapid KL's LRT, MRT and Monorail for the first time. In English and Bahasa Melayu.",
};

export default async function GuidePage() {
  const { network } = await serverLoad();
  const rows = firstLastTrains(network, "MonFri").map((r) => {
    const l = network.lines.find((x) => x.id === r.lineId)!;
    return { lineId: r.lineId, short: l.short, color: l.color, name: l.name, towards: r.towards, first: r.first, last: r.last };
  });
  return <Guide firstLast={rows} />;
}
