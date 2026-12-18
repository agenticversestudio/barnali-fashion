import { requireAdmin } from "@/server/auth";
import { json, readJson, route } from "@/server/http";
import { undoPickup } from "@/server/services/bookingLifecycle";

export const POST = route(async (req: Request, ctx: { params: Promise<{ id: string }> }) => {
  const admin = await requireAdmin(req);
  const { id } = await ctx.params;
  const body = await readJson(req);
  return json({ booking: await undoPickup(admin, id, body) });
});
