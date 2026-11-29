import { requireAdmin } from "@/server/auth";
import { json, readJson, route } from "@/server/http";
import { reopenCash } from "@/server/services/cash";

/** Admin only: reopen TODAY's cash closing (audited as cash.reopen). */
export const POST = route(async (req: Request) => {
  const admin = await requireAdmin(req);
  await reopenCash(admin, await readJson(req));
  return json({ ok: true });
});
