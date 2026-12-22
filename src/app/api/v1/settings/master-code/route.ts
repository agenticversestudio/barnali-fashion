import { requireAdmin } from "@/server/auth";
import { json, readJson, route } from "@/server/http";
import { setMasterCode } from "@/server/services/masterCode";

/** Owner only. Body { password, newCode }: sets or changes the 4-digit Master Delete Code. */
export const POST = route(async (req: Request) => {
  const admin = await requireAdmin(req);
  await setMasterCode(admin, await readJson(req));
  return json({ ok: true });
});
