import { handleAdminAct } from "@/server/adminHandlers";
import { adminCtx, adminJson, readCookie } from "@/server/adminRoute";
import { readJson } from "@/server/request";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(req: Request) {
  try {
    return adminJson(await handleAdminAct(readCookie(req), await readJson(req), await adminCtx(req)));
  } catch {
    return adminJson({ status: 503, json: { error: "unavailable" } });
  }
}
