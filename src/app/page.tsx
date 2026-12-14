import { TransitApp } from "@/components/TransitApp";
import { layoutFor } from "@/data/layout";
import { loadNetwork } from "@/lib/loadNetwork";

/** Rebuilt once a day with the latest official timetable. */
export const revalidate = 86400;

export default async function Page() {
  const { network, source } = await loadNetwork();
  const layout = layoutFor(network);
  return <TransitApp network={network} layout={layout} source={source} />;
}
