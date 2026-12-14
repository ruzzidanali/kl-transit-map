import { handleAdminList } from "@/server/adminHandlers";
import { adminCtx, adminJson, readCookie } from "@/server/adminRoute";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(req: Request) {
  try {
    return adminJson(await handleAdminList(readCookie(req), await adminCtx(req)));
  } catch {
    return adminJson({ status: 503, json: { error: "unavailable" } });
  }
}
