import { TransitApp } from "@/components/TransitApp";
import { layoutFor } from "@/data/layout";
import { serverLoad } from "@/server/request";

let cachedLayout: { net: unknown; layout: ReturnType<typeof layoutFor> } | null = null;

/** Rendered per request (each page view gets its own CSP nonce); the timetable itself is cached for a day. */
export default async function Page() {
  const { network, source } = await serverLoad();
  if (cachedLayout?.net !== network) cachedLayout = { net: network, layout: layoutFor(network) };
  const layout = cachedLayout.layout;
  return <TransitApp network={network} layout={layout} source={source} />;
}
