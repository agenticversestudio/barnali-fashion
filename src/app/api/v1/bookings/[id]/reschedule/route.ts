import { requireAdmin } from "@/server/auth";
import { json, readJson, route } from "@/server/http";
import { rescheduleBooking } from "@/server/services/bookingLifecycle";

/** Admin only: move a booking's dates (audited as booking.reschedule). */
export const POST = route(async (req: Request, ctx: { params: Promise<{ id: string }> }) => {
  const admin = await requireAdmin(req);
  const { id } = await ctx.params;
  return json({ booking: await rescheduleBooking(admin, id, await readJson(req)) });
});
