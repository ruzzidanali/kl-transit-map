import { sessionCookie } from "@/server/adminAuth";
import { adminJson } from "@/server/adminRoute";

export const runtime = "nodejs";

export function POST() {
  return adminJson({ status: 200, json: { ok: true }, setCookie: sessionCookie("", 0) });
}
